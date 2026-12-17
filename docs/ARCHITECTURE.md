# FRICTION LAB — Architecture Overview

## Namespace & Script Loading Order

All application modules attach to the global `window.FrictionLab` (`FL`) namespace and are loaded with `defer` in `index.html`:

1. `js/data.js` — Static catalogs: `PX_PER_METER`, `CARS`, `TIRE_TYPES`, `SURFACE_TYPES`, `WHEEL_STYLES`, `CAR_COLORS`, `WHEEL_COLORS`, `ENGINE_LEVELS`, `HANDLING_PRESETS`, `TRACKS`, and `PARKING_MISSIONS`.
2. `js/storage.js` — `StorageManager` (`FL.storage`) managing `localStorage` under key `friction_lab_save_v1`.
3. `js/audio.js` — `AudioEngine` (`FL.audio`) providing Web Audio API procedural synthesis.
4. `js/tracks.js` — `TrackInstance` (`FL.TrackInstance`) spline generator, spatial lookup, and terrain prerenderer.
5. `js/physics.js` — `CarPhysics` (`FL.CarPhysics`) 2D vehicle dynamics and collision solver.
6. `js/renderer.js` — `GameRenderer` (`FL.GameRenderer`) Canvas 2D world, vehicle, skidmark, particle, and HUD gauge renderer.
7. `js/modes.js` — `ModeController` (`FL.ModeController`) orchestrating rules, timers, scoring, and completion states for all five modes.
8. `js/ui.js` — `UIController` (`FL.UIController`) managing DOM screens, garage tabs, pointer/keyboard inputs, and telemetry updates.
9. `js/main.js` — `FrictionLabApp` (`FL.app`) running the `requestAnimationFrame` fixed-timestep (`1 / 60` s) simulation loop.

## Simulation Loop (`FrictionLabApp`)

- Frame delta time `frameDt` is clamped to `[0.001, 0.05]` seconds.
- Physics advances in fixed steps (`fixedDt = 1 / 60` s), capped at up to 4 substeps per animation frame to prevent spiral-of-death lag.
- Each physics step executes `car.step(...)`, updates effects (`renderer.updateEffects`), updates mode progression (`mode.update`), and refreshes vehicle audio (`FL.audio.updateVehicle`).
- HUD DOM updates run every 2nd physics step (`hudTick % 2 === 0`).

## Physics Model (`CarPhysics`)

- **Scale**: `FL.PX_PER_METER = 14`.
- **Bicycle Axle Model**: Front and rear axle lateral forces are computed from axle slip angles ($\alpha_{\text{front}}$, $\alpha_{\text{rear}}$) passed through each tire compound's `tireCurve` (`slipPeak` and `driftFalloff`).
- **Longitudinal Weight Transfer**: Dynamic axle normal loads (`nFront`, `nRear`) shift based on longitudinal acceleration `longAccel` and suspension stiffness `suspStiff`.
- **Kamm Friction Circle**: Combined longitudinal drive/brake force and lateral cornering force on each axle are clamped to `maxFrontForce` and `maxRearForce`.
- **Surface Friction**: `TrackInstance.getSurfaceAt(x, y, overrideSurface)` checks Friction Lab surface overrides, circular track hazard patches, road corridor width, and off-road gravel fallback.

## Track Generation (`TrackInstance`)

- Closed Catmull-Rom splines are sampled at 18 points per waypoint segment across a `3000 × 2250` world canvas.
- Terrain, kerbs, racing lines, hazard patches, checkered start/finish line, and deterministic scenery props are prerendered once onto an offscreen `terrainCanvas` per track and cached in `FrictionLabApp.trackCache`.

## Persistence Schema (`StorageManager`)

- Saved JSON includes `coins` (default `900`), `selectedCar` (`civic_r`), `selectedTrack` (`city`), `unlockedCars`, per-car `carSetups`, `records` (`bestLapByTrack`, `bestDriftByTrack`, `parkingStars`), and `settings`.
- Missing keys from older saves are merged defensively against `createDefaultSave()`.
