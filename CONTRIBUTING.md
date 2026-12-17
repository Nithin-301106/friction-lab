# Contributing to FRICTION LAB

Thank you for contributing to **FRICTION LAB**! This repository is intentionally lightweight and dependency-free so it runs reliably from both `file://` and static `http://` servers.

## Codebase Conventions

1. **Module Pattern**: Each script in `js/` wraps its code in an IIFE receiving `window.FrictionLab`:
   ```js
   window.FrictionLab = window.FrictionLab || {};
   (function (FL) {
     'use strict';
     // Module implementation
   })(window.FrictionLab);
   ```
2. **Script Load Order**: Scripts are loaded in `index.html` using `defer` in strict dependency order:
   `data.js` → `storage.js` → `audio.js` → `tracks.js` → `physics.js` → `renderer.js` → `modes.js` → `ui.js` → `main.js`.
   Do not introduce ES module `import`/`export` syntax unless the `file://` loading constraint is intentionally changed.
3. **Formatting**: Follow `.editorconfig` and `.prettierrc.json` (2 spaces, UTF-8, single quotes in JS).
4. **Preserve Physics & Gameplay Balance**: Avoid altering physics constants, track waypoints, vehicle stats, or mode scoring targets unintentionally.

## Manual Verification Checklist

Before submitting a pull request, verify in a desktop or mobile browser that:

- [ ] No JavaScript console errors occur on page load or screen transitions.
- [ ] All five game modes (`Free Drive`, `Drift Challenge`, `Time Trial`, `Friction Lab`, `Parking Challenge`) launch, update HUD telemetry, pause, restart, and complete cleanly.
- [ ] Track surfaces (`Dry Asphalt`, `Track Rubber`, `Wet Road`, `Gravel / Dirt`, `Oil / Ice`) respond accurately in Friction Lab mode.
- [ ] Garage customization and settings persist across page reloads via `localStorage`.
