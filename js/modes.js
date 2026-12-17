/**
 * @fileoverview Game mode state machines and scoring controllers for FRICTION LAB.
 * Supports Free Drive, Drift Challenge, Time Trial, Friction Lab, and
 * Parking Challenge missions.
 */
window.FrictionLab = window.FrictionLab || {};

(function (FL) {
  'use strict';

  /**
   * Formats elapsed seconds as MM:SS.CC.
   * @param {number} sec - Duration in seconds.
   * @returns {string} Formatted lap/mission time string.
   */
  function formatTime(sec) {
    const s = Math.max(0, sec);
    const mins = Math.floor(s / 60);
    const secs = Math.floor(s % 60);
    const ms = Math.floor((s % 1) * 100);
    return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${String(ms).padStart(2, '0')}`;
  }

  /**
   * Wraps an angle in radians into the range [-PI, PI].
   * @param {number} a - Angle in radians.
   * @returns {number} Normalized angle in radians.
   */
  function normAngle(a) {
    while (a > Math.PI) a -= Math.PI * 2;
    while (a < -Math.PI) a += Math.PI * 2;
    return a;
  }

  /** Manages mode rules, timers, scoring, HUD columns, and world overlays. */
  class ModeController {
    constructor(modeId, track, opts) {
      this.id = modeId;
      this.track = track;
      this.opts = opts || {};
      this.finished = false;
      this.elapsed = 0;

      // Common drift tracking (used in Drift Challenge & Free Drive)
      this.bankedDrift = 0;
      this.liveDrift = 0;
      this.driftMult = 1.0;
      this.driftGrace = 0;
      this.driftTime = 0;

      // Free drive milestones
      this.freeCoinsEarned = 0;
      this.distanceM = 0;
      this.topSpeedKmh = 0;

      // Drift challenge config
      this.driftTimeLimit = 65;

      // Time trial state
      this.totalLaps = 3;
      this.currentLap = 1;
      this.lapStartTime = 0;
      this.bestLap = Infinity;
      this.nextCheckpoint = 1; // 1..7 then 0 for finish line

      // Friction Lab overrides
      this.labState = {
        active: modeId === 'lab',
        tireType: FL.storage.getActiveSetup().tireType,
        surface: 'auto',
        gripMult: 1.0,
        frictionMult: 1.0,
        suspStiff: FL.storage.getActiveSetup().suspStiff,
        rearBias: FL.storage.getActiveSetup().rearBias,
        massMult: 1.0
      };

      // Parking challenge state
      this.mission = null;
      this.obstacles = [];
      this.parkHoldTimer = 0;
      this.parkBumps = 0;
      this.parkBumpCooldown = 0;
      this.parkAligned = false;

      if (modeId === 'parking') {
        const mIdx = this.opts.parkingIndex || 0;
        this.mission = FL.PARKING_MISSIONS[mIdx] || FL.PARKING_MISSIONS[0];
        this.obstacles = this.mission.obstacles.map(o => Object.assign({ vx: 0, vy: 0, knocked: false }, o));
        if (this.mission.surface && this.mission.surface !== 'asphalt') {
          this.labState.surface = this.mission.surface;
        }
        // Compute clean rectangular parking lot bounds encompassing start, target, and obstacles
        const xs = [this.mission.start.x, this.mission.target.x, ...this.obstacles.map(o => o.x)];
        const ys = [this.mission.start.y, this.mission.target.y, ...this.obstacles.map(o => o.y)];
        this.parkBounds = {
          minX: Math.min(...xs) - 180,
          maxX: Math.max(...xs) + 180,
          minY: Math.min(...ys) - 150,
          maxY: Math.max(...ys) + 150
        };
      }
    }

    getSpawnPose() {
      if (this.id === 'parking' && this.mission) {
        return { x: this.mission.start.x, y: this.mission.start.y, angle: this.mission.start.angle };
      }
      return this.track.getSpawnPose();
    }

    getExtraObstacles() {
      return this.id === 'parking' ? this.obstacles : null;
    }

    allowTrackWalls() {
      return this.id !== 'parking';
    }

    getMinimapTarget() {
      if (this.id === 'parking' && this.mission) return this.mission.target;
      if (this.id === 'time') return this.track.checkpoints[this.nextCheckpoint];
      return null;
    }

    /**
     * Advances mode timers, drift combos, checkpoint detection, and mission goals.
     * @param {number} dt - Fixed timestep in seconds.
     * @param {Object} car - Active CarPhysics instance.
     * @param {number} impact - Collision impulse magnitude from the current step.
     * @param {Function} onFinish - Callback invoked with results payload when ended.
     */
    update(dt, car, impact, onFinish) {
      if (this.finished) return;
      this.elapsed += dt;

      const t = car.telemetry;
      this.distanceM += (Math.hypot(car.vx, car.vy)) * dt;
      if (t.speedKmh > this.topSpeedKmh) this.topSpeedKmh = t.speedKmh;

      // Update dynamic knocked cones & enforce parking lot perimeter in Parking Mode
      if (this.id === 'parking' && this.parkBounds) {
        const b = this.parkBounds;
        const pad = car.carDef.width * 0.55;
        if (car.x < b.minX + pad) { car.x = b.minX + pad; if (car.vx < 0) car.vx *= -0.3; }
        if (car.x > b.maxX - pad) { car.x = b.maxX - pad; if (car.vx > 0) car.vx *= -0.3; }
        if (car.y < b.minY + pad) { car.y = b.minY + pad; if (car.vy < 0) car.vy *= -0.3; }
        if (car.y > b.maxY - pad) { car.y = b.maxY - pad; if (car.vy > 0) car.vy *= -0.3; }

        for (const ob of this.obstacles) {
          if (ob.type === 'cone' && (ob.vx || ob.vy)) {
            ob.x += ob.vx * dt;
            ob.y += ob.vy * dt;
            ob.vx *= Math.exp(-5 * dt);
            ob.vy *= Math.exp(-5 * dt);
          }
        }
      }

      // Drift scoring logic (shared by Free Drive & Drift Challenge)
      if (this.id === 'drift' || this.id === 'free') {
        if (impact > 4.2 && this.liveDrift > 0) {
          // Crash breaks unbanked combo!
          this.liveDrift = 0;
          this.driftMult = 1.0;
          this.driftGrace = 0;
          this.driftTime = 0;
          if (FL.ui) FL.ui.showToast('WALL HIT — DRIFT LOST!');
        } else if (t.isDrifting) {
          this.driftTime += dt;
          const angleScore = Math.min(1.5, t.driftAngleDeg / 35);
          const speedScore = Math.min(2.2, t.speedKmh / 65);
          this.liveDrift += dt * 420 * angleScore * speedScore;
          this.driftMult = Math.min(5.0, 1.0 + Math.floor(this.driftTime / 1.8) * 0.5);
          this.driftGrace = 2.0;
        } else if (this.liveDrift > 0) {
          this.driftGrace -= dt;
          if (this.driftGrace <= 0) {
            const banked = Math.round(this.liveDrift * this.driftMult);
            this.bankedDrift += banked;
            if (this.id === 'free' && banked >= 150) {
              const cReward = Math.max(5, Math.floor(banked / 80));
              this.freeCoinsEarned += cReward;
              FL.storage.addCoins(cReward);
            }
            this.liveDrift = 0;
            this.driftMult = 1.0;
            this.driftTime = 0;
          }
        }
      }

      // Mode-specific rules
      if (this.id === 'drift') {
        if (this.elapsed >= this.driftTimeLimit) {
          this.bankedDrift += Math.round(this.liveDrift * this.driftMult);
          this.liveDrift = 0;
          this.finished = true;
          this.finishDriftChallenge(onFinish);
        }
      } else if (this.id === 'time') {
        const cp = this.track.checkpoints[this.nextCheckpoint];
        const dist = Math.hypot(car.x - cp.x, car.y - cp.y);
        if (dist < this.track.def.roadWidth * 0.72) {
          if (this.nextCheckpoint === 0) {
            const lapTime = this.elapsed - this.lapStartTime;
            if (lapTime < this.bestLap) this.bestLap = lapTime;
            this.lapStartTime = this.elapsed;
            FL.audio.playChime(660);

            if (this.currentLap >= this.totalLaps) {
              this.finished = true;
              this.finishTimeTrial(onFinish);
              return;
            }
            this.currentLap++;
            this.nextCheckpoint = 1;
          } else {
            this.nextCheckpoint = (this.nextCheckpoint + 1) % this.track.checkpoints.length;
          }
        }
      } else if (this.id === 'parking' && this.mission) {
        if (this.parkBumpCooldown > 0) this.parkBumpCooldown -= dt;
        if (impact > 1.2 && this.parkBumpCooldown <= 0) {
          this.parkBumps++;
          this.parkBumpCooldown = 0.7;
          FL.ui.showToast('BUMP! Watch your clearance');
        }

        const tgt = this.mission.target;
        const dist = Math.hypot(car.x - tgt.x, car.y - tgt.y);
        const angleErr = Math.abs(normAngle(car.angle - tgt.angle));
        this.parkAligned = dist < 24 && angleErr < 0.30; // ~17 deg tolerance

        if (this.parkAligned && t.speedKmh < 3) {
          this.parkHoldTimer += dt;
          if (this.parkHoldTimer >= 1.15) {
            this.finished = true;
            this.finishParking(onFinish);
            return;
          }
        } else {
          this.parkHoldTimer = Math.max(0, this.parkHoldTimer - dt * 1.5);
        }

        if (this.elapsed >= this.mission.timeLimit) {
          this.finished = true;
          onFinish({
            badge: 'TIME EXPIRED',
            title: 'MISSION FAILED',
            coins: 25,
            stats: [
              { label: 'BUMPS', value: String(this.parkBumps) },
              { label: 'DISTANCE TO BAY', value: `${Math.round(dist)} px` }
            ]
          });
        }
      }
    }

    /** Finalizes Drift Challenge score, medal tier, track record, and coin payout. */
    finishDriftChallenge(onFinish) {
      const score = Math.round(this.bankedDrift);
      const targets = this.track.def.driftTargets;
      let medal = 'COMPLETE';
      let bonus = 80;
      if (score >= targets[2]) { medal = 'GOLD MEDAL'; bonus = 450; }
      else if (score >= targets[1]) { medal = 'SILVER MEDAL'; bonus = 280; }
      else if (score >= targets[0]) { medal = 'BRONZE MEDAL'; bonus = 160; }

      const prevBest = FL.storage.state.records.bestDriftByTrack[this.track.def.id] || 0;
      if (score > prevBest) {
        FL.storage.state.records.bestDriftByTrack[this.track.def.id] = score;
      }

      const coins = bonus + Math.floor(score / 45);
      FL.storage.addCoins(coins);
      FL.audio.playChime(780);

      onFinish({
        badge: 'DRIFT CHALLENGE',
        title: medal,
        coins,
        stats: [
          { label: 'DRIFT SCORE', value: score.toLocaleString() },
          { label: 'BEST TRACK SCORE', value: Math.max(score, prevBest).toLocaleString() },
          { label: 'TOP SPEED', value: `${this.topSpeedKmh} km/h` },
          { label: 'GOLD TARGET', value: targets[2].toLocaleString() }
        ]
      });
    }

    /** Finalizes 3-lap Time Trial total time, medal tier, best lap, and coin payout. */
    finishTimeTrial(onFinish) {
      const total = this.elapsed;
      const targets = this.track.def.targetTimes; // [bronze, silver, gold]
      let medal = 'FINISHED';
      let coins = 120;
      if (total <= targets[2]) { medal = 'GOLD MEDAL'; coins = 500; }
      else if (total <= targets[1]) { medal = 'SILVER MEDAL'; coins = 320; }
      else if (total <= targets[0]) { medal = 'BRONZE MEDAL'; coins = 200; }

      const prev = FL.storage.state.records.bestLapByTrack[this.track.def.id];
      if (!prev || this.bestLap < prev) {
        FL.storage.state.records.bestLapByTrack[this.track.def.id] = this.bestLap;
      }

      FL.storage.addCoins(coins);
      FL.audio.playChime(820);

      onFinish({
        badge: 'TIME TRIAL • 3 LAPS',
        title: medal,
        coins,
        stats: [
          { label: 'TOTAL TIME', value: formatTime(total) },
          { label: 'BEST LAP', value: formatTime(this.bestLap) },
          { label: 'GOLD TARGET', value: formatTime(targets[2]) },
          { label: 'TOP SPEED', value: `${this.topSpeedKmh} km/h` }
        ]
      });
    }

    /** Finalizes Parking Challenge star rating, record update, and coin reward. */
    finishParking(onFinish) {
      const m = this.mission;
      let stars = 3;
      if (this.parkBumps > 0) stars--;
      if (this.elapsed > m.timeLimit * 0.65) stars--;
      stars = Math.max(1, stars);

      const prevStars = FL.storage.state.records.parkingStars[m.id] || 0;
      if (stars > prevStars) {
        FL.storage.state.records.parkingStars[m.id] = stars;
      }

      const coins = Math.round(m.reward * (0.5 + stars * 0.25));
      FL.storage.addCoins(coins);
      FL.audio.playChime(880);

      const mIdx = FL.PARKING_MISSIONS.findIndex(x => x.id === m.id);
      onFinish({
        badge: m.name,
        title: `${'★'.repeat(stars)}${'☆'.repeat(3 - stars)} PARKED!`,
        coins,
        nextParkingIndex: mIdx + 1 < FL.PARKING_MISSIONS.length ? mIdx + 1 : null,
        stats: [
          { label: 'TIME', value: formatTime(this.elapsed) },
          { label: 'BUMPS', value: String(this.parkBumps) },
          { label: 'RATING', value: `${stars} / 3 STARS` },
          { label: 'LIMIT', value: `${m.timeLimit}s` }
        ]
      });
    }

    /**
     * Returns the three top-center HUD stat columns tailored to the active mode.
     * @param {Object} car - Active CarPhysics instance.
     * @returns {Array<{label: string, val: string, accent?: boolean}>} HUD columns.
     */
    getHudColumns(car) {
      const t = car.telemetry;
      if (this.id === 'free') {
        return [
          { label: 'DRIFT TOTAL', val: this.bankedDrift.toLocaleString(), accent: true },
          { label: 'SURFACE', val: t.surfaceName },
          { label: 'EARNED', val: `+${this.freeCoinsEarned} ◈` }
        ];
      }
      if (this.id === 'drift') {
        const rem = Math.max(0, this.driftTimeLimit - this.elapsed);
        return [
          { label: 'SCORE', val: this.bankedDrift.toLocaleString(), accent: true },
          { label: 'TIME LEFT', val: `${Math.ceil(rem)}s` },
          { label: 'GOLD', val: this.track.def.driftTargets[2].toLocaleString() }
        ];
      }
      if (this.id === 'time') {
        return [
          { label: 'LAP', val: `${this.currentLap}/${this.totalLaps}`, accent: true },
          { label: 'TIME', val: formatTime(this.elapsed) },
          { label: 'BEST', val: this.bestLap < Infinity ? formatTime(this.bestLap) : '--:--.--' }
        ];
      }
      if (this.id === 'lab') {
        return [
          { label: 'SURFACE', val: `${t.surfaceName} (μ ${t.surfaceMu})`, accent: true },
          { label: 'TRACTION', val: `${t.tractionPct}%` },
          { label: 'SLIP ANGLE', val: `${t.driftAngleDeg}°` }
        ];
      }
      if (this.id === 'parking' && this.mission) {
        const rem = Math.max(0, this.mission.timeLimit - this.elapsed);
        const holdPct = Math.round((this.parkHoldTimer / 1.15) * 100);
        return [
          { label: 'TIME LEFT', val: `${Math.ceil(rem)}s`, accent: rem < 10 },
          { label: 'BUMPS', val: String(this.parkBumps) },
          { label: 'LOCK IN', val: this.parkAligned ? `${holdPct}%` : 'ALIGN', accent: this.parkAligned }
        ];
      }
      return [];
    }

    /**
     * Draws mode-specific world markers (next Time Trial checkpoint or Parking bay/obstacles).
     * @param {CanvasRenderingContext2D} ctx - World-space 2D rendering context.
     */
    renderWorldOverlay(ctx) {
      if (this.id === 'time') {
        const cp = this.track.checkpoints[this.nextCheckpoint];
        ctx.save();
        ctx.translate(cp.x, cp.y);
        ctx.rotate(Math.atan2(cp.ty, cp.tx));
        ctx.strokeStyle = this.nextCheckpoint === 0 ? '#22c55e' : 'rgba(255, 90, 31, 0.85)';
        ctx.lineWidth = 4;
        ctx.setLineDash([12, 10]);
        const hw = this.track.def.roadWidth * 0.48;
        ctx.beginPath();
        ctx.moveTo(0, -hw);
        ctx.lineTo(0, hw);
        ctx.stroke();
        ctx.restore();
      } else if (this.id === 'parking' && this.mission) {
        if (this.parkBounds) {
          const b = this.parkBounds;
          ctx.fillStyle = this.mission.surface === 'wet' ? '#17202c' : '#1e232d';
          ctx.fillRect(b.minX, b.minY, b.maxX - b.minX, b.maxY - b.minY);
          ctx.strokeStyle = '#ff5a1f';
          ctx.lineWidth = 4;
          ctx.strokeRect(b.minX, b.minY, b.maxX - b.minX, b.maxY - b.minY);
        }
        const tgt = this.mission.target;
        // Draw Target Parking Bay
        ctx.save();
        ctx.translate(tgt.x, tgt.y);
        ctx.rotate(tgt.angle);
        ctx.fillStyle = this.parkAligned ? 'rgba(34, 197, 94, 0.25)' : 'rgba(255, 90, 31, 0.16)';
        ctx.fillRect(-tgt.w * 0.5, -tgt.h * 0.5, tgt.w, tgt.h);
        ctx.strokeStyle = this.parkAligned ? '#22c55e' : '#ff5a1f';
        ctx.lineWidth = 3;
        ctx.strokeRect(-tgt.w * 0.5, -tgt.h * 0.5, tgt.w, tgt.h);

        // Directional chevron inside bay showing target nose direction
        ctx.strokeStyle = this.parkAligned ? '#86efac' : '#ffd3c2';
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.moveTo(-6, -9);
        ctx.lineTo(8, 0);
        ctx.lineTo(-6, 9);
        ctx.stroke();
        ctx.restore();

        // Draw Obstacles (cones & parked cars)
        for (const ob of this.obstacles) {
          ctx.save();
          ctx.translate(ob.x, ob.y);
          if (ob.type === 'cone') {
            ctx.fillStyle = '#ff5a1f';
            ctx.beginPath();
            ctx.arc(0, 0, 8, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#fff';
            ctx.beginPath();
            ctx.arc(0, 0, 3.5, 0, Math.PI * 2);
            ctx.fill();
          } else if (ob.type === 'car') {
            ctx.rotate(ob.angle);
            ctx.fillStyle = ob.color || '#475569';
            ctx.fillRect(-ob.w * 0.5, -ob.h * 0.5, ob.w, ob.h);
            ctx.fillStyle = '#0f172a';
            ctx.fillRect(-ob.w * 0.24, -ob.h * 0.36, ob.w * 0.46, ob.h * 0.72);
            ctx.strokeStyle = 'rgba(255,255,255,0.2)';
            ctx.lineWidth = 1.5;
            ctx.strokeRect(-ob.w * 0.5, -ob.h * 0.5, ob.w, ob.h);
          }
          ctx.restore();
        }
      }
    }
  }

  FL.ModeController = ModeController;
  FL.formatTime = formatTime;
})(window.FrictionLab);
