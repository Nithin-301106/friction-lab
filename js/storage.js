window.FrictionLab = window.FrictionLab || {};

(function (FL) {
  'use strict';

  const SAVE_KEY = 'friction_lab_save_v1';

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

  class StorageManager {
    constructor() {
      this.state = this.load();
    }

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

    save() {
      try {
        localStorage.setItem(SAVE_KEY, JSON.stringify(this.state));
      } catch (e) {
        // Ignore storage quota errors cleanly
      }
    }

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
