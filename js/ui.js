/**
 * @fileoverview DOM UI controller for FRICTION LAB.
 * Manages screen routing, keyboard and multi-touch driving inputs, car/track/
 * mission grids, garage customization, audio/graphics settings, Friction Lab
 * live controls, G-G circle plot, and pause/results modals.
 */
window.FrictionLab = window.FrictionLab || {};

(function (FL) {
  'use strict';

  /** Coordinates DOM views, user input, and live HUD telemetry rendering. */
  class UIController {
    constructor(app) {
      this.app = app;
      this.currentScreen = 'menu';
      this.carFilter = 'ALL';
      this.garageTab = 'visual';
      this.toastTimer = null;

      this.input = {
        left: false,
        right: false,
        gas: false,
        brake: false,
        handbrake: false
      };

      this.activePointers = new Map(); // pointerId -> actionName
      this.bindNavigation();
      this.bindTouchControls();
      this.bindKeyboard();
    }

    init() {
      this.refreshMenu();
      this.showScreen('menu');
    }

    /**
     * Displays a brief toast notification at the bottom of the screen.
     * @param {string} msg - Message to display.
     */
    showToast(msg) {
      const el = document.getElementById('toast');
      el.textContent = msg;
      el.classList.remove('hidden');
      clearTimeout(this.toastTimer);
      this.toastTimer = setTimeout(() => el.classList.add('hidden'), 2100);
    }

    updateCoinsDisplay() {
      const val = FL.storage.getCoins().toLocaleString();
      document.querySelectorAll('.coin-value').forEach(el => { el.textContent = val; });
      const hudC = document.getElementById('hudCoinsVal');
      if (hudC) hudC.textContent = val;
    }

    /**
     * Transitions between UI screens ('menu', 'cars', 'tracks', 'parking', 'garage', 'settings', 'hud').
     * @param {string} name - Target screen identifier.
     */
    showScreen(name) {
      this.currentScreen = name;
      document.querySelectorAll('.screen').forEach(s => s.classList.remove('active'));
      const hud = document.getElementById('screen-hud');
      hud.classList.remove('active');

      if (name === 'hud') {
        hud.classList.add('active');
      } else {
        const target = document.getElementById('screen-' + name);
        if (target) target.classList.add('active');
      }

      this.updateCoinsDisplay();
      if (name === 'menu') this.refreshMenu();
      else if (name === 'cars') this.renderCarGrid();
      else if (name === 'tracks') this.renderTrackGrid();
      else if (name === 'parking') this.renderParkingGrid();
      else if (name === 'garage') this.renderGarage();
      else if (name === 'settings') this.renderSettings();
    }

    bindNavigation() {
      const unlockAudio = () => FL.audio.unlock();
      window.addEventListener('pointerdown', unlockAudio, { once: true });

      document.getElementById('dismissRotateBtn').addEventListener('click', () => {
        document.getElementById('rotateOverlay').classList.add('dismissed');
      });

      document.getElementById('btnOpenCars').addEventListener('click', () => { FL.audio.playChime(440); this.showScreen('cars'); });
      document.getElementById('btnOpenTracks').addEventListener('click', () => { FL.audio.playChime(440); this.showScreen('tracks'); });
      document.getElementById('btnOpenGarage').addEventListener('click', () => { FL.audio.playChime(480); this.showScreen('garage'); });
      document.getElementById('btnMenuSettings').addEventListener('click', () => { FL.audio.playChime(440); this.showScreen('settings'); });

      document.querySelectorAll('.back-btn').forEach(btn => {
        btn.addEventListener('click', () => {
          FL.audio.playChime(380);
          if (this.app.paused && btn.dataset.back === 'menu' && this.currentScreen === 'settings' && this.app.activeSession) {
            this.showScreen('hud');
            document.getElementById('modalPause').classList.remove('hidden');
          } else {
            this.showScreen(btn.dataset.back || 'menu');
          }
        });
      });

      // Mode buttons
      document.querySelectorAll('.mode-card').forEach(card => {
        card.addEventListener('click', () => {
          FL.audio.unlock();
          FL.audio.playChime(540);
          const mode = card.dataset.mode;
          if (mode === 'parking') {
            this.showScreen('parking');
          } else {
            this.app.startMode(mode);
          }
        });
      });

      // Car class filters
      document.querySelectorAll('#carClassFilters .chip').forEach(chip => {
        chip.addEventListener('click', () => {
          document.querySelectorAll('#carClassFilters .chip').forEach(c => c.classList.remove('active'));
          chip.classList.add('active');
          this.carFilter = chip.dataset.filter;
          this.renderCarGrid();
        });
      });

      // Garage tabs
      document.querySelectorAll('#screen-garage .tab-btn').forEach(tab => {
        tab.addEventListener('click', () => {
          document.querySelectorAll('#screen-garage .tab-btn').forEach(t => t.classList.remove('active'));
          tab.classList.add('active');
          this.garageTab = tab.dataset.tab;
          this.renderGarageTab();
        });
      });

      // HUD Pause & Restart
      document.getElementById('btnPause').addEventListener('click', () => this.app.togglePause(true));
      document.getElementById('btnRestart').addEventListener('click', () => this.app.restartSession());

      document.getElementById('btnResume').addEventListener('click', () => this.app.togglePause(false));
      document.getElementById('btnPauseRestart').addEventListener('click', () => {
        document.getElementById('modalPause').classList.add('hidden');
        this.app.restartSession();
      });
      document.getElementById('btnPauseSettings').addEventListener('click', () => {
        document.getElementById('modalPause').classList.add('hidden');
        this.showScreen('settings');
      });
      document.getElementById('btnExitMenu').addEventListener('click', () => {
        document.getElementById('modalPause').classList.add('hidden');
        this.app.exitToMenu();
      });

      document.getElementById('btnResultsRetry').addEventListener('click', () => {
        document.getElementById('modalResults').classList.add('hidden');
        this.app.restartSession();
      });
      document.getElementById('btnResultsMenu').addEventListener('click', () => {
        document.getElementById('modalResults').classList.add('hidden');
        this.app.exitToMenu();
      });
      document.getElementById('btnResultsNext').addEventListener('click', () => {
        document.getElementById('modalResults').classList.add('hidden');
        const nextIdx = this.nextParkingIndex;
        if (nextIdx !== null && nextIdx !== undefined) {
          this.app.startMode('parking', { parkingIndex: nextIdx });
        }
      });

      // Friction Lab drawer toggle
      document.getElementById('btnToggleLabControls').addEventListener('click', () => {
        const body = document.getElementById('labBody');
        const btn = document.getElementById('btnToggleLabControls');
        const hidden = body.classList.toggle('hidden');
        btn.textContent = hidden ? 'SHOW' : 'HIDE';
      });
    }

    /** Wires pointer-captured on-screen steering and pedal buttons for mobile play. */
    bindTouchControls() {
      const mapping = [
        { id: 'btnSteerLeft', action: 'left' },
        { id: 'btnSteerRight', action: 'right' },
        { id: 'btnGas', action: 'gas' },
        { id: 'btnBrake', action: 'brake' },
        { id: 'btnHandbrake', action: 'handbrake' }
      ];

      const syncInputState = () => {
        for (const m of mapping) {
          const el = document.getElementById(m.id);
          const pressed = Array.from(this.activePointers.values()).includes(m.action) || this.keyInput[m.action];
          this.input[m.action] = !!pressed;
          if (el) el.classList.toggle('active', !!pressed);
        }
      };
      this.syncInputState = syncInputState;
      this.keyInput = { left: false, right: false, gas: false, brake: false, handbrake: false };

      mapping.forEach(({ id, action }) => {
        const el = document.getElementById(id);
        if (!el) return;
        el.addEventListener('pointerdown', (e) => {
          e.preventDefault();
          FL.audio.unlock();
          try { el.setPointerCapture(e.pointerId); } catch (_) {}
          this.activePointers.set(e.pointerId, action);
          syncInputState();
        });
        const release = (e) => {
          this.activePointers.delete(e.pointerId);
          syncInputState();
        };
        el.addEventListener('pointerup', release);
        el.addEventListener('pointercancel', release);
        el.addEventListener('lostpointercapture', release);
      });
    }

    /** Binds desktop keyboard driving controls, pause (Esc/P), and quick restart (R). */
    bindKeyboard() {
      const mapKey = (code) => {
        if (code === 'ArrowLeft' || code === 'KeyA') return 'left';
        if (code === 'ArrowRight' || code === 'KeyD') return 'right';
        if (code === 'ArrowUp' || code === 'KeyW') return 'gas';
        if (code === 'ArrowDown' || code === 'KeyS') return 'brake';
        if (code === 'Space') return 'handbrake';
        return null;
      };

      window.addEventListener('keydown', (e) => {
        if (this.currentScreen !== 'hud') return;
        if (e.code === 'Escape' || e.code === 'KeyP') {
          this.app.togglePause(!this.app.paused);
          return;
        }
        if (e.code === 'KeyR') {
          this.app.restartSession();
          return;
        }
        const act = mapKey(e.code);
        if (act) {
          e.preventDefault();
          FL.audio.unlock();
          this.keyInput[act] = true;
          this.syncInputState();
        }
      });

      window.addEventListener('keyup', (e) => {
        const act = mapKey(e.code);
        if (act) {
          this.keyInput[act] = false;
          this.syncInputState();
        }
      });
    }

    /** Resets all active touch and keyboard driving inputs to false. */
    clearInputs() {
      this.activePointers.clear();
      this.keyInput = { left: false, right: false, gas: false, brake: false, handbrake: false };
      if (this.syncInputState) this.syncInputState();
    }

    refreshMenu() {
      const car = FL.storage.getActiveCar();
      const track = FL.storage.getActiveTrack();
      document.getElementById('menuCarName').textContent = car.name;
      document.getElementById('menuCarClass').textContent = `${car.category} • ${car.drivetrain}`;
      document.getElementById('menuTrackName').textContent = track.name;
      this.updateCoinsDisplay();
    }

    renderCarGrid() {
      const grid = document.getElementById('carGrid');
      grid.innerHTML = '';
      const activeId = FL.storage.state.selectedCar;
      const list = FL.CARS.filter(c => this.carFilter === 'ALL' || c.category === this.carFilter);

      list.forEach(car => {
        const unlocked = FL.storage.isCarUnlocked(car.id);
        const selected = car.id === activeId;
        const card = document.createElement('div');
        card.className = 'select-card' + (selected ? ' selected' : '');

        const pwrPct = Math.min(100, Math.round((car.power / 700) * 100));
        const spdPct = Math.min(100, Math.round((car.topSpeedKmh / 340) * 100));
        const grpPct = Math.min(100, Math.round((car.baseGrip / 1.32) * 100));

        card.innerHTML = `
          <div>
            <div class="select-card-head">
              <div>
                <h3>${car.name}</h3>
                <span class="car-class-badge">${car.category} • ${car.drivetrain}</span>
              </div>
              <span class="coin-pill">${unlocked ? (selected ? 'ACTIVE' : 'OWNED') : '◈ ' + car.price}</span>
            </div>
            <p style="margin-top:8px;">${car.desc}</p>
          </div>
          <div class="mini-stats">
            <div class="mini-stat-row"><span>POWER</span><div class="mini-bar"><div style="width:${pwrPct}%"></div></div></div>
            <div class="mini-stat-row"><span>TOP SPD</span><div class="mini-bar"><div style="width:${spdPct}%"></div></div></div>
            <div class="mini-stat-row"><span>GRIP</span><div class="mini-bar"><div style="width:${grpPct}%"></div></div></div>
          </div>
          <button class="btn ${selected ? 'btn-primary' : 'btn-secondary'} btn-sm">
            ${unlocked ? (selected ? 'SELECTED' : 'SELECT CAR') : 'UNLOCK FOR ◈ ' + car.price}
          </button>
        `;

        card.querySelector('button').addEventListener('click', (e) => {
          e.stopPropagation();
          if (unlocked) {
            FL.storage.state.selectedCar = car.id;
            FL.storage.save();
            FL.audio.playChime(520);
            this.renderCarGrid();
            this.showToast(`Selected ${car.name}`);
          } else {
            if (FL.storage.spendCoins(car.price)) {
              FL.storage.unlockCar(car.id);
              FL.storage.state.selectedCar = car.id;
              FL.storage.save();
              FL.audio.playChime(740);
              this.updateCoinsDisplay();
              this.renderCarGrid();
              this.showToast(`Unlocked ${car.name}!`);
            } else {
              this.showToast(`Need ◈ ${car.price - FL.storage.getCoins()} more coins`);
            }
          }
        });
        grid.appendChild(card);
      });
    }

    renderTrackGrid() {
      const grid = document.getElementById('trackGrid');
      grid.innerHTML = '';
      const activeId = FL.storage.state.selectedTrack;

      FL.TRACKS.forEach(tr => {
        const selected = tr.id === activeId;
        const bestLap = FL.storage.state.records.bestLapByTrack[tr.id];
        const bestDrift = FL.storage.state.records.bestDriftByTrack[tr.id] || 0;
        const surf = FL.SURFACE_TYPES[tr.surface];

        const card = document.createElement('div');
        card.className = 'select-card' + (selected ? ' selected' : '');
        card.innerHTML = `
          <div>
            <div class="select-card-head">
              <div>
                <h3>${tr.name}</h3>
                <span class="car-class-badge">${tr.env}</span>
              </div>
              <span class="coin-pill">μ ${surf.mu}</span>
            </div>
            <p style="margin-top:8px;">${tr.desc}</p>
          </div>
          <div class="mini-stats">
            <div class="mini-stat-row"><span>SURFACE</span><strong style="color:#e2e8f0">${surf.name}</strong></div>
            <div class="mini-stat-row"><span>BEST LAP</span><strong style="color:#ff5a1f">${bestLap ? FL.formatTime(bestLap) : '--:--.--'}</strong></div>
            <div class="mini-stat-row"><span>BEST DRIFT</span><strong style="color:#38bdf8">${bestDrift.toLocaleString()}</strong></div>
          </div>
          <button class="btn ${selected ? 'btn-primary' : 'btn-secondary'} btn-sm">
            ${selected ? 'SELECTED TRACK' : 'SELECT TRACK'}
          </button>
        `;

        card.addEventListener('click', () => {
          FL.storage.state.selectedTrack = tr.id;
          FL.storage.save();
          FL.audio.playChime(500);
          this.renderTrackGrid();
          this.showToast(`Track: ${tr.name}`);
        });
        grid.appendChild(card);
      });
    }

    renderParkingGrid() {
      const grid = document.getElementById('parkingGrid');
      grid.innerHTML = '';

      FL.PARKING_MISSIONS.forEach((m, idx) => {
        const stars = FL.storage.state.records.parkingStars[m.id] || 0;
        const card = document.createElement('div');
        card.className = 'select-card';
        card.innerHTML = `
          <div>
            <div class="select-card-head">
              <h3>${m.name}</h3>
              <span class="coin-pill">${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}</span>
            </div>
            <p style="margin-top:6px;">${m.desc}</p>
          </div>
          <div class="mini-stats">
            <div class="mini-stat-row"><span>TIME LIMIT</span><strong>${m.timeLimit}s</strong></div>
            <div class="mini-stat-row"><span>REWARD</span><strong style="color:#ff5a1f">◈ ${m.reward}</strong></div>
          </div>
          <button class="btn btn-primary btn-sm">START MISSION</button>
        `;
        card.querySelector('button').addEventListener('click', () => {
          FL.audio.playChime(580);
          this.app.startMode('parking', { parkingIndex: idx });
        });
        grid.appendChild(card);
      });
    }

    renderGarage() {
      const car = FL.storage.getActiveCar();
      const setup = FL.storage.getActiveSetup();
      document.getElementById('garageCarName').textContent = car.name;
      document.getElementById('garageCarDrive').textContent = `${car.category} • ${car.drivetrain}`;
      this.renderGarageStats(car, setup);
      this.renderGarageTab();
    }

    renderGarageStats(car, setup) {
      const eng = FL.ENGINE_LEVELS.find(e => e.level === setup.engineLevel) || FL.ENGINE_LEVELS[0];
      const tire = FL.TIRE_TYPES[setup.tireType] || FL.TIRE_TYPES.street;
      const pwr = Math.min(100, Math.round((car.power * eng.mult / 900) * 100));
      const spd = Math.min(100, Math.round((car.topSpeedKmh * (0.94 + eng.mult * 0.08) / 360) * 100));
      const grp = Math.min(100, Math.round((car.baseGrip * tire.grip * setup.gripTuning / 1.8) * 100));
      const drf = Math.min(100, Math.round(((car.maxSteerDeg / 48) * 55 + (1 - tire.grip * 0.3) * 45)));

      document.getElementById('garageStatBars').innerHTML = `
        <div class="mini-stat-row"><span>POWER</span><div class="mini-bar"><div style="width:${pwr}%"></div></div></div>
        <div class="mini-stat-row"><span>SPEED</span><div class="mini-bar"><div style="width:${spd}%"></div></div></div>
        <div class="mini-stat-row"><span>GRIP</span><div class="mini-bar"><div style="width:${grp}%"></div></div></div>
        <div class="mini-stat-row"><span>DRIFT</span><div class="mini-bar"><div style="width:${drf}%"></div></div></div>
      `;
    }

    renderGarageTab() {
      const body = document.getElementById('garageTabBody');
      const car = FL.storage.getActiveCar();
      const setup = FL.storage.getActiveSetup();
      body.innerHTML = '';

      if (this.garageTab === 'visual') {
        // Body Paint
        const colorHtml = document.createElement('div');
        colorHtml.innerHTML = `<div class="tune-group-title">BODY PAINT COLOR</div><div class="swatch-row"></div>`;
        const row = colorHtml.querySelector('.swatch-row');
        FL.CAR_COLORS.forEach(hex => {
          const sw = document.createElement('button');
          sw.className = 'swatch' + (setup.color === hex ? ' active' : '');
          sw.style.background = hex;
          sw.addEventListener('click', () => {
            setup.color = hex;
            FL.storage.save();
            this.renderGarageTab();
          });
          row.appendChild(sw);
        });
        body.appendChild(colorHtml);

        // Wheel Styles
        const wheelWrap = document.createElement('div');
        wheelWrap.innerHTML = `<div class="tune-group-title">WHEEL RIM STYLE</div><div class="option-grid"></div>`;
        const wGrid = wheelWrap.querySelector('.option-grid');
        FL.WHEEL_STYLES.forEach(ws => {
          const btn = document.createElement('button');
          btn.className = 'option-card' + (setup.wheelStyle === ws.id ? ' active' : '');
          btn.innerHTML = `<div><strong>${ws.name}</strong></div><div class="option-sub">${ws.price === 0 ? 'Free' : '◈ ' + ws.price}</div>`;
          btn.addEventListener('click', () => {
            if (setup.wheelStyle !== ws.id && ws.price > 0) {
              if (!FL.storage.spendCoins(ws.price)) {
                this.showToast(`Need ◈ ${ws.price} coins`);
                return;
              }
              this.updateCoinsDisplay();
            }
            setup.wheelStyle = ws.id;
            FL.storage.save();
            FL.audio.playChime(520);
            this.renderGarageTab();
          });
          wGrid.appendChild(btn);
        });
        body.appendChild(wheelWrap);

        // Rim Colors
        const rimColWrap = document.createElement('div');
        rimColWrap.innerHTML = `<div class="tune-group-title">RIM FINISH</div><div class="swatch-row"></div>`;
        const rRow = rimColWrap.querySelector('.swatch-row');
        FL.WHEEL_COLORS.forEach(hex => {
          const sw = document.createElement('button');
          sw.className = 'swatch' + (setup.wheelColor === hex ? ' active' : '');
          sw.style.background = hex;
          sw.addEventListener('click', () => {
            setup.wheelColor = hex;
            FL.storage.save();
            this.renderGarageTab();
          });
          rRow.appendChild(sw);
        });
        body.appendChild(rimColWrap);

      } else if (this.garageTab === 'parts') {
        // Engine Upgrades
        const engWrap = document.createElement('div');
        engWrap.innerHTML = `<div class="tune-group-title">ENGINE UPGRADES</div><div class="option-grid"></div>`;
        const eGrid = engWrap.querySelector('.option-grid');
        FL.ENGINE_LEVELS.forEach(lvl => {
          const active = setup.engineLevel === lvl.level;
          const owned = setup.engineLevel >= lvl.level;
          const btn = document.createElement('button');
          btn.className = 'option-card' + (active ? ' active' : '');
          btn.innerHTML = `<div><strong>Lv.${lvl.level} ${lvl.name}</strong></div><div class="option-sub">${owned ? (active ? 'Equipped' : 'Owned') : '◈ ' + lvl.price} • +${Math.round((lvl.mult - 1) * 100)}% HP</div>`;
          btn.addEventListener('click', () => {
            if (!owned) {
              if (!FL.storage.spendCoins(lvl.price)) {
                this.showToast(`Need ◈ ${lvl.price} coins`);
                return;
              }
              this.updateCoinsDisplay();
            }
            setup.engineLevel = lvl.level;
            FL.storage.save();
            FL.audio.playChime(620);
            this.renderGarage();
          });
          eGrid.appendChild(btn);
        });
        body.appendChild(engWrap);

        // Tire Types
        const tireWrap = document.createElement('div');
        tireWrap.innerHTML = `<div class="tune-group-title">TIRE COMPOUND</div><div class="option-grid"></div>`;
        const tGrid = tireWrap.querySelector('.option-grid');
        Object.values(FL.TIRE_TYPES).forEach(tr => {
          const active = setup.tireType === tr.id;
          const btn = document.createElement('button');
          btn.className = 'option-card' + (active ? ' active' : '');
          btn.innerHTML = `<div><strong>${tr.name}</strong></div><div class="option-sub">Grip ${tr.grip}x • ${tr.price === 0 ? 'Stock' : '◈ ' + tr.price}</div>`;
          btn.addEventListener('click', () => {
            if (!active && tr.price > 0) {
              if (!FL.storage.spendCoins(tr.price)) {
                this.showToast(`Need ◈ ${tr.price} coins`);
                return;
              }
              this.updateCoinsDisplay();
            }
            setup.tireType = tr.id;
            FL.storage.save();
            FL.audio.playChime(560);
            this.renderGarage();
          });
          tGrid.appendChild(btn);
        });
        body.appendChild(tireWrap);

      } else if (this.garageTab === 'tune') {
        // Handling Presets
        const preWrap = document.createElement('div');
        preWrap.innerHTML = `<div class="tune-group-title">VEHICLE HANDLING PRESET</div><div class="option-grid"></div>`;
        const pGrid = preWrap.querySelector('.option-grid');
        Object.values(FL.HANDLING_PRESETS).forEach(pr => {
          const btn = document.createElement('button');
          btn.className = 'option-card' + (setup.handlingPreset === pr.id ? ' active' : '');
          btn.innerHTML = `<div><strong>${pr.name}</strong></div><div class="option-sub">Grip ${pr.gripTuning}x • Stiff ${Math.round(pr.suspStiff * 100)}%</div>`;
          btn.addEventListener('click', () => {
            setup.handlingPreset = pr.id;
            setup.steerSens = pr.steerSens;
            setup.gripTuning = pr.gripTuning;
            setup.suspStiff = pr.suspStiff;
            setup.rearBias = pr.rearBias;
            FL.storage.save();
            FL.audio.playChime(520);
            this.renderGarage();
          });
          pGrid.appendChild(btn);
        });
        body.appendChild(preWrap);

        // Live Sliders: Suspension, Steering Sensitivity, Tire Grip, Balance
        const addSlider = (label, min, max, step, val, fmt, onChange) => {
          const row = document.createElement('div');
          row.className = 'slider-row';
          row.innerHTML = `
            <div class="slider-head"><span>${label}</span><span>${fmt(val)}</span></div>
            <input type="range" min="${min}" max="${max}" step="${step}" value="${val}" />
          `;
          const inp = row.querySelector('input');
          const lbl = row.querySelector('.slider-head span:last-child');
          inp.addEventListener('input', () => {
            const v = parseFloat(inp.value);
            lbl.textContent = fmt(v);
            onChange(v);
            FL.storage.save();
            this.renderGarageStats(car, setup);
          });
          body.appendChild(row);
        };

        addSlider('SUSPENSION STIFFNESS', 0.2, 1.0, 0.05, setup.suspStiff, v => `${Math.round(v * 100)}%`, v => { setup.suspStiff = v; });
        addSlider('STEERING SENSITIVITY', 0.6, 1.6, 0.05, setup.steerSens, v => `${v.toFixed(2)}x`, v => { setup.steerSens = v; });
        addSlider('TIRE GRIP TUNING', 0.7, 1.4, 0.05, setup.gripTuning, v => `${v.toFixed(2)}x`, v => { setup.gripTuning = v; });
        addSlider('REAR GRIP BALANCE', -0.25, 0.25, 0.02, setup.rearBias, v => (v > 0 ? `+${Math.round(v * 100)}% Grip` : `${Math.round(v * 100)}% Loose`), v => { setup.rearBias = v; });
      }
    }

    renderSettings() {
      const s = FL.storage.state.settings;
      const root = document.getElementById('settingsBody');
      root.innerHTML = '';

      const audioCard = document.createElement('div');
      audioCard.className = 'settings-card';
      audioCard.innerHTML = `<div class="tune-group-title">AUDIO MIXER</div>`;
      const addRange = (parent, label, val, onSet) => {
        const row = document.createElement('div');
        row.className = 'slider-row';
        row.innerHTML = `<div class="slider-head"><span>${label}</span><span>${Math.round(val * 100)}%</span></div><input type="range" min="0" max="1" step="0.05" value="${val}" />`;
        const inp = row.querySelector('input');
        const out = row.querySelector('.slider-head span:last-child');
        inp.addEventListener('input', () => {
          const v = parseFloat(inp.value);
          out.textContent = `${Math.round(v * 100)}%`;
          onSet(v);
          FL.storage.save();
        });
        parent.appendChild(row);
      };
      addRange(audioCard, 'ENGINE SOUND', s.engineVol, v => { s.engineVol = v; });
      addRange(audioCard, 'TIRES & SFX', s.sfxVol, v => { s.sfxVol = v; });
      addRange(audioCard, 'SYNTHWAVE MUSIC', s.musicVol, v => { s.musicVol = v; });
      root.appendChild(audioCard);

      const ctrlCard = document.createElement('div');
      ctrlCard.className = 'settings-card';
      ctrlCard.innerHTML = `<div class="tune-group-title">CONTROLS &amp; GRAPHICS</div>`;
      addRange(ctrlCard, 'GLOBAL STEERING SENS', (s.steerSensGlobal - 0.5) / 1.0, v => {
        s.steerSensGlobal = 0.5 + v;
      });

      const addToggle = (parent, label, checked, onChange) => {
        const row = document.createElement('label');
        row.className = 'toggle-row';
        row.innerHTML = `<span>${label}</span><input type="checkbox" ${checked ? 'checked' : ''} />`;
        row.querySelector('input').addEventListener('change', (e) => {
          onChange(e.target.checked);
          FL.storage.save();
        });
        parent.appendChild(row);
      };

      addToggle(ctrlCard, 'High-Density Tire Smoke & Particles', s.highParticles, v => { s.highParticles = v; });
      addToggle(ctrlCard, 'Draw Tire Force Vectors on Car', s.showVectors, v => { s.showVectors = v; });

      const resetBtn = document.createElement('button');
      resetBtn.className = 'btn btn-danger btn-sm';
      resetBtn.textContent = 'RESET SAVE PROGRESS';
      resetBtn.addEventListener('click', () => {
        if (confirm('Reset all unlocked cars, coins, and lap records?')) {
          FL.storage.reset();
          this.updateCoinsDisplay();
          this.showToast('Progress reset');
          this.renderSettings();
        }
      });
      ctrlCard.appendChild(resetBtn);
      root.appendChild(ctrlCard);
    }

    /**
     * Builds the Friction Lab live telemetry controls when entering Lab mode.
     * @param {Object} mode - Active ModeController instance.
     */
    setupLabPanel(mode) {
      const panel = document.getElementById('labPanel');
      if (mode.id !== 'lab') {
        panel.classList.add('hidden');
        return;
      }
      panel.classList.remove('hidden');
      const lab = mode.labState;
      const grid = document.getElementById('labControlsGrid');
      grid.innerHTML = '';

      // Tire Selector
      const tireRow = document.createElement('div');
      tireRow.className = 'lab-select-row';
      tireRow.innerHTML = `<span>TIRE</span><select></select>`;
      const tSel = tireRow.querySelector('select');
      Object.values(FL.TIRE_TYPES).forEach(t => {
        const opt = document.createElement('option');
        opt.value = t.id;
        opt.textContent = t.name;
        if (lab.tireType === t.id) opt.selected = true;
        tSel.appendChild(opt);
      });
      tSel.addEventListener('change', () => { lab.tireType = tSel.value; });
      grid.appendChild(tireRow);

      // Road Surface Override Selector
      const surfRow = document.createElement('div');
      surfRow.className = 'lab-select-row';
      surfRow.innerHTML = `<span>SURFACE</span><select></select>`;
      const sSel = surfRow.querySelector('select');
      const opts = [['auto', 'Track Default'], ['asphalt', 'Dry Asphalt (μ 1.05)'], ['track', 'Track Rubber (μ 1.18)'], ['wet', 'Wet Road (μ 0.68)'], ['gravel', 'Gravel (μ 0.62)'], ['ice', 'Ice / Oil (μ 0.30)']];
      opts.forEach(([val, lbl]) => {
        const opt = document.createElement('option');
        opt.value = val;
        opt.textContent = lbl;
        if (lab.surface === val) opt.selected = true;
        sSel.appendChild(opt);
      });
      sSel.addEventListener('change', () => { lab.surface = sSel.value; });
      grid.appendChild(surfRow);

      const addLabSlider = (label, min, max, step, val, fmt, onSet) => {
        const row = document.createElement('div');
        row.className = 'slider-row';
        row.innerHTML = `<div class="slider-head"><span>${label}</span><span>${fmt(val)}</span></div><input type="range" min="${min}" max="${max}" step="${step}" value="${val}" />`;
        const inp = row.querySelector('input');
        const out = row.querySelector('.slider-head span:last-child');
        inp.addEventListener('input', () => {
          const v = parseFloat(inp.value);
          out.textContent = fmt(v);
          onSet(v);
        });
        grid.appendChild(row);
      };

      addLabSlider('TIRE GRIP MULT', 0.3, 1.8, 0.05, lab.gripMult, v => `${v.toFixed(2)}x`, v => { lab.gripMult = v; });
      addLabSlider('SURFACE FRICTION', 0.25, 1.6, 0.05, lab.frictionMult, v => `${v.toFixed(2)}x`, v => { lab.frictionMult = v; });
      addLabSlider('SUSPENSION STIFF', 0.2, 1.0, 0.05, lab.suspStiff, v => `${Math.round(v * 100)}%`, v => { lab.suspStiff = v; });
      addLabSlider('REAR GRIP BIAS', -0.35, 0.35, 0.05, lab.rearBias, v => `${v >= 0 ? '+' : ''}${Math.round(v * 100)}%`, v => { lab.rearBias = v; });
    }

    /**
     * Refreshes speedometer, gear, center mode stats, drift banner, Lab readouts, and minimap.
     * @param {Object} car - Active CarPhysics instance.
     * @param {Object} mode - Active ModeController instance.
     * @param {Object} renderer - Active GameRenderer instance.
     */
    updateHUD(car, mode, renderer) {
      const t = car.telemetry;

      // Speedometer & Gear
      document.getElementById('hudSpeed').textContent = t.speedKmh;
      document.getElementById('hudGear').textContent = t.gear;
      renderer.renderSpeedGauge(
        document.getElementById('gaugeCanvas'),
        t.speedKmh,
        t.rpm,
        car.carDef.topSpeedKmh * 1.15
      );

      // Top Center Mode Panel
      const cols = mode.getHudColumns(car);
      const center = document.getElementById('hudCenterPanel');
      center.innerHTML = cols.map(c => `
        <div class="hud-stat">
          <span class="hud-stat-lbl">${c.label}</span>
          <span class="hud-stat-val ${c.accent ? 'accent' : ''}">${c.val}</span>
        </div>
      `).join('');

      this.updateCoinsDisplay();

      // Drift Banner
      const dBanner = document.getElementById('driftBanner');
      if ((mode.id === 'drift' || mode.id === 'free') && mode.liveDrift > 15) {
        dBanner.classList.remove('hidden');
        document.getElementById('driftLivePts').textContent = `+${Math.round(mode.liveDrift)}`;
        document.getElementById('driftMult').textContent = `${mode.driftMult.toFixed(1)}x`;
        document.getElementById('driftAngleLabel').textContent = `${t.driftAngleDeg}°`;
        const fillPct = t.isDrifting ? 100 : Math.max(0, (mode.driftGrace / 2.0) * 100);
        document.getElementById('driftTimerFill').style.width = `${fillPct}%`;
      } else {
        dBanner.classList.add('hidden');
      }

      // Friction Lab Live Readouts & G-G Circle
      if (mode.id === 'lab') {
        document.getElementById('labReadouts').innerHTML = `
          <div class="lab-kv"><span>SLIP F</span><span>${t.slipFrontDeg}°</span></div>
          <div class="lab-kv"><span>SLIP R</span><span>${t.slipRearDeg}°</span></div>
          <div class="lab-kv"><span>LAT G</span><span>${t.latG}g</span></div>
          <div class="lab-kv"><span>LONG G</span><span>${t.longG}g</span></div>
          <div class="lab-kv"><span>LOAD F/R</span><span>${t.frontLoadPct}/${t.rearLoadPct}</span></div>
          <div class="lab-kv"><span>GRIP</span><span>${t.tractionPct}%</span></div>
        `;
        this.renderGCircle(document.getElementById('gCircleCanvas'), t.latG, t.longG, t.surfaceMu);
      }

      // Minimap
      renderer.renderMinimap(document.getElementById('minimapCanvas'), mode.track, car, mode.getMinimapTarget());
    }

    /**
     * Plots lateral vs. longitudinal G-force inside the surface friction limit ring.
     * @param {HTMLCanvasElement} canvas - G-G circle canvas element.
     * @param {number} latG - Lateral acceleration in g.
     * @param {number} longG - Longitudinal acceleration in g.
     * @param {number} mu - Effective surface friction coefficient.
     */
    renderGCircle(canvas, latG, longG, mu) {
      const ctx = canvas.getContext('2d');
      const w = canvas.width;
      const h = canvas.height;
      const cx = w * 0.5;
      const cy = h * 0.5;
      const maxG = 1.6;
      const rad = w * 0.42;

      ctx.clearRect(0, 0, w, h);
      ctx.strokeStyle = 'rgba(255,255,255,0.12)';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(cx, cy, rad, 0, Math.PI * 2);
      ctx.moveTo(cx - rad, cy); ctx.lineTo(cx + rad, cy);
      ctx.moveTo(cx, cy - rad); ctx.lineTo(cx, cy + rad);
      ctx.stroke();

      // Current surface friction limit ring
      const muR = Math.min(rad, (mu / maxG) * rad);
      ctx.strokeStyle = 'rgba(255, 90, 31, 0.55)';
      ctx.beginPath();
      ctx.arc(cx, cy, muR, 0, Math.PI * 2);
      ctx.stroke();

      // Live G dot
      const gx = cx + Math.max(-1, Math.min(1, latG / maxG)) * rad;
      const gy = cy - Math.max(-1, Math.min(1, longG / maxG)) * rad;
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.arc(gx, gy, 4.5, 0, Math.PI * 2);
      ctx.fill();
    }

    /**
     * Populates and displays the end-of-session results modal.
     * @param {Object} data - Results payload containing badge, title, coins, and stats.
     */
    showResults(data) {
      document.getElementById('resultsBadge').textContent = data.badge;
      document.getElementById('resultsTitle').textContent = data.title;
      document.getElementById('resultsReward').textContent = `+${data.coins} ◈ COINS`;
      document.getElementById('resultsStats').innerHTML = data.stats.map(s => `
        <div class="result-item">
          <div>${s.label}</div>
          <div>${s.value}</div>
        </div>
      `).join('');

      const nextBtn = document.getElementById('btnResultsNext');
      if (data.nextParkingIndex !== null && data.nextParkingIndex !== undefined) {
        this.nextParkingIndex = data.nextParkingIndex;
        nextBtn.style.display = 'block';
      } else {
        this.nextParkingIndex = null;
        nextBtn.style.display = 'none';
      }

      document.getElementById('modalResults').classList.remove('hidden');
    }
  }

  FL.UIController = UIController;
})(window.FrictionLab);
