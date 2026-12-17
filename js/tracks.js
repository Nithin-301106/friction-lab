/**
 * @fileoverview Track spline construction, spatial surface lookup, and
 * offscreen terrain prerendering for FRICTION LAB circuits.
 */
window.FrictionLab = window.FrictionLab || {};

(function (FL) {
  'use strict';

  /**
   * Evaluates a 2D Catmull-Rom spline segment at normalized parameter t.
   * @param {number[]} p0 - Control point before segment start [x, y].
   * @param {number[]} p1 - Segment start point [x, y].
   * @param {number[]} p2 - Segment end point [x, y].
   * @param {number[]} p3 - Control point after segment end [x, y].
   * @param {number} t - Interpolation factor in [0, 1).
   * @returns {number[]} Interpolated [x, y] coordinate.
   */
  function catmullRom(p0, p1, p2, p3, t) {
    const t2 = t * t;
    const t3 = t2 * t;
    return [
      0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
      0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3)
    ];
  }

  /** Runtime track geometry, surface resolver, and cached terrain canvas. */
  class TrackInstance {
    constructor(def) {
      this.def = def;
      this.worldWidth = 3000;
      this.worldHeight = 2250;
      this.points = [];
      this.tangents = [];
      this.normals = [];
      this.checkpoints = [];
      this.props = [];
      this.totalLength = 0;

      this.buildSpline();
      this.buildProps();
      this.terrainCanvas = this.prerenderTerrain();
    }

    /** Samples the closed track spline and computes tangents, normals, and checkpoints. */
    buildSpline() {
      const wps = this.def.waypoints;
      const n = wps.length;
      const samplesPerSeg = 18;
      const pts = [];

      for (let i = 0; i < n; i++) {
        const p0 = wps[(i - 1 + n) % n];
        const p1 = wps[i];
        const p2 = wps[(i + 1) % n];
        const p3 = wps[(i + 2) % n];
        for (let s = 0; s < samplesPerSeg; s++) {
          const t = s / samplesPerSeg;
          pts.push(catmullRom(p0, p1, p2, p3, t));
        }
      }

      this.points = pts;
      const m = pts.length;
      let len = 0;
      for (let i = 0; i < m; i++) {
        const prev = pts[(i - 1 + m) % m];
        const next = pts[(i + 1) % m];
        const dx = next[0] - prev[0];
        const dy = next[1] - prev[1];
        const d = Math.hypot(dx, dy) || 1;
        const tx = dx / d;
        const ty = dy / d;
        this.tangents.push([tx, ty]);
        this.normals.push([-ty, tx]);
        const segNext = pts[(i + 1) % m];
        len += Math.hypot(segNext[0] - pts[i][0], segNext[1] - pts[i][1]);
      }
      this.totalLength = len;

      // 8 evenly-spaced checkpoints around spline
      const cpCount = 8;
      for (let c = 0; c < cpCount; c++) {
        const idx = Math.floor((c / cpCount) * m);
        this.checkpoints.push({
          index: c,
          ptIdx: idx,
          x: pts[idx][0],
          y: pts[idx][1],
          tx: this.tangents[idx][0],
          ty: this.tangents[idx][1],
          nx: this.normals[idx][0],
          ny: this.normals[idx][1]
        });
      }
    }

    /** Populates deterministic scenery props along the track perimeter. */
    buildProps() {
      // Deterministic pseudo-random props placed outside road + barrier
      let seed = 1337;
      const rand = () => {
        seed = (seed * 16807) % 2147483647;
        return (seed - 1) / 2147483646;
      };

      const minClearance = this.def.roadWidth * 0.5 + 88;
      for (let i = 0; i < 150; i++) {
        const x = 140 + rand() * (this.worldWidth - 280);
        const y = 140 + rand() * (this.worldHeight - 280);
        const nearest = this.findNearestPoint(x, y);
        if (nearest.dist > minClearance && nearest.dist < minClearance + 260) {
          this.props.push({
            x,
            y,
            w: 44 + rand() * 72,
            h: 44 + rand() * 72,
            r: 18 + rand() * 20,
            rot: rand() * Math.PI,
            kind: this.def.propStyle,
            accent: rand() > 0.68
          });
        }
      }
    }

    /**
     * Finds the closest sampled spline point using a coarse-to-fine search.
     * @param {number} x - World X coordinate in pixels.
     * @param {number} y - World Y coordinate in pixels.
     * @returns {Object} Nearest spline point index, distance, tangent, and normal.
     */
    findNearestPoint(x, y) {
      let bestDistSq = Infinity;
      let bestIdx = 0;
      const pts = this.points;
      // Coarse step then local refine for speed
      const step = 4;
      for (let i = 0; i < pts.length; i += step) {
        const dx = x - pts[i][0];
        const dy = y - pts[i][1];
        const d2 = dx * dx + dy * dy;
        if (d2 < bestDistSq) {
          bestDistSq = d2;
          bestIdx = i;
        }
      }
      const len = pts.length;
      for (let offset = -step; offset <= step; offset++) {
        const idx = (bestIdx + offset + len) % len;
        const dx = x - pts[idx][0];
        const dy = y - pts[idx][1];
        const d2 = dx * dx + dy * dy;
        if (d2 < bestDistSq) {
          bestDistSq = d2;
          bestIdx = idx;
        }
      }
      return {
        idx: bestIdx,
        dist: Math.sqrt(bestDistSq),
        pt: pts[bestIdx],
        tangent: this.tangents[bestIdx],
        normal: this.normals[bestIdx]
      };
    }

    /**
     * Resolves the active road surface definition at a world position.
     * Priority: Friction Lab override -> hazard patch -> track surface -> off-road gravel.
     * @param {number} x - World X coordinate in pixels.
     * @param {number} y - World Y coordinate in pixels.
     * @param {string} [overrideSurface] - Optional surface ID override from Friction Lab.
     * @returns {Object} Surface entry from FL.SURFACE_TYPES.
     */
    getSurfaceAt(x, y, overrideSurface) {
      if (overrideSurface && overrideSurface !== 'auto') {
        return FL.SURFACE_TYPES[overrideSurface] || FL.SURFACE_TYPES.asphalt;
      }

      // Check local patches (oil slicks, puddles, gravel patches)
      if (this.def.patches) {
        for (let i = 0; i < this.def.patches.length; i++) {
          const p = this.def.patches[i];
          const dx = x - p.x;
          const dy = y - p.y;
          if (dx * dx + dy * dy <= p.r * p.r) {
            return FL.SURFACE_TYPES[p.surface] || FL.SURFACE_TYPES.wet;
          }
        }
      }

      const nearest = this.findNearestPoint(x, y);
      const halfRoad = this.def.roadWidth * 0.5;
      if (nearest.dist <= halfRoad + 14) {
        return FL.SURFACE_TYPES[this.def.surface] || FL.SURFACE_TYPES.asphalt;
      }
      return FL.SURFACE_TYPES.gravel;
    }

    /**
     * Returns the starting grid position and heading aligned to spline point 0.
     * @returns {{x: number, y: number, angle: number}} Spawn pose.
     */
    getSpawnPose() {
      const p0 = this.points[0];
      const t0 = this.tangents[0];
      return {
        x: p0[0],
        y: p0[1],
        angle: Math.atan2(t0[1], t0[0])
      };
    }

    getBarrierRadius() {
      return this.def.roadWidth * 0.5 + 48;
    }

    /**
     * Prerenders the entire static track (grid, barriers, kerbs, road, patches,
     * start/finish line, and props) to an offscreen canvas for fast blitting.
     * @returns {HTMLCanvasElement} Prerendered world terrain canvas.
     */
    prerenderTerrain() {
      const canvas = document.createElement('canvas');
      canvas.width = this.worldWidth;
      canvas.height = this.worldHeight;
      const ctx = canvas.getContext('2d');

      // Base background
      ctx.fillStyle = this.def.bgColor;
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      // Subtle telemetry/ground grid
      ctx.strokeStyle = 'rgba(255,255,255,0.028)';
      ctx.lineWidth = 1;
      for (let x = 0; x < canvas.width; x += 80) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, canvas.height);
        ctx.stroke();
      }
      for (let y = 0; y < canvas.height; y += 80) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(canvas.width, y);
        ctx.stroke();
      }

      const pts = this.points;
      const traceSpline = () => {
        ctx.beginPath();
        ctx.moveTo(pts[0][0], pts[0][1]);
        for (let i = 1; i < pts.length; i++) {
          ctx.lineTo(pts[i][0], pts[i][1]);
        }
        ctx.closePath();
      };

      ctx.lineJoin = 'round';
      ctx.lineCap = 'round';

      // Outer barrier wall / guardrail glow
      traceSpline();
      ctx.strokeStyle = '#ff5a1f';
      ctx.lineWidth = this.def.roadWidth + 104;
      ctx.globalAlpha = 0.22;
      ctx.stroke();
      ctx.globalAlpha = 1;

      // Barrier solid edge
      traceSpline();
      ctx.strokeStyle = '#2d3340';
      ctx.lineWidth = this.def.roadWidth + 98;
      ctx.stroke();

      // Gravel/runoff shoulder
      traceSpline();
      ctx.strokeStyle = this.def.isNight ? '#151922' : '#1b2028';
      ctx.lineWidth = this.def.roadWidth + 86;
      ctx.stroke();

      // Alternating Kerbs / Rumble Strips
      const kerbWidth = this.def.roadWidth + 24;
      traceSpline();
      ctx.strokeStyle = this.def.kerbColorB;
      ctx.lineWidth = kerbWidth;
      ctx.stroke();

      ctx.save();
      traceSpline();
      ctx.strokeStyle = this.def.kerbColorA;
      ctx.lineWidth = kerbWidth;
      ctx.setLineDash([28, 28]);
      ctx.stroke();
      ctx.restore();

      // Main Asphalt / Track Road Surface
      traceSpline();
      ctx.strokeStyle = this.def.roadColor;
      ctx.lineWidth = this.def.roadWidth;
      ctx.stroke();

      // Subtle tire rubber racing line
      traceSpline();
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.18)';
      ctx.lineWidth = this.def.roadWidth * 0.45;
      ctx.stroke();

      // Center dashed line
      ctx.save();
      traceSpline();
      ctx.strokeStyle = this.def.id === 'wet' ? 'rgba(148, 197, 255, 0.25)' : 'rgba(255, 255, 255, 0.22)';
      ctx.lineWidth = 3;
      ctx.setLineDash([24, 28]);
      ctx.stroke();
      ctx.restore();

      // Road edge crisp lines
      for (const side of [-1, 1]) {
        const offset = (this.def.roadWidth * 0.5) - 5;
        ctx.beginPath();
        for (let i = 0; i < pts.length; i++) {
          const px = pts[i][0] + this.normals[i][0] * offset * side;
          const py = pts[i][1] + this.normals[i][1] * offset * side;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
        ctx.lineWidth = 2.5;
        ctx.stroke();
      }

      // Surface hazard patches (puddles, oil slicks, gravel)
      if (this.def.patches) {
        this.def.patches.forEach(p => {
          const grad = ctx.createRadialGradient(p.x, p.y, 8, p.x, p.y, p.r);
          if (p.surface === 'ice') {
            grad.addColorStop(0, 'rgba(56, 189, 248, 0.34)');
            grad.addColorStop(0.65, 'rgba(168, 85, 247, 0.16)');
            grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
          } else if (p.surface === 'wet') {
            grad.addColorStop(0, 'rgba(56, 189, 248, 0.26)');
            grad.addColorStop(1, 'rgba(56, 189, 248, 0)');
          } else {
            grad.addColorStop(0, 'rgba(161, 128, 92, 0.35)');
            grad.addColorStop(1, 'rgba(161, 128, 92, 0)');
          }
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
          ctx.fill();
        });
      }

      // Start / Finish Checkered Line at point 0
      const p0 = pts[0];
      const t0 = this.tangents[0];
      const ang = Math.atan2(t0[1], t0[0]);
      ctx.save();
      ctx.translate(p0[0], p0[1]);
      ctx.rotate(ang);
      const halfW = this.def.roadWidth * 0.5;
      const cell = 12;
      const rows = Math.floor(this.def.roadWidth / cell);
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < 2; c++) {
          ctx.fillStyle = (r + c) % 2 === 0 ? '#f8fafc' : '#111827';
          ctx.fillRect(-cell + c * cell, -halfW + r * cell, cell, cell);
        }
      }
      ctx.restore();

      // Environmental Props (buildings, trees, shipping containers, neon towers)
      this.props.forEach(pr => {
        ctx.save();
        ctx.translate(pr.x, pr.y);
        ctx.rotate(pr.rot);
        if (pr.kind === 'mountain') {
          ctx.fillStyle = '#14241b';
          ctx.beginPath();
          ctx.arc(0, 0, pr.r, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = '#1e3528';
          ctx.beginPath();
          ctx.arc(-3, -3, pr.r * 0.65, 0, Math.PI * 2);
          ctx.fill();
        } else if (pr.kind === 'industrial') {
          ctx.fillStyle = pr.accent ? '#3b2416' : '#1e242f';
          ctx.fillRect(-pr.w * 0.5, -pr.h * 0.3, pr.w, pr.h * 0.6);
          ctx.strokeStyle = pr.accent ? '#ff5a1f' : 'rgba(255,255,255,0.12)';
          ctx.lineWidth = 2;
          ctx.strokeRect(-pr.w * 0.5, -pr.h * 0.3, pr.w, pr.h * 0.6);
        } else if (pr.kind === 'city' || pr.kind === 'drift') {
          ctx.fillStyle = '#131722';
          ctx.fillRect(-pr.w * 0.5, -pr.h * 0.5, pr.w, pr.h);
          ctx.strokeStyle = pr.accent ? 'rgba(255,90,31,0.55)' : 'rgba(56,189,248,0.22)';
          ctx.lineWidth = 2;
          ctx.strokeRect(-pr.w * 0.5, -pr.h * 0.5, pr.w, pr.h);
        } else {
          // Circuit grandstands / coastal blocks
          ctx.fillStyle = '#1a202c';
          ctx.fillRect(-pr.w * 0.5, -pr.h * 0.35, pr.w, pr.h * 0.7);
          if (pr.accent) {
            ctx.fillStyle = 'rgba(255, 90, 31, 0.35)';
            ctx.fillRect(-pr.w * 0.45, -4, pr.w * 0.9, 8);
          }
        }
        ctx.restore();
      });

      return canvas;
    }
  }

  FL.TrackInstance = TrackInstance;
})(window.FrictionLab);
