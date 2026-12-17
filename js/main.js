/**
 * @fileoverview Application entry point and fixed-timestep game loop for FRICTION LAB.
 * Coordinates renderer, UI controller, cached track instances, active vehicle
 * physics, mode controller, and audio updates.
 */
window.FrictionLab = window.FrictionLab || {};

(function (FL) {
  'use strict';

  /** Display labels shown in the top-left HUD mode badge. */
  const MODE_LABELS = {
    free: 'FREE DRIVE',
    drift: 'DRIFT CHALLENGE',
    time: 'TIME TRIAL',
    lab: 'FRICTION LAB',
    parking: 'PARKING MISSION'
  };

  /** Root application controller managing session lifecycle and animation frames. */
  class FrictionLabApp {
    constructor() {
      this.canvas = document.getElementById('gameCanvas');
      this.renderer = new FL.GameRenderer(this.canvas);
      this.ui = new FL.UIController(this);
      FL.ui = this.ui;

      this.trackCache = new Map();
      this.activeSession = false;
      this.paused = false;

      this.currentModeId = 'free';
      this.currentModeOpts = {};
      this.track = null;
      this.mode = null;
      this.car = null;

      this.lastTime = performance.now();
      this.accum = 0;
      this.fixedDt = 1 / 60;
      this.hudTick = 0;

      window.addEventListener('resize', () => this.renderer.resize());
      this.renderer.resize();
      this.ui.init();

      requestAnimationFrame((t) => this.loop(t));
    }

    /**
     * Returns a cached TrackInstance for the requested track ID.
     * @param {string} trackId - Track identifier from FL.TRACKS.
     * @returns {Object} Cached or newly constructed TrackInstance.
     */
    getTrack(trackId) {
      if (!this.trackCache.has(trackId)) {
        const def = FL.TRACKS.find(t => t.id === trackId) || FL.TRACKS[0];
        this.trackCache.set(trackId, new FL.TrackInstance(def));
      }
      return this.trackCache.get(trackId);
    }

    /**
     * Initializes and starts a driving session for the specified game mode.
     * @param {string} modeId - One of 'free', 'drift', 'time', 'lab', or 'parking'.
     * @param {Object} [opts] - Optional mode parameters (e.g., parkingIndex).
     */
    startMode(modeId, opts) {
      this.currentModeId = modeId;
      this.currentModeOpts = opts || {};

      let trackId = FL.storage.state.selectedTrack;
      if (modeId === 'parking') {
        const mIdx = this.currentModeOpts.parkingIndex || 0;
        const mission = FL.PARKING_MISSIONS[mIdx] || FL.PARKING_MISSIONS[0];
        trackId = mission.trackId;
      }

      this.track = this.getTrack(trackId);
      this.mode = new FL.ModeController(modeId, this.track, this.currentModeOpts);

      const carDef = FL.storage.getActiveCar();
      const setup = FL.storage.getActiveSetup();
      this.car = new FL.CarPhysics(carDef, setup, this.mode.labState);

      const spawn = this.mode.getSpawnPose();
      this.car.reset(spawn.x, spawn.y, spawn.angle);
      this.renderer.clearSkids();
      this.renderer.resetCamera(spawn.x, spawn.y);

      document.getElementById('hudModeLabel').textContent = MODE_LABELS[modeId] || 'DRIVE';
      this.ui.setupLabPanel(this.mode);
      this.ui.clearInputs();
      this.ui.showScreen('hud');

      this.activeSession = true;
      this.paused = false;
      this.accum = 0;
      FL.audio.setDrivingActive(true);
    }

    /** Restarts the current mode and resets modals, vehicle pose, and skidmarks. */
    restartSession() {
      this.paused = false;
      document.getElementById('modalPause').classList.add('hidden');
      document.getElementById('modalResults').classList.add('hidden');
      this.startMode(this.currentModeId, this.currentModeOpts);
    }

    /**
     * Pauses or resumes an active driving session and updates the pause modal.
     * @param {boolean} pauseState - Target pause state.
     */
    togglePause(pauseState) {
      if (!this.activeSession || this.mode.finished) return;
      this.paused = pauseState;
      this.ui.clearInputs();
      FL.audio.setDrivingActive(!pauseState);
      const modal = document.getElementById('modalPause');
      if (pauseState) {
        document.getElementById('pauseSubtext').textContent = `${this.track.def.name} • ${this.car.carDef.name}`;
        modal.classList.remove('hidden');
      } else {
        modal.classList.add('hidden');
      }
    }

    /** Ends the current driving session and returns to the main menu. */
    exitToMenu() {
      this.activeSession = false;
      this.paused = false;
      this.ui.clearInputs();
      FL.audio.setDrivingActive(false);
      this.ui.showScreen('menu');
    }

    /**
     * Main requestAnimationFrame loop driving fixed-timestep physics and rendering.
     * @param {number} now - High-resolution timestamp from performance.now().
     */
    loop(now) {
      const frameDt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
      this.lastTime = now;
      const timeSec = now / 1000;

      if (this.activeSession) {
        if (!this.paused && !this.mode.finished) {
          this.accum += frameDt;
          let steps = 0;
          while (this.accum >= this.fixedDt && steps < 4) {
            const { impact, impactPos } = this.car.step(
              this.fixedDt,
              this.ui.input,
              this.track,
              this.mode.getExtraObstacles(),
              this.mode.allowTrackWalls()
            );

            if (impact > 1.0) {
              this.renderer.addShake(Math.min(12, impact * 0.8));
              this.renderer.spawnSparks(impactPos);
              FL.audio.playCollision(impact);
            }

            this.renderer.updateEffects(this.fixedDt, this.car, this.track);
            this.mode.update(this.fixedDt, this.car, impact, (result) => {
              FL.audio.setDrivingActive(false);
              this.ui.clearInputs();
              this.ui.showResults(result);
            });

            this.accum -= this.fixedDt;
            steps++;
          }

          FL.audio.updateVehicle(this.car.telemetry, this.car.throttle);

          this.hudTick++;
          if (this.hudTick % 2 === 0) {
            this.ui.updateHUD(this.car, this.mode, this.renderer);
          }
        }

        this.renderer.renderWorld(this.car, this.track, this.mode);
      } else {
        // Animate menu / garage vehicle showcase canvases
        const carDef = FL.storage.getActiveCar();
        const setup = FL.storage.getActiveSetup();
        if (this.ui.currentScreen === 'menu') {
          this.renderer.renderCarShowcase(document.getElementById('menuCarCanvas'), carDef, setup, timeSec);
        } else if (this.ui.currentScreen === 'garage') {
          this.renderer.renderCarShowcase(document.getElementById('garageCarCanvas'), carDef, setup, timeSec);
        }
      }

      requestAnimationFrame((t) => this.loop(t));
    }
  }

  window.addEventListener('DOMContentLoaded', () => {
    FL.app = new FrictionLabApp();
  });
})(window.FrictionLab);
