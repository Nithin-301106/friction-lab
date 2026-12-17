/**
 * @fileoverview HTML5 Canvas 2D renderer for FRICTION LAB.
 * Handles HiDPI viewport scaling, camera follow/zoom/shake, persistent
 * half-resolution tire skidmarks, particle pooling, vehicle rendering,
 * showcase previews, minimap, and analog/arc speedometer gauge.
 */
window.FrictionLab = window.FrictionLab || {};

(function (FL) {
  'use strict';

  /** Renders the driving world, effects, garage previews, and HUD gauges. */
  class GameRenderer {
    constructor(canvas) {
      this.canvas = canvas;
      this.ctx = canvas.getContext('2d', { alpha: false });

      this.camX = 500;
      this.camY = 420;
      this.camZoom = 1.0;
      this.shake = 0;

      // Persistent skidmark buffer at 0.5x world resolution for mobile performance
      this.skidScale = 0.5;
      this.skidCanvas = document.createElement('canvas');
      this.skidCanvas.width = 1500;
      this.skidCanvas.height = 1125;
      this.skidCtx = this.skidCanvas.getContext('2d');
      this.prevTires = null;

      // Particle pool
      this.particles = [];
      this.rainDrops = [];
      for (let i = 0; i < 70; i++) {
        this.rainDrops.push({
          x: Math.random(),
          y: Math.random(),
          len: 14 + Math.random() * 14,
          speed: 0.9 + Math.random() * 0.6
        });
      }
    }

    /** Updates canvas backing store resolution for the active devicePixelRatio. */
    resize() {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = window.innerWidth;
      const h = window.innerHeight;
      this.canvas.width = Math.floor(w * dpr);
      this.canvas.height = Math.floor(h * dpr);
      this.dpr = dpr;
      this.viewW = w;
      this.viewH = h;
    }

    /** Clears accumulated skidmarks, previous tire history, and active particles. */
    clearSkids() {
      this.skidCtx.clearRect(0, 0, this.skidCanvas.width, this.skidCanvas.height);
      this.prevTires = null;
      this.particles.length = 0;
    }

    resetCamera(x, y) {
      this.camX = x;
      this.camY = y;
      this.camZoom = 1.05;
      this.shake = 0;
      this.prevTires = null;
    }

    addShake(amount) {
      this.shake = Math.min(18, this.shake + amount);
    }

    spawnParticle(x, y, vx, vy, size, life, color, grow) {
      const high = FL.storage.state.settings.highParticles;
      const cap = high ? 240 : 90;
      if (this.particles.length >= cap) this.particles.shift();
      this.particles.push({ x, y, vx, vy, size, life, maxLife: life, color, grow: grow || 12 });
    }

    /**
     * Advances skidmark drawing, smoke/spray/backfire particles, camera tracking,
     * screen shake decay, and weather particles.
     * @param {number} dt - Fixed timestep in seconds.
     * @param {Object} car - Active CarPhysics instance.
     * @param {Object} track - Active TrackInstance.
     */
    updateEffects(dt, car, track) {
      const t = car.telemetry;
      const tires = car.getTireWorldPositions();
      const s = this.skidScale;

      // Draw skidmarks when slipping on asphalt/track/wet/gravel
      if (this.prevTires && t.speedKmh > 10) {
        const rearSlip = t.rearSlipIntensity;
        const frontSlip = t.frontSlipIntensity;
        const isWet = t.surfaceId === 'wet' || t.surfaceId === 'ice';
        const skidColor = isWet ? 'rgba(148, 197, 255, ' : (t.surfaceId === 'gravel' ? 'rgba(120, 92, 64, ' : 'rgba(12, 13, 16, ');

        if (rearSlip > 0.16) {
          const alpha = Math.min(0.65, rearSlip * (isWet ? 0.32 : 0.72));
          this.skidCtx.strokeStyle = skidColor + alpha.toFixed(2) + ')';
          this.skidCtx.lineWidth = 4.2;
          this.skidCtx.lineCap = 'round';
          this.skidCtx.beginPath();
          this.skidCtx.moveTo(this.prevTires.rl.x * s, this.prevTires.rl.y * s);
          this.skidCtx.lineTo(tires.rl.x * s, tires.rl.y * s);
          this.skidCtx.moveTo(this.prevTires.rr.x * s, this.prevTires.rr.y * s);
          this.skidCtx.lineTo(tires.rr.x * s, tires.rr.y * s);
          this.skidCtx.stroke();

          // Tire smoke / spray / dust particles
          if (Math.random() < (FL.storage.state.settings.highParticles ? 0.85 : 0.4)) {
            const pColor = isWet ? 'rgba(186, 230, 253, 0.45)' : (t.surfaceId === 'gravel' ? 'rgba(180, 145, 105, 0.45)' : 'rgba(215, 222, 232, 0.40)');
            for (const w of [tires.rl, tires.rr]) {
              this.spawnParticle(
                w.x + (Math.random() - 0.5) * 6,
                w.y + (Math.random() - 0.5) * 6,
                (Math.random() - 0.5) * 24 - car.vx * 1.4,
                (Math.random() - 0.5) * 24 - car.vy * 1.4,
                7 + Math.random() * 6,
                0.45 + Math.random() * 0.35,
                pColor,
                22
              );
            }
          }
        }

        if (frontSlip > 0.25) {
          const alpha = Math.min(0.45, frontSlip * 0.5);
          this.skidCtx.strokeStyle = skidColor + alpha.toFixed(2) + ')';
          this.skidCtx.lineWidth = 3.5;
          this.skidCtx.beginPath();
          this.skidCtx.moveTo(this.prevTires.fl.x * s, this.prevTires.fl.y * s);
          this.skidCtx.lineTo(tires.fl.x * s, tires.fl.y * s);
          this.skidCtx.moveTo(this.prevTires.fr.x * s, this.prevTires.fr.y * s);
          this.skidCtx.lineTo(tires.fr.x * s, tires.fr.y * s);
          this.skidCtx.stroke();
        }
      }
      this.prevTires = tires;

      // Exhaust backfire flames on upshift
      if (car.backfireTimer > 0) {
        const c = Math.cos(car.angle);
        const sA = Math.sin(car.angle);
        const ex = car.x - c * (car.carDef.length * 0.54) - sA * 6;
        const ey = car.y - sA * (car.carDef.length * 0.54) + c * 6;
        this.spawnParticle(ex, ey, -c * 90, -sA * 90, 5, 0.14, 'rgba(255, 115, 29, 0.9)', -8);
      }

      // Update particles
      for (let i = this.particles.length - 1; i >= 0; i--) {
        const p = this.particles[i];
        p.life -= dt;
        if (p.life <= 0) {
          this.particles.splice(i, 1);
          continue;
        }
        p.x += p.vx * dt;
        p.y += p.vy * dt;
        p.size += p.grow * dt;
      }

      // Smooth camera follow with velocity lookahead & speed zoom
      const speedMs = Math.hypot(car.vx, car.vy);
      const lookX = car.x + car.vx * 5.2;
      const lookY = car.y + car.vy * 5.2;
      const followRate = 1 - Math.exp(-7.5 * dt);
      this.camX += (lookX - this.camX) * followRate;
      this.camY += (lookY - this.camY) * followRate;

      const baseScale = Math.min(this.viewW / 920, this.viewH / 520);
      const targetZoom = Math.max(0.72, Math.min(1.32, baseScale * (1.14 - Math.min(0.28, speedMs / 170))));
      this.camZoom += (targetZoom - this.camZoom) * (1 - Math.exp(-4.0 * dt));

      if (this.shake > 0) {
        this.shake = Math.max(0, this.shake - dt * 32);
      }

      // Update rain if wet track
      if (track && track.def.hasRain) {
        for (const r of this.rainDrops) {
          r.x -= dt * 0.25 * r.speed;
          r.y += dt * 1.45 * r.speed;
          if (r.y > 1) { r.y = 0; r.x = Math.random(); }
          if (r.x < 0) { r.x = 1; }
        }
      }
    }

    spawnSparks(pos) {
      if (!pos) return;
      for (let i = 0; i < 12; i++) {
        const a = Math.random() * Math.PI * 2;
        const spd = 70 + Math.random() * 140;
        this.spawnParticle(pos.x, pos.y, Math.cos(a) * spd, Math.sin(a) * spd, 2.5, 0.24, '#ff9f1c', -4);
      }
    }

    /**
     * Renders the active world frame: terrain, skidmarks, mode overlays,
     * particles, player vehicle, and optional rain overlay.
     * @param {Object} car - Active CarPhysics instance.
     * @param {Object} track - Active TrackInstance.
     * @param {Object} modeObj - Active ModeController instance.
     */
    renderWorld(car, track, modeObj) {
      const ctx = this.ctx;
      const dpr = this.dpr || 1;
      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      ctx.fillStyle = track.def.bgColor;
      ctx.fillRect(0, 0, this.viewW, this.viewH);

      const shakeX = (Math.random() - 0.5) * this.shake;
      const shakeY = (Math.random() - 0.5) * this.shake;

      ctx.translate(this.viewW * 0.5 + shakeX, this.viewH * 0.5 + shakeY);
      ctx.scale(this.camZoom, this.camZoom);
      ctx.translate(-this.camX, -this.camY);

      // 1. Pre-rendered Track Terrain
      ctx.drawImage(track.terrainCanvas, 0, 0);

      // 2. Persistent Skidmarks
      ctx.drawImage(this.skidCanvas, 0, 0, track.worldWidth, track.worldHeight);

      // 3. Mode-specific World Overlays (Parking target & cones, Checkpoints)
      if (modeObj && modeObj.renderWorldOverlay) {
        modeObj.renderWorldOverlay(ctx);
      }

      // 4. Particles beneath/around car
      for (let i = 0; i < this.particles.length; i++) {
        const p = this.particles[i];
        const alpha = Math.max(0, p.life / p.maxLife);
        ctx.globalAlpha = alpha;
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, Math.max(1, p.size), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // 5. Player Car
      this.drawCar(ctx, car.x, car.y, car.angle, car.carDef, car.setup, {
        steerAngle: car.steerAngle,
        isNight: track.def.isNight,
        braking: car.brake > 0 || car.handbrake,
        reversing: car.gear === -1,
        roll: car.visualRoll,
        pitch: car.visualPitch,
        showVectors: FL.storage.state.settings.showVectors || (modeObj && modeObj.id === 'lab'),
        telemetry: car.telemetry
      });

      ctx.restore();

      // 6. Screen-space rain overlay for Wet track
      if (track.def.hasRain) {
        ctx.save();
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.strokeStyle = 'rgba(186, 230, 253, 0.25)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        for (const r of this.rainDrops) {
          const rx = r.x * this.viewW;
          const ry = r.y * this.viewH;
          ctx.moveTo(rx, ry);
          ctx.lineTo(rx - 4, ry + r.len);
        }
        ctx.stroke();
        ctx.restore();
      }
    }

    /**
     * Draws a top-down vehicle with steering wheels, suspension offset, lights,
     * and optional Friction Lab tire force vectors.
     * @param {CanvasRenderingContext2D} ctx - Target 2D rendering context.
     * @param {number} x - Center X position.
     * @param {number} y - Center Y position.
     * @param {number} angle - Heading angle in radians.
     * @param {Object} carDef - Vehicle specification from FL.CARS.
     * @param {Object} setup - Active paint/wheel customization setup.
     * @param {Object} opts - Visual state flags (steerAngle, braking, isNight, etc.).
     */
    drawCar(ctx, x, y, angle, carDef, setup, opts) {
      const o = opts || {};
      const L = carDef.length;
      const W = carDef.width;
      const steer = o.steerAngle || 0;
      const rollOff = (o.roll || 0) * 2.2;
      const pitchOff = (o.pitch || 0) * 1.8;

      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angle);

      // Night headlight beams
      if (o.isNight) {
        const beamGrad = ctx.createLinearGradient(L * 0.45, 0, L * 0.45 + 220, 0);
        beamGrad.addColorStop(0, 'rgba(255, 244, 214, 0.34)');
        beamGrad.addColorStop(1, 'rgba(255, 244, 214, 0)');
        ctx.fillStyle = beamGrad;
        ctx.beginPath();
        ctx.moveTo(L * 0.45, -W * 0.34);
        ctx.lineTo(L * 0.45 + 220, -W * 2.4);
        ctx.lineTo(L * 0.45 + 220, W * 2.4);
        ctx.lineTo(L * 0.45, W * 0.34);
        ctx.closePath();
        ctx.fill();
      }

      // Ground drop shadow
      ctx.fillStyle = 'rgba(0, 0, 0, 0.45)';
      this.roundRect(ctx, -L * 0.52 + 3, -W * 0.52 + 4, L * 1.04, W * 1.04, 8);
      ctx.fill();

      // 4 Wheels (front wheels rotate with steering!)
      const fx = L * 0.31;
      const rx = -L * 0.31;
      const wy = W * 0.48;
      this.drawWheel(ctx, fx, -wy, steer, setup.wheelStyle, setup.wheelColor);
      this.drawWheel(ctx, fx, wy, steer, setup.wheelStyle, setup.wheelColor);
      this.drawWheel(ctx, rx, -wy, 0, setup.wheelStyle, setup.wheelColor);
      this.drawWheel(ctx, rx, wy, 0, setup.wheelStyle, setup.wheelColor);

      // Body (shifted subtly by suspension pitch/roll)
      ctx.save();
      ctx.translate(-pitchOff, rollOff);

      // Main chassis silhouette
      ctx.fillStyle = setup.color || carDef.defaultColor;
      this.roundRect(ctx, -L * 0.5, -W * 0.48, L, W * 0.96, 7);
      ctx.fill();
      ctx.strokeStyle = 'rgba(255,255,255,0.22)';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      // Racing stripes if enabled on car model
      if (carDef.stripes) {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
        ctx.fillRect(-L * 0.48, -3.5, L * 0.96, 2.2);
        ctx.fillRect(-L * 0.48, 1.3, L * 0.96, 2.2);
      }

      // Hood vents / details
      ctx.fillStyle = 'rgba(0, 0, 0, 0.25)';
      ctx.fillRect(L * 0.14, -W * 0.22, L * 0.16, W * 0.44);

      // Cabin & Windshields
      ctx.fillStyle = '#0f172a';
      this.roundRect(ctx, -L * 0.26, -W * 0.36, L * 0.48, W * 0.72, 5);
      ctx.fill();

      // Roof panel
      ctx.fillStyle = setup.color || carDef.defaultColor;
      this.roundRect(ctx, -L * 0.16, -W * 0.30, L * 0.26, W * 0.60, 4);
      ctx.fill();

      // Windshield highlight
      ctx.fillStyle = 'rgba(148, 197, 255, 0.24)';
      ctx.beginPath();
      ctx.moveTo(L * 0.10, -W * 0.30);
      ctx.lineTo(L * 0.20, -W * 0.26);
      ctx.lineTo(L * 0.20, W * 0.26);
      ctx.lineTo(L * 0.10, W * 0.30);
      ctx.closePath();
      ctx.fill();

      // Spoilers by car class
      if (carDef.spoiler === 'gt' || carDef.spoiler === 'big_gt' || carDef.spoiler === 'super') {
        ctx.fillStyle = '#111827';
        const sw = carDef.spoiler === 'big_gt' ? W * 1.04 : W * 0.92;
        ctx.fillRect(-L * 0.49, -sw * 0.5, 6, sw);
      } else if (carDef.spoiler === 'rally' || carDef.spoiler === 'ducktail') {
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(-L * 0.49, -W * 0.42, 4.5, W * 0.84);
      }

      // Headlights
      ctx.fillStyle = '#fef9c3';
      ctx.fillRect(L * 0.46, -W * 0.38, 3, 5);
      ctx.fillRect(L * 0.46, W * 0.38 - 5, 3, 5);

      // Taillights / Brake lights / Reverse lights
      ctx.fillStyle = o.braking ? '#ff2a2a' : '#991b1b';
      ctx.fillRect(-L * 0.505, -W * 0.38, 3, 6);
      ctx.fillRect(-L * 0.505, W * 0.38 - 6, 3, 6);
      if (o.reversing) {
        ctx.fillStyle = '#f8fafc';
        ctx.fillRect(-L * 0.505, -W * 0.20, 3, 4);
        ctx.fillRect(-L * 0.505, W * 0.20 - 4, 3, 4);
      }

      ctx.restore(); // End chassis pitch/roll

      // Optional Friction Lab real-time tire force vectors
      if (o.showVectors && o.telemetry) {
        const ff = o.telemetry.fFrontVec;
        const fr = o.telemetry.fRearVec;
        this.drawForceArrow(ctx, fx, 0, ff[0] * 42, ff[1] * 42, '#38bdf8');
        this.drawForceArrow(ctx, rx, 0, fr[0] * 42, fr[1] * 42, '#ff5a1f');
      }

      ctx.restore();
    }

    drawWheel(ctx, x, y, angle, style, rimColor) {
      ctx.save();
      ctx.translate(x, y);
      ctx.rotate(angle);
      ctx.fillStyle = '#090a0d';
      ctx.fillRect(-6, -2.8, 12, 5.6);
      // Rim edge highlight for side/preview clarity
      ctx.fillStyle = rimColor || '#cbd5e1';
      if (style === 'turbo') {
        ctx.fillRect(-4, -2.5, 8, 1.4);
      } else {
        ctx.fillRect(-3.5, -2.4, 7, 1.1);
      }
      ctx.restore();
    }

    drawForceArrow(ctx, ox, oy, dx, dy, color) {
      const mag = Math.hypot(dx, dy);
      if (mag < 3) return;
      ctx.save();
      ctx.strokeStyle = color;
      ctx.fillStyle = color;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(ox, oy);
      ctx.lineTo(ox + dx, oy + dy);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(ox + dx, oy + dy, 3, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    roundRect(ctx, x, y, w, h, r) {
      ctx.beginPath();
      ctx.moveTo(x + r, y);
      ctx.lineTo(x + w - r, y);
      ctx.quadraticCurveTo(x + w, y, x + w, y + r);
      ctx.lineTo(x + w, y + h - r);
      ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
      ctx.lineTo(x + r, y + h);
      ctx.quadraticCurveTo(x, y + h, x, y + h - r);
      ctx.lineTo(x, y + r);
      ctx.quadraticCurveTo(x, y, x + r, y);
      ctx.closePath();
    }

    // Renders custom car + spinning wheels showcase for Menu & Garage canvases
    renderCarShowcase(canvas, carDef, setup, timeSec) {
      const ctx = canvas.getContext('2d');
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      // Subtle floor grid + neon spotlight
      const grad = ctx.createRadialGradient(w * 0.5, h * 0.54, 15, w * 0.5, h * 0.54, w * 0.45);
      grad.addColorStop(0, 'rgba(255, 90, 31, 0.20)');
      grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, w, h);

      // Draw top-down scaled car in center
      ctx.save();
      ctx.translate(w * 0.5, h * 0.42);
      ctx.scale(2.55, 2.55);
      const demoSteer = Math.sin(timeSec * 1.4) * 0.28;
      this.drawCar(ctx, 0, 0, -0.08, carDef, setup, {
        steerAngle: demoSteer,
        isNight: false,
        braking: false,
        reversing: false,
        roll: 0,
        pitch: 0
      });
      ctx.restore();

      // Also draw a detailed side-view custom wheel preview in corner of Garage!
      this.drawWheelPreview(ctx, w - 46, h - 42, 26, setup.wheelStyle, setup.wheelColor, timeSec);
    }

    drawWheelPreview(ctx, cx, cy, radius, style, rimColor, timeSec) {
      ctx.save();
      ctx.translate(cx, cy);
      // Tire rubber
      ctx.fillStyle = '#111318';
      ctx.beginPath();
      ctx.arc(0, 0, radius, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#2b313e';
      ctx.lineWidth = 2;
      ctx.stroke();

      // Inner rim barrel
      const rimR = radius * 0.68;
      ctx.fillStyle = '#090a0d';
      ctx.beginPath();
      ctx.arc(0, 0, rimR, 0, Math.PI * 2);
      ctx.fill();

      // Brake caliper
      ctx.fillStyle = '#ff5a1f';
      ctx.beginPath();
      ctx.arc(rimR * 0.45, 0, rimR * 0.3, -0.7, 0.7);
      ctx.fill();

      ctx.rotate(timeSec * 1.6);
      ctx.strokeStyle = rimColor || '#cbd5e1';
      ctx.fillStyle = rimColor || '#cbd5e1';

      if (style === 'turbo') {
        ctx.beginPath();
        ctx.arc(0, 0, rimR * 0.92, 0, Math.PI * 2);
        ctx.fillStyle = rimColor || '#cbd5e1';
        ctx.globalAlpha = 0.85;
        ctx.fill();
        ctx.globalAlpha = 1;
        ctx.strokeStyle = '#090a0d';
        ctx.lineWidth = 1.6;
        for (let i = 0; i < 10; i++) {
          const a = (i / 10) * Math.PI * 2;
          ctx.beginPath();
          ctx.moveTo(Math.cos(a) * 4, Math.sin(a) * 4);
          ctx.lineTo(Math.cos(a + 0.3) * rimR * 0.88, Math.sin(a + 0.3) * rimR * 0.88);
          ctx.stroke();
        }
      } else {
        const spokes = style === 'mesh' ? 10 : (style === 'split' ? 7 : (style === 'dish' ? 6 : 5));
        ctx.lineWidth = style === 'dish' ? 3.2 : (style === 'mesh' ? 1.6 : 2.6);
        for (let i = 0; i < spokes; i++) {
          const a = (i / spokes) * Math.PI * 2;
          ctx.beginPath();
          ctx.moveTo(0, 0);
          ctx.lineTo(Math.cos(a) * rimR * 0.92, Math.sin(a) * rimR * 0.92);
          ctx.stroke();
        }
        ctx.lineWidth = 2.4;
        ctx.beginPath();
        ctx.arc(0, 0, rimR * 0.92, 0, Math.PI * 2);
        ctx.stroke();
      }

      // Center hub
      ctx.fillStyle = '#ff5a1f';
      ctx.beginPath();
      ctx.arc(0, 0, 3.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    /**
     * Draws the live track minimap with target marker and player dot.
     * @param {HTMLCanvasElement} canvas - Minimap canvas element.
     * @param {Object} track - Active TrackInstance.
     * @param {Object} car - Active CarPhysics instance.
     * @param {Object|null} targetPos - Optional next checkpoint or parking bay target.
     */
    renderMinimap(canvas, track, car, targetPos) {
      const ctx = canvas.getContext('2d');
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      const sx = w / track.worldWidth;
      const sy = h / track.worldHeight;
      const pts = track.points;

      ctx.strokeStyle = 'rgba(255, 255, 255, 0.32)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.moveTo(pts[0][0] * sx, pts[0][1] * sy);
      for (let i = 4; i < pts.length; i += 4) {
        ctx.lineTo(pts[i][0] * sx, pts[i][1] * sy);
      }
      ctx.closePath();
      ctx.stroke();

      if (targetPos) {
        ctx.fillStyle = '#22c55e';
        ctx.beginPath();
        ctx.arc(targetPos.x * sx, targetPos.y * sy, 4, 0, Math.PI * 2);
        ctx.fill();
      }

      ctx.fillStyle = '#ff5a1f';
      ctx.beginPath();
      ctx.arc(car.x * sx, car.y * sy, 4, 0, Math.PI * 2);
      ctx.fill();
    }

    /**
     * Draws the semicircular RPM and speed arc gauge in the bottom HUD cluster.
     * @param {HTMLCanvasElement} canvas - Gauge canvas element.
     * @param {number} speedKmh - Current vehicle speed in km/h.
     * @param {number} rpm - Current engine RPM.
     * @param {number} maxSpeed - Gauge full-scale speed in km/h.
     */
    renderSpeedGauge(canvas, speedKmh, rpm, maxSpeed) {
      const ctx = canvas.getContext('2d');
      const w = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, w, h);

      const cx = w * 0.5;
      const cy = h - 8;
      const r = 74;

      // Track arc
      ctx.lineWidth = 8;
      ctx.lineCap = 'round';
      ctx.strokeStyle = 'rgba(255,255,255,0.09)';
      ctx.beginPath();
      ctx.arc(cx, cy, r, Math.PI, Math.PI * 2);
      ctx.stroke();

      // RPM inner arc
      const rpmFrac = Math.min(1, Math.max(0, rpm / 7800));
      ctx.lineWidth = 4;
      ctx.strokeStyle = rpm > 6500 ? '#ef4444' : '#38bdf8';
      ctx.beginPath();
      ctx.arc(cx, cy, r - 11, Math.PI, Math.PI + Math.PI * rpmFrac);
      ctx.stroke();

      // Speed neon arc
      const spdFrac = Math.min(1, Math.max(0, speedKmh / (maxSpeed || 280)));
      ctx.lineWidth = 8;
      ctx.strokeStyle = '#ff5a1f';
      ctx.beginPath();
      ctx.arc(cx, cy, r, Math.PI, Math.PI + Math.PI * spdFrac);
      ctx.stroke();
    }
  }

  FL.GameRenderer = GameRenderer;
})(window.FrictionLab);
