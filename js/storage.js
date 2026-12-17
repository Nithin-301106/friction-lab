/**
 * @fileoverview Persistent save-state management backed by browser localStorage.
 * Handles defensive schema merging, coin transactions, car unlocks, vehicle
 * tuning setups, lap/drift records, and user audio/graphics preferences.
 */
window.FrictionLab = window.FrictionLab || {};

(function (FL) {
  'use strict';

  /** @const {string} LocalStorage key for serialized player progress. */
  const SAVE_KEY = 'friction_lab_save_v1';

  /**
   * Builds the default visual and mechanical setup for a vehicle.
   * @param {string} carId - Vehicle identifier from FL.CARS.
   * @returns {Object} Default car setup configuration.
   */
  function defaultCarSetup(carId) {
    const car = FL.CARS.find(c => c.id === carId) || FL.CARS[0];
    return {
      color: car.defaultColor,
      wheelStyle: 'five',
      wheelColor: '#cbd5e1',
      engineLevel: 1,
      tireType: 'street',
      handlingPreset: 'balanced',
      steerSens: 1.0,
      gripTuning: 1.0,
      suspStiff: 0.55,
      rearBias: 0.0
    };
  }

  /**
   * Creates a fresh save-state object with starter coins and default settings.
   * @returns {Object} Complete initial save-state structure.
   */
  function createDefaultSave() {
    const setups = {};
    FL.CARS.forEach(c => { setups[c.id] = defaultCarSetup(c.id); });
    return {
      coins: 900, // Enough to try paint/tires/upgrades early while earning more!
      selectedCar: 'civic_r',
      selectedTrack: 'city',
      unlockedCars: ['civic_r'],
      carSetups: setups,
      records: {
        bestLapByTrack: {},
        bestDriftByTrack: {},
        parkingStars: {}
      },
      settings: {
        engineVol: 0.65,
        sfxVol: 0.75,
        musicVol: 0.40,
        steerSensGlobal: 1.0,
        showVectors: false,
        highParticles: true
      }
    };
  }

  /** Manages loading, merging, mutating, and persisting game state. */
  class StorageManager {
    constructor() {
      this.state = this.load();
    }

    /**
     * Loads and merges persisted save data with current defaults.
     * @returns {Object} Normalized save state.
     */
    load() {
      try {
        const raw = localStorage.getItem(SAVE_KEY);
        if (!raw) return createDefaultSave();
        const parsed = JSON.parse(raw);
        const def = createDefaultSave();
        const merged = Object.assign({}, def, parsed);
        merged.records = Object.assign({}, def.records, parsed.records || {});
        merged.settings = Object.assign({}, def.settings, parsed.settings || {});
        merged.carSetups = Object.assign({}, def.carSetups, parsed.carSetups || {});
        FL.CARS.forEach(c => {
          merged.carSetups[c.id] = Object.assign({}, defaultCarSetup(c.id), merged.carSetups[c.id] || {});
        });
        return merged;
      } catch (e) {
        return createDefaultSave();
      }
    }

    /** Persists the current state snapshot to localStorage. */
    save() {
      try {
        localStorage.setItem(SAVE_KEY, JSON.stringify(this.state));
      } catch (e) {
        // Ignore storage quota errors cleanly
      }
    }

    /** Resets all progression, records, and settings back to factory defaults. */
    reset() {
      this.state = createDefaultSave();
      this.save();
    }

    getCoins() {
      return Math.floor(this.state.coins || 0);
    }

    addCoins(amount) {
      if (!amount || amount <= 0) return;
      this.state.coins = Math.floor((this.state.coins || 0) + amount);
      this.save();
    }

    /**
     * Attempts to deduct coins if the player balance is sufficient.
     * @param {number} amount - Cost in coins.
     * @returns {boolean} True if purchase succeeded, false otherwise.
     */
    spendCoins(amount) {
      if (this.state.coins < amount) return false;
      this.state.coins -= amount;
      this.save();
      return true;
    }

    isCarUnlocked(carId) {
      return this.state.unlockedCars.includes(carId);
    }

    unlockCar(carId) {
      if (!this.state.unlockedCars.includes(carId)) {
        this.state.unlockedCars.push(carId);
        this.save();
      }
    }

    getActiveCar() {
      return FL.CARS.find(c => c.id === this.state.selectedCar) || FL.CARS[0];
    }

    getActiveSetup(carId) {
      const id = carId || this.state.selectedCar;
      return this.state.carSetups[id] || defaultCarSetup(id);
    }

    getActiveTrack() {
      return FL.TRACKS.find(t => t.id === this.state.selectedTrack) || FL.TRACKS[0];
    }
  }

  FL.storage = new StorageManager();
})(window.FrictionLab);
