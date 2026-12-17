# FRICTION LAB

**FRICTION LAB** is a 2D top-down physics driving, drifting, and surface-traction simulation game built with HTML5 Canvas, CSS3, and vanilla JavaScript. Experiment with how tire compounds, surface friction coefficients ($\mu$), weight transfer, and drivetrain layouts affect vehicle handling in real time.

---

## Key Features

- **2D Bicycle & Kamm-Circle Physics Engine**: Models longitudinal weight transfer, axle slip angles, tire breakaway curves, drivetrain torque distribution (`FWD`, `RWD`, `AWD`), aerodynamic drag, and barrier/obstacle collisions at a fixed `60 Hz` simulation step.
- **5 Playable Game Modes**:
  - **Free Drive**: Roam open circuits, practice cornering, and earn coins from drift combos.
  - **Drift Challenge**: 65-second score attack chaining high-angle drifts and multipliers for Bronze, Silver, and Gold medals.
  - **Time Trial**: 3-lap checkpoint race against track target times with personal best lap tracking.
  - **Friction Lab**: Interactive sandbox with live G-G circle telemetry, real-time tire force vectors, and on-the-fly sliders for surface override, tire compound, grip multiplier, surface friction, suspension stiffness, and rear grip balance.
  - **Parking Challenge**: 5 precision obstacle missions featuring parked traffic, knockable cones, wet surfaces, countdown timers, and 1–3 star ratings.
- **6 Tracks & Surface Conditions**:
  - *Downtown Night Grid* (Dry Asphalt + wet patch)
  - *Apex GP Circuit* (Track Rubber)
  - *Touge Midnight Pass* (Dry Asphalt + gravel/wet patches)
  - *Foundry Dockyard* (Dry Asphalt + oil/ice & gravel patches)
  - *Neon Skidpad Arena* (Wide drift layout)
  - *Monsoon Coastal Hwy* (Wet Road + rain overlay + oil/ice patches)
- **8 Unlockable Vehicles**: Across `HATCHBACK`, `JDM`, `MUSCLE`, `DRIFT`, and `SUPERCAR` classes.
- **Garage & Tuning**: Customize body paint, rim styles and finishes, 5 engine upgrade stages, 6 tire compounds (*Street, Sport, Semi-Slick, Drift Spec, Wet / Rain, Off-Road*), handling presets, and tuning sliders.
- **HUD & Telemetry**: Live speedometer, RPM arc, gear indicator, minimap, drift combo banner, pause/restart controls, and win/loss results summary.
- **Procedural Web Audio**: Synthesized dual-oscillator engine note, surface-reactive tire screech/spray/gravel audio, impact effects, and synthwave background music.
- **Persistent Progression**: Saves coins, unlocked cars, custom setups, lap/drift records, parking stars, and audio/graphics settings to `localStorage`.

---

## Controls

### Keyboard (Desktop)

| Key | Action |
| --- | --- |
| `W` / `↑` | Accelerator (Gas) |
| `S` / `↓` | Brake / Reverse |
| `A` / `←` | Steer Left |
| `D` / `→` | Steer Right |
| `Space` | Handbrake |
| `P` / `Esc` | Pause / Resume |
| `R` | Restart Current Session |

### Touchscreen (Mobile Landscape)

- **Left Side**: On-screen Left / Right steering buttons (`◀` / `▶`)
- **Right Side**: Handbrake (`HB`), Brake/Reverse (`BRK`), and Accelerator (`GAS`) pedals
- **Top Bar**: Pause (`❚❚`) and Restart (`↻`) buttons

---

## Gameplay Instructions

1. **Choose a Car & Track**: From the main menu, inspect your active vehicle or open **CARS** and **TRACKS** to unlock vehicles and select an environment.
2. **Tune in the Garage**: Open **GARAGE & TUNE** to upgrade engine power, swap tire compounds for dry, wet, or gravel surfaces, and adjust suspension/grip balance.
3. **Select a Mode**:
   - Use **FRICTION LAB** to test how different $\mu$ values (`Dry Asphalt 1.05`, `Track Rubber 1.18`, `Wet Road 0.68`, `Gravel 0.62`, `Oil / Ice 0.30`) change stopping distance and lateral grip.
   - Complete **PARKING CHALLENGE** missions cleanly before time expires without bumping obstacles to earn up to 3 stars.
   - Beat Gold targets in **DRIFT CHALLENGE** and **TIME TRIAL** to earn bonus coins (`◈`).

---

## Technologies Used

- **HTML5 Canvas (`2D Context`)** — Track terrain prerendering, persistent half-resolution skidmarks, particles, car rendering, minimap, speedometer gauge, and G-G circle telemetry.
- **CSS3** — Responsive dark HUD layout, safe-area support, glassmorphism overlays, and portrait orientation prompt.
- **Vanilla JavaScript (ES6+)** — Modular `window.FrictionLab` IIFE architecture with zero external runtime dependencies.
- **Web Audio API** — Real-time procedural engine, tire slip, impact, and synthwave audio synthesis.
- **Web Storage API & PWA Manifest** — Local save persistence (`friction_lab_save_v1`) and installable web app metadata.

---

## Setup & Running Locally

No build step or package installation is required.

### Option 1: Open Directly

Open `index.html` directly in any modern browser (`Chrome`, `Edge`, `Firefox`, `Safari`). All scripts are loaded with `defer` in dependency order for full `file://` compatibility.

### Option 2: Serve Over HTTP (Recommended)

Run any static HTTP server from the repository root:

```bash
# Using Python
python -m http.server 8080

# Or using Node.js
npx serve .
```

Then open `http://localhost:8080` in your browser.

---

## Project Structure

```text
friction-lab/
├── index.html          # Main document, UI screens, HUD, and modals
├── manifest.json       # Web app manifest metadata
├── css/
│   └── styles.css      # Theme variables, layout, HUD, and responsive styles
└── js/
    ├── data.js         # Cars, tires, surfaces, upgrades, tracks, and parking missions
    ├── storage.js      # LocalStorage save/load manager and defaults
    ├── audio.js        # Procedural Web Audio engine, tire SFX, and BGM
    ├── tracks.js       # Catmull-Rom spline track builder and terrain prerenderer
    ├── physics.js      # 2D bicycle/Kamm-circle car physics and collision solver
    ├── renderer.js     # World camera, car/wheel/particle rendering, and gauges
    ├── modes.js        # Mode controllers (Free, Drift, Time Trial, Lab, Parking)
    ├── ui.js           # Navigation, touch/keyboard input, garage, and HUD updates
    └── main.js         # Application bootstrap and fixed-timestep game loop
```
