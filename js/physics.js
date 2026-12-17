/**
 * @fileoverview 2D bicycle-model vehicle physics engine for FRICTION LAB.
 * Simulates longitudinal weight transfer, slip-angle tire curves, Kamm
 * friction-circle coupling, 6-speed automatic gearbox, and barrier/obstacle
 * collision resolution.
 */
window.FrictionLab = window.FrictionLab || {};

(function (FL) {
  'use strict';

  const G = 9.81;
  const GEAR_RATIOS = [3.45, 2.35, 1.72, 1.32, 1.04, 0.84];
  const FINAL_DRIVE = 3.7;

  /**
   * Clamps a numeric value to the inclusive range [min, max].
   * @param {number} v - Input value.
   * @param {number} min - Lower bound.
   * @param {number} max - Upper bound.
   * @returns {number} Clamped value.
   */
  function clamp(v, min, max) {
    return v < min ? min : (v > max ? max : v);
  }

  /** Simulates dynamic vehicle motion, tire forces, and live telemetry. */
  class CarPhysics {
    constructor(carDef, setup, labOverrides) {
      this.carDef = carDef;
      this.setup = setup;
      this.lab = labOverrides || null;

      // World state (x, y in pixels; angle in rad; velocities in m/s)
      this.x = 500;
      this.y = 420;
      this.angle = 0;
      this.vx = 0;
      this.vy = 0;
      this.omega = 0;

      // Steering & pedals (smoothed)
      this.steerInput = 0;
      this.steerAngle = 0;
      this.throttle = 0;
      this.brake = 0;
      this.handbrake = false;

      // Drivetrain state
      this.gear = 1; // -1 = R, 0 = N, 1..6
      this.rpm = 1100;
      this.longAccel = 0;
      this.latAccel = 0;
      this.frontLoadRatio = carDef.frontBias;

      // Visual suspension roll/pitch
      this.visualRoll = 0;
      this.visualPitch = 0;
      this.backfireTimer = 0;

      // Telemetry output
      this.telemetry = {
        speedKmh: 0,
        rpm: 1100,
        gear: '1',
        driftAngleDeg: 0,
        slipFrontDeg: 0,
        slipRearDeg: 0,
        latG: 0,
        longG: 0,
        frontLoadPct: 50,
        rearLoadPct: 50,
        tractionPct: 100,
        surfaceName: 'Dry Asphalt',
        surfaceId: 'asphalt',
        surfaceMu: 1.05,
        isDrifting: false,
        rearSlipIntensity: 0,
        frontSlipIntensity: 0,
        fFrontVec: [0, 0],
        fRearVec: [0, 0]
      };
    }

    /**
     * Resets vehicle pose, linear/angular velocity, gearbox, and visual suspension.
     * @param {number} x - World X position in pixels.
     * @param {number} y - World Y position in pixels.
     * @param {number} angle - Heading angle in radians.
     */
    reset(x, y, angle) {
      this.x = x;
      this.y = y;
      this.angle = angle;
      this.vx = 0;
      this.vy = 0;
      this.omega = 0;
      this.steerAngle = 0;
      this.gear = 1;
      this.rpm = 1000;
      this.longAccel = 0;
      this.latAccel = 0;
      this.visualRoll = 0;
      this.visualPitch = 0;
      this.backfireTimer = 0;
    }

    /**
     * Resolves active physics parameters by combining vehicle specs, garage
     * tuning, global settings, and any live Friction Lab overrides.
     * @returns {Object} Effective mass, power, tire compound, grip, and bias settings.
     */
    getEffectiveParams() {
      const car = this.carDef;
      const setup = this.setup;
      const lab = this.lab;

      const tireId = (lab && lab.active && lab.tireType) ? lab.tireType : setup.tireType;
      const tire = FL.TIRE_TYPES[tireId] || FL.TIRE_TYPES.street;

      const eng = FL.ENGINE_LEVELS.find(e => e.level === setup.engineLevel) || FL.ENGINE_LEVELS[0];
      const gripSlider = (lab && lab.active) ? lab.gripMult : setup.gripTuning;
      const suspStiff = (lab && lab.active) ? lab.suspStiff : setup.suspStiff;
      const rearBias = (lab && lab.active) ? lab.rearBias : setup.rearBias;
      const massMult = (lab && lab.active) ? lab.massMult : 1.0;
      const globalSens = FL.storage ? FL.storage.state.settings.steerSensGlobal : 1.0;

      return {
        mass: car.mass * massMult,
        powerMult: eng.mult,
        tire,
        gripMult: car.baseGrip * tire.grip * gripSlider,
        suspStiff,
        rearBias,
        steerSens: setup.steerSens * globalSens,
        surfaceOverride: (lab && lab.active) ? lab.surface : 'auto',
        frictionMult: (lab && lab.active) ? lab.frictionMult : 1.0
      };
    }

    /**
     * Advances vehicle dynamics by one fixed simulation step.
     * @param {number} dt - Fixed timestep in seconds.
     * @param {Object} input - Active control flags (left, right, gas, brake, handbrake).
     * @param {Object} track - Active TrackInstance for surface and barrier lookups.
     * @param {Array|null} extraObstacles - Optional mode obstacles (cones/parked cars).
     * @param {boolean} allowTrackWalls - Whether to enforce track perimeter barriers.
     * @returns {{impact: number, impactPos: {x: number, y: number}|null}} Collision summary.
     */
    step(dt, input, track, extraObstacles, allowTrackWalls) {
      const p = this.getEffectiveParams();
      const car = this.carDef;
      const mass = p.mass;
      const L = (car.length * 0.68) / FL.PX_PER_METER;
      const lf = L * (1 - car.frontBias);
      const lr = L * car.frontBias;
      const Iz = mass * (L * L * 0.26 + 0.55);

      // Update pedal/steer inputs
      const rawSteer = (input.right ? 1 : 0) - (input.left ? 1 : 0);
      this.throttle = input.gas ? 1 : 0;
      this.brake = input.brake ? 1 : 0;
      this.handbrake = !!input.handbrake;

      // Speed-sensitive steering limit + response speed
      const speedMs = Math.hypot(this.vx, this.vy);
      const maxSteerRad = (car.maxSteerDeg * Math.PI) / 180;
      const speedSteerScale = clamp(1.0 - (speedMs / 75) * 0.42, 0.52, 1.0);
      const targetSteer = rawSteer * maxSteerRad * speedSteerScale;
      const steerRate = (5.2 + p.steerSens * 3.8) * dt;
      if (rawSteer !== 0) {
        this.steerAngle += clamp(targetSteer - this.steerAngle, -steerRate, steerRate);
      } else {
        // Self-centering caster effect (faster at speed)
        const returnRate = (6.5 + speedMs * 0.12) * dt;
        this.steerAngle += clamp(-this.steerAngle, -returnRate, returnRate);
      }

      // Local frame vectors
      const cosA = Math.cos(this.angle);
      const sinA = Math.sin(this.angle);
      const vLong = this.vx * cosA + this.vy * sinA;
      const vLat = -this.vx * sinA + this.vy * cosA;

      // Surface lookup
      const surface = track.getSurfaceAt(this.x, this.y, p.surfaceOverride);
      let surfaceMu = surface.mu * p.frictionMult;
      if (surface.id === 'wet') surfaceMu *= p.tire.wetFactor;
      else if (surface.id === 'gravel') surfaceMu *= p.tire.offroadFactor;

      // Weight transfer (longitudinal)
      const weightShift = clamp((mass * this.longAccel * (0.24 - p.suspStiff * 0.06)) / L, -0.24 * mass * G, 0.24 * mass * G);
      const nFront = clamp(mass * G * car.frontBias - weightShift, 0.18 * mass * G, 0.82 * mass * G);
      const nRear = clamp(mass * G * (1 - car.frontBias) + weightShift, 0.18 * mass * G, 0.82 * mass * G);

      // Front & rear grip capacity
      const frontGripBalance = clamp(1.0 - p.rearBias * 0.5, 0.65, 1.35);
      const rearGripBalance = clamp(1.0 + p.rearBias * 0.5, 0.60, 1.35);
      const maxFrontForce = nFront * surfaceMu * p.gripMult * frontGripBalance;
      let maxRearForce = nRear * surfaceMu * p.gripMult * rearGripBalance;

      // Handbrake cuts rear lateral hold significantly
      if (this.handbrake) {
        maxRearForce *= 0.30;
      }

      // Gearbox & Engine Torque
      const prevGear = this.gear;
      const absVLong = Math.abs(vLong);
      if (this.brake && vLong <= 1.2 && !this.throttle) {
        this.gear = -1; // Reverse
      } else if (this.gear === -1 && this.throttle && vLong >= -0.8) {
        this.gear = 1;
      } else if (this.gear >= 1) {
        const wheelSpeedRpm = (absVLong / 0.33) * (60 / (2 * Math.PI)) * GEAR_RATIOS[this.gear - 1] * FINAL_DRIVE * 0.28;
        if (wheelSpeedRpm > 6600 && this.gear < 6 && this.throttle) this.gear++;
        else if (wheelSpeedRpm < 2500 && this.gear > 1) this.gear--;
      }

      if (prevGear !== this.gear && this.throttle && prevGear > 0 && this.gear > prevGear) {
        this.backfireTimer = 0.14;
      }
      if (this.backfireTimer > 0) this.backfireTimer = Math.max(0, this.backfireTimer - dt);

      const gearRatio = this.gear === -1 ? 3.2 : GEAR_RATIOS[Math.max(0, this.gear - 1)];
      const rawRpm = 1000 + (absVLong * 185 * gearRatio * 0.52) + (this.throttle ? 900 : 0);
      this.rpm += (clamp(rawRpm, 950, 7800) - this.rpm) * clamp(dt * 10, 0, 1);

      // Top speed limiter & torque calculation
      const maxSpeedMs = (car.topSpeedKmh * (0.94 + p.powerMult * 0.08)) / 3.6;
      const engineForceBase = (car.power * p.powerMult * 15.5) * (0.72 + 0.28 * gearRatio / 2.2);
      const speedDropoff = clamp(1 - Math.pow(absVLong / maxSpeedMs, 2.2), 0, 1);

      let driveForceFront = 0;
      let driveForceRear = 0;

      if (this.gear === -1) {
        if (this.throttle && vLong < -0.5) {
          // Pressing gas while rolling backward applies forward brakes cleanly
          const brakeF = mass * 12.2 * surfaceMu;
          driveForceFront += brakeF * 0.64;
          driveForceRear += brakeF * 0.36;
        } else if (this.brake) {
          const revF = -car.power * 11.0 * clamp(1 - absVLong / 18, 0, 1);
          driveForceFront = car.drivetrain === 'FWD' ? revF : (car.drivetrain === 'AWD' ? revF * 0.45 : 0);
          driveForceRear = car.drivetrain === 'RWD' ? revF : (car.drivetrain === 'AWD' ? revF * 0.55 : 0);
        }
      } else {
        let longDrive = 0;
        if (this.throttle) {
          longDrive = engineForceBase * speedDropoff;
        } else if (vLong > 0.5) {
          // Engine braking
          longDrive = -mass * 0.85;
        }

        if (this.brake && vLong > 0.5) {
          const brakeF = -mass * 12.8 * surfaceMu;
          driveForceFront += brakeF * 0.64;
          driveForceRear += brakeF * 0.36;
        }

        if (car.drivetrain === 'FWD') driveForceFront += longDrive;
        else if (car.drivetrain === 'RWD') driveForceRear += longDrive;
        else {
          driveForceFront += longDrive * 0.40;
          driveForceRear += longDrive * 0.60;
        }
      }

      if (this.handbrake && absVLong > 0.4) {
        driveForceRear += -Math.sign(vLong || 1) * mass * 9.5 * surfaceMu;
      }

      // Axle Lateral Velocities & Slip Angles
      const vLatFront = vLat + this.omega * lf;
      const vLatRear = vLat - this.omega * lr;

      const cosD = Math.cos(this.steerAngle);
      const sinD = Math.sin(this.steerAngle);

      const vFrontWheelLong = vLong * cosD + vLatFront * sinD;
      const vFrontWheelLat = -vLong * sinD + vLatFront * cosD;

      const alphaFront = Math.atan2(vFrontWheelLat, Math.abs(vFrontWheelLong) + 0.9);
      const alphaRear = Math.atan2(vLatRear, Math.abs(vLong) + 0.9);

      const tireCurve = (alpha) => {
        const s = Math.abs(alpha) / p.tire.slipPeak;
        if (s <= 1.0) return Math.sin(s * Math.PI * 0.5);
        return p.tire.driftFalloff + (1.0 - p.tire.driftFalloff) * Math.exp(-(s - 1.0) * 1.45);
      };

      const stopSmoothF = clamp(Math.hypot(vFrontWheelLong, vFrontWheelLat) / 0.85, 0, 1);
      const stopSmoothR = clamp(Math.hypot(vLong, vLatRear) / 0.85, 0, 1);

      let latForceFrontWheel = -Math.sign(vFrontWheelLat) * maxFrontForce * tireCurve(alphaFront) * stopSmoothF;
      let latForceRear = -Math.sign(vLatRear) * maxRearForce * tireCurve(alphaRear) * stopSmoothR;

      // Kamm / Friction Circle coupling between longitudinal drive & lateral grip
      const fTotalFront = Math.hypot(driveForceFront, latForceFrontWheel);
      if (fTotalFront > maxFrontForce && fTotalFront > 1e-3) {
        const ratio = maxFrontForce / fTotalFront;
        driveForceFront *= ratio;
        latForceFrontWheel *= ratio;
      }

      const fTotalRear = Math.hypot(driveForceRear, latForceRear);
      if (fTotalRear > maxRearForce && fTotalRear > 1e-3) {
        const ratio = maxRearForce / fTotalRear;
        driveForceRear *= ratio;
        latForceRear *= ratio;
      }

      // Rotate front wheel forces back into car body frame
      const fxFront = driveForceFront * cosD - latForceFrontWheel * sinD;
      const fyFront = driveForceFront * sinD + latForceFrontWheel * cosD;
      const fxRear = driveForceRear;
      const fyRear = latForceRear;

      // Aerodynamic drag & rolling resistance
      const aeroDrag = -0.44 * vLong * Math.abs(vLong);
      const rollRes = -mass * 0.16 * surface.drag * vLong;
      const latDrag = -0.75 * vLat * Math.abs(vLat);

      const totalFxBody = fxFront + fxRear + aeroDrag + rollRes;
      const totalFyBody = fyFront + fyRear + latDrag;

      // Yaw torque + natural angular damping
      const torque = lf * fyFront - lr * fyRear - this.omega * mass * 0.48;

      const axBody = totalFxBody / mass;
      const ayBody = totalFyBody / mass;
      this.longAccel = axBody;
      this.latAccel = ayBody;

      // Integrate body accelerations into world velocity
      const axWorld = axBody * cosA - ayBody * sinA;
      const ayWorld = axBody * sinA + ayBody * cosA;

      this.vx += axWorld * dt;
      this.vy += ayWorld * dt;
      this.omega += (torque / Iz) * dt;

      // Clean full stop deadband
      if (!this.throttle && !this.brake && Math.hypot(this.vx, this.vy) < 0.22 && Math.abs(this.omega) < 0.08) {
        this.vx = 0;
        this.vy = 0;
        this.omega = 0;
      }

      // Integrate position & heading
      this.x += this.vx * FL.PX_PER_METER * dt;
      this.y += this.vy * FL.PX_PER_METER * dt;
      this.angle += this.omega * dt;

      // Visual suspension pitch & roll
      const suspResp = clamp(dt * (8 + p.suspStiff * 10), 0, 1);
      const targetRoll = clamp((-ayBody / G) * (1.15 - p.suspStiff * 0.65), -1, 1);
      const targetPitch = clamp((axBody / G) * (1.1 - p.suspStiff * 0.6), -1, 1);
      this.visualRoll += (targetRoll - this.visualRoll) * suspResp;
      this.visualPitch += (targetPitch - this.visualPitch) * suspResp;

      // Collisions with track barriers and mode obstacles
      let impact = 0;
      let impactPos = null;
      if (allowTrackWalls) {
        const wallHit = this.resolveTrackBarrier(track);
        if (wallHit.hit) {
          impact = Math.max(impact, wallHit.impulse);
          impactPos = wallHit.pos;
        }
      }
      if (extraObstacles && extraObstacles.length) {
        const obsHit = this.resolveObstacles(extraObstacles);
        if (obsHit.hit) {
          impact = Math.max(impact, obsHit.impulse);
          impactPos = obsHit.pos;
        }
      }

      // Compute Drift & Telemetry
      const newSpeedMs = Math.hypot(this.vx, this.vy);
      const velAngle = Math.atan2(this.vy, this.vx);
      let driftRad = velAngle - this.angle;
      while (driftRad > Math.PI) driftRad -= Math.PI * 2;
      while (driftRad < -Math.PI) driftRad += Math.PI * 2;

      const driftAngleDeg = newSpeedMs > 2.2 ? Math.abs((driftRad * 180) / Math.PI) : 0;
      const slipFrontDeg = Math.abs((alphaFront * 180) / Math.PI);
      const slipRearDeg = Math.abs((alphaRear * 180) / Math.PI);
      const rearSlipIntensity = clamp((slipRearDeg - 6) / 28 + (this.handbrake && newSpeedMs > 3 ? 0.65 : 0) + (this.throttle && car.drivetrain !== 'FWD' && fTotalRear >= maxRearForce * 0.95 && newSpeedMs > 2 ? 0.4 : 0), 0, 1);
      const frontSlipIntensity = clamp((slipFrontDeg - 8) / 28, 0, 1);
      const isDrifting = newSpeedMs > 5.5 && driftAngleDeg > 11 && driftAngleDeg < 115;

      const totalLoad = nFront + nRear;
      const tractionPct = clamp(Math.round((1 - Math.max(rearSlipIntensity, frontSlipIntensity) * 0.72) * 100), 12, 100);

      this.telemetry = {
        speedKmh: Math.round(newSpeedMs * 3.6),
        rpm: Math.round(this.rpm),
        gear: this.gear === -1 ? 'R' : (newSpeedMs < 0.3 && !this.throttle ? 'N' : String(this.gear)),
        driftAngleDeg: Math.round(driftAngleDeg),
        signedDriftRad: driftRad,
        slipFrontDeg: Math.round(slipFrontDeg),
        slipRearDeg: Math.round(slipRearDeg),
        latG: Number((ayBody / G).toFixed(2)),
        longG: Number((axBody / G).toFixed(2)),
        frontLoadPct: Math.round((nFront / totalLoad) * 100),
        rearLoadPct: Math.round((nRear / totalLoad) * 100),
        tractionPct,
        surfaceName: surface.name,
        surfaceId: surface.id,
        surfaceMu: Number(surfaceMu.toFixed(2)),
        isDrifting,
        rearSlipIntensity,
        frontSlipIntensity,
        fFrontVec: [fxFront / (mass * G), fyFront / (mass * G)],
        fRearVec: [fxRear / (mass * G), fyRear / (mass * G)]
      };

      return { impact, impactPos };
    }

    /**
     * Resolves collisions against the track outer barrier boundary.
     * @param {Object} track - Active TrackInstance.
     * @returns {{hit: boolean, impulse: number, pos?: {x: number, y: number}}} Hit details.
     */
    resolveTrackBarrier(track) {
      const nearest = track.findNearestPoint(this.x, this.y);
      const maxDist = track.getBarrierRadius() - this.carDef.width * 0.52;
      if (nearest.dist > maxDist) {
        const dx = this.x - nearest.pt[0];
        const dy = this.y - nearest.pt[1];
        const d = Math.hypot(dx, dy) || 1;
        const nx = dx / d;
        const ny = dy / d;

        // Push car inside barrier
        this.x = nearest.pt[0] + nx * maxDist;
        this.y = nearest.pt[1] + ny * maxDist;

        // Outward normal velocity
        const vn = this.vx * nx + this.vy * ny;
        if (vn > 0) {
          const restitution = 0.32;
          this.vx -= (1 + restitution) * vn * nx;
          this.vy -= (1 + restitution) * vn * ny;
          // Tangential wall friction
          this.vx *= 0.88;
          this.vy *= 0.88;
          this.omega *= 0.65;
          return {
            hit: true,
            impulse: vn,
            pos: { x: this.x + nx * 14, y: this.y + ny * 14 }
          };
        }
      }
      return { hit: false, impulse: 0 };
    }

    /**
     * Resolves collisions against parking mission cones and parked vehicles.
     * @param {Array<Object>} obstacles - List of obstacle descriptors.
     * @returns {{hit: boolean, impulse: number, pos: {x: number, y: number}|null}} Hit details.
     */
    resolveObstacles(obstacles) {
      const carRadius = this.carDef.width * 0.56;
      let maxImpulse = 0;
      let hitPos = null;

      for (let i = 0; i < obstacles.length; i++) {
        const ob = obstacles[i];
        if (ob.type === 'cone') {
          const dx = this.x - ob.x;
          const dy = this.y - ob.y;
          const minD = carRadius + 9;
          const dist = Math.hypot(dx, dy);
          if (dist < minD && dist > 0.01) {
            const nx = dx / dist;
            const ny = dy / dist;
            // Cones get knocked away!
            ob.vx = (ob.vx || 0) - nx * 140 + this.vx * 11;
            ob.vy = (ob.vy || 0) - ny * 140 + this.vy * 11;
            ob.knocked = true;
            this.vx *= 0.94;
            this.vy *= 0.94;
            maxImpulse = Math.max(maxImpulse, 2.5);
            hitPos = { x: ob.x, y: ob.y };
          }
        } else if (ob.type === 'car') {
          // Approximate parked car as two circles along its length for accurate OBB-like collision
          const c = Math.cos(ob.angle);
          const s = Math.sin(ob.angle);
          const offsets = [-ob.w * 0.25, ob.w * 0.25];
          const obRadius = ob.h * 0.52;
          for (const off of offsets) {
            const ox = ob.x + c * off;
            const oy = ob.y + s * off;
            const dx = this.x - ox;
            const dy = this.y - oy;
            const dist = Math.hypot(dx, dy);
            const minD = carRadius + obRadius;
            if (dist < minD && dist > 0.01) {
              const nx = dx / dist;
              const ny = dy / dist;
              this.x += nx * (minD - dist);
              this.y += ny * (minD - dist);
              const vn = this.vx * nx + this.vy * ny;
              if (vn < 0) {
                this.vx -= 1.35 * vn * nx;
                this.vy -= 1.35 * vn * ny;
                this.omega += (Math.random() - 0.5) * 1.2;
                maxImpulse = Math.max(maxImpulse, Math.abs(vn));
                hitPos = { x: ox + nx * obRadius, y: oy + ny * obRadius };
              }
            }
          }
        }
      }

      return { hit: maxImpulse > 0, impulse: maxImpulse, pos: hitPos };
    }

    /**
     * Computes world-space positions of all four tire contact patches.
     * @returns {{fl: Object, fr: Object, rl: Object, rr: Object}} Tire coordinates.
     */
    getTireWorldPositions() {
      const c = Math.cos(this.angle);
      const s = Math.sin(this.angle);
      const fx = this.carDef.length * 0.32;
      const rx = -this.carDef.length * 0.32;
      const hw = this.carDef.width * 0.44;

      return {
        fl: { x: this.x + c * fx - s * (-hw), y: this.y + s * fx + c * (-hw) },
        fr: { x: this.x + c * fx - s * hw, y: this.y + s * fx + c * hw },
        rl: { x: this.x + c * rx - s * (-hw), y: this.y + s * rx + c * (-hw) },
        rr: { x: this.x + c * rx - s * hw, y: this.y + s * rx + c * hw }
      };
    }
  }

  FL.CarPhysics = CarPhysics;
})(window.FrictionLab);
