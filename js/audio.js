/**
 * @fileoverview Procedural Web Audio API synthesizer for FRICTION LAB.
 * Generates real-time engine harmonics, surface-adaptive tire slip noise,
 * impact thuds/scrapes, UI feedback chimes, and a dark synthwave BGM loop.
 */
window.FrictionLab = window.FrictionLab || {};

(function (FL) {
  'use strict';

  /** Manages Web Audio context initialization and real-time sound synthesis. */
  class AudioEngine {
    constructor() {
      this.ctx = null;
      this.initialized = false;
      this.muted = false;
      this.drivingActive = false;

      this.engineGain = null;
      this.engineOsc1 = null;
      this.engineOsc2 = null;
      this.engineFilter = null;

      this.tireGain = null;
      this.tireFilter = null;
      this.noiseBuffer = null;

      this.musicGain = null;
      this.bgmTimer = null;
      this.bgmStep = 0;
    }

    /**
     * Initializes or resumes the AudioContext on first user gesture and wires
     * engine, tire-noise, and music signal chains.
     */
    unlock() {
      if (this.initialized) {
        if (this.ctx && this.ctx.state === 'suspended') {
          this.ctx.resume().catch(() => {});
        }
        return;
      }
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;

      try {
        this.ctx = new AC();
        this.initialized = true;

        // Shared noise buffer for tires & impacts
        const sampleRate = this.ctx.sampleRate;
        const bufLen = sampleRate * 2;
        this.noiseBuffer = this.ctx.createBuffer(1, bufLen, sampleRate);
        const data = this.noiseBuffer.getChannelData(0);
        for (let i = 0; i < bufLen; i++) {
          data[i] = Math.random() * 2 - 1;
        }

        // Engine synthesizer chain
        this.engineOsc1 = this.ctx.createOscillator();
        this.engineOsc2 = this.ctx.createOscillator();
        this.engineOsc1.type = 'sawtooth';
        this.engineOsc2.type = 'triangle';
        this.engineFilter = this.ctx.createBiquadFilter();
        this.engineFilter.type = 'lowpass';
        this.engineFilter.frequency.value = 320;
        this.engineGain = this.ctx.createGain();
        this.engineGain.gain.value = 0;

        this.engineOsc1.connect(this.engineFilter);
        this.engineOsc2.connect(this.engineFilter);
        this.engineFilter.connect(this.engineGain);
        this.engineGain.connect(this.ctx.destination);
        this.engineOsc1.start();
        this.engineOsc2.start();

        // Tire screech / surface noise chain
        const tireSrc = this.ctx.createBufferSource();
        tireSrc.buffer = this.noiseBuffer;
        tireSrc.loop = true;
        this.tireFilter = this.ctx.createBiquadFilter();
        this.tireFilter.type = 'bandpass';
        this.tireFilter.frequency.value = 1150;
        this.tireFilter.Q.value = 4.5;
        this.tireGain = this.ctx.createGain();
        this.tireGain.gain.value = 0;

        tireSrc.connect(this.tireFilter);
        this.tireFilter.connect(this.tireGain);
        this.tireGain.connect(this.ctx.destination);
        tireSrc.start();

        // Music bus & sequencer
        this.musicGain = this.ctx.createGain();
        this.musicGain.gain.value = 0.08;
        this.musicGain.connect(this.ctx.destination);
        this.startBGM();
      } catch (e) {
        this.initialized = false;
      }
    }

    /** Starts the repeating 8-step synthwave bass and lead sequencer. */
    startBGM() {
      if (this.bgmTimer) return;
      // Dark synthwave minor bassline (A1, A1, C2, D2, F1, F1, G1, E1)
      const bassNotes = [55.0, 55.0, 65.41, 73.42, 43.65, 43.65, 49.0, 41.2];
      const leadNotes = [220, 0, 261.63, 293.66, 329.63, 0, 293.66, 261.63];
      this.bgmTimer = setInterval(() => {
        if (!this.initialized || !this.ctx || this.ctx.state !== 'running') return;
        const vol = FL.storage ? FL.storage.state.settings.musicVol : 0.4;
        if (vol <= 0.01) return;

        const now = this.ctx.currentTime;
        const step = this.bgmStep % 8;
        this.bgmStep++;

        // Bass pulse
        const bOsc = this.ctx.createOscillator();
        const bGain = this.ctx.createGain();
        const bFilter = this.ctx.createBiquadFilter();
        bOsc.type = 'sawtooth';
        bOsc.frequency.setValueAtTime(bassNotes[step], now);
        bFilter.type = 'lowpass';
        bFilter.frequency.setValueAtTime(280, now);
        bGain.gain.setValueAtTime(0.001, now);
        bGain.gain.linearRampToValueAtTime(0.09 * vol, now + 0.02);
        bGain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);
        bOsc.connect(bFilter);
        bFilter.connect(bGain);
        bGain.connect(this.musicGain);
        bOsc.start(now);
        bOsc.stop(now + 0.26);

        // Subtle synth arp
        const ln = leadNotes[step];
        if (ln > 0 && (this.bgmStep % 2 === 0)) {
          const lOsc = this.ctx.createOscillator();
          const lGain = this.ctx.createGain();
          lOsc.type = 'triangle';
          lOsc.frequency.setValueAtTime(ln, now);
          lGain.gain.setValueAtTime(0.001, now);
          lGain.gain.linearRampToValueAtTime(0.035 * vol, now + 0.03);
          lGain.gain.exponentialRampToValueAtTime(0.001, now + 0.28);
          lOsc.connect(lGain);
          lGain.connect(this.musicGain);
          lOsc.start(now);
          lOsc.stop(now + 0.3);
        }
      }, 260);
    }

    /**
     * Enables or fades out continuous vehicle engine and tire audio.
     * @param {boolean} active - True while an unpaused driving session runs.
     */
    setDrivingActive(active) {
      this.drivingActive = active;
      if (!this.initialized || !this.ctx) return;
      const now = this.ctx.currentTime;
      if (!active) {
        this.engineGain.gain.setTargetAtTime(0, now, 0.08);
        this.tireGain.gain.setTargetAtTime(0, now, 0.05);
      }
    }

    /**
     * Modulates engine pitch/filter and tire surface noise from live telemetry.
     * @param {Object} telemetry - Current CarPhysics telemetry snapshot.
     * @param {number} throttle - Normalized throttle input (0 or 1).
     */
    updateVehicle(telemetry, throttle) {
      if (!this.initialized || !this.ctx || !this.drivingActive) return;
      const s = FL.storage.state.settings;
      const now = this.ctx.currentTime;

      // Engine RPM sound
      const engVol = s.engineVol * (0.06 + throttle * 0.065);
      const baseFreq = 42 + (telemetry.rpm / 7800) * 148;
      this.engineOsc1.frequency.setTargetAtTime(baseFreq, now, 0.04);
      this.engineOsc2.frequency.setTargetAtTime(baseFreq * 0.502, now, 0.04);
      this.engineFilter.frequency.setTargetAtTime(240 + (telemetry.rpm / 7800) * 950 + throttle * 300, now, 0.05);
      this.engineGain.gain.setTargetAtTime(engVol, now, 0.05);

      // Tire screech / wet splash / gravel crunch
      const slip = Math.max(telemetry.rearSlipIntensity, telemetry.frontSlipIntensity * 0.7);
      const speedFactor = Math.min(1, telemetry.speedKmh / 28);
      const tireLevel = slip * speedFactor * s.sfxVol;

      if (telemetry.surfaceId === 'wet') {
        this.tireFilter.frequency.setTargetAtTime(750, now, 0.05);
        this.tireFilter.Q.setTargetAtTime(1.2, now, 0.05);
        this.tireGain.gain.setTargetAtTime(tireLevel * 0.14, now, 0.04);
      } else if (telemetry.surfaceId === 'gravel') {
        this.tireFilter.frequency.setTargetAtTime(480, now, 0.05);
        this.tireFilter.Q.setTargetAtTime(1.0, now, 0.05);
        this.tireGain.gain.setTargetAtTime(Math.max(tireLevel, speedFactor * 0.25 * s.sfxVol) * 0.12, now, 0.05);
      } else if (telemetry.surfaceId === 'ice') {
        this.tireGain.gain.setTargetAtTime(0, now, 0.05);
      } else {
        this.tireFilter.frequency.setTargetAtTime(1180 + slip * 480, now, 0.04);
        this.tireFilter.Q.setTargetAtTime(6.0, now, 0.04);
        this.tireGain.gain.setTargetAtTime(tireLevel * 0.16, now, 0.04);
      }
    }

    /**
     * Triggers a procedural impact sound scaled by collision impulse.
     * @param {number} impulse - Collision normal impulse magnitude.
     */
    playCollision(impulse) {
      if (!this.initialized || !this.ctx || !this.noiseBuffer) return;
      const vol = Math.min(1, impulse / 14) * FL.storage.state.settings.sfxVol;
      if (vol < 0.04) return;
      const now = this.ctx.currentTime;

      // Low thud
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(115, now);
      osc.frequency.exponentialRampToValueAtTime(34, now + 0.18);
      gain.gain.setValueAtTime(0.35 * vol, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.22);

      // Metallic scrape burst
      const src = this.ctx.createBufferSource();
      src.buffer = this.noiseBuffer;
      const filter = this.ctx.createBiquadFilter();
      filter.type = 'bandpass';
      filter.frequency.setValueAtTime(850, now);
      const nGain = this.ctx.createGain();
      nGain.gain.setValueAtTime(0.24 * vol, now);
      nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
      src.connect(filter);
      filter.connect(nGain);
      nGain.connect(this.ctx.destination);
      src.start(now);
      src.stop(now + 0.18);
    }

    /**
     * Plays a short tonal UI/checkpoint chime.
     * @param {number} [pitch=520] - Starting oscillator frequency in Hz.
     */
    playChime(pitch) {
      if (!this.initialized || !this.ctx) return;
      const vol = FL.storage.state.settings.sfxVol * 0.14;
      if (vol <= 0.005) return;
      const now = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(pitch || 520, now);
      osc.frequency.exponentialRampToValueAtTime((pitch || 520) * 1.4, now + 0.12);
      gain.gain.setValueAtTime(vol, now);
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.18);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now);
      osc.stop(now + 0.2);
    }
  }

  FL.audio = new AudioEngine();
})(window.FrictionLab);
