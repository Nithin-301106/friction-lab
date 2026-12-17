# FRICTION LAB — Controls & Telemetry Guide

## Driving Controls

### Desktop Keyboard

| Input | Primary Key | Alternate Key | Behavior |
| --- | --- | --- | --- |
| Accelerate | `W` | `ArrowUp` | Applies engine throttle (or brakes when rolling backward in Reverse) |
| Brake / Reverse | `S` | `ArrowDown` | Brakes forward motion; engages Reverse (`R`) below `1.2 m/s` |
| Steer Left | `A` | `ArrowLeft` | Turns front wheels left with speed-sensitive steering angle limit |
| Steer Right | `D` | `ArrowRight` | Turns front wheels right with speed-sensitive steering angle limit |
| Handbrake | `Space` | — | Reduces rear lateral grip capacity to `30%` and applies rear braking |
| Pause / Resume | `P` | `Escape` | Opens or closes the pause overlay during an active session |
| Quick Restart | `R` | — | Resets the active mode, vehicle position, and skidmark canvas |

### Mobile & Touch Controls

All touch buttons use Pointer Events (`pointerdown`, `pointerup`, `pointercancel`, `lostpointercapture`) with multi-touch capture:

- **Steering (`◀` / `▶`)**: Bottom-left steering pad.
- **Pedals (`HB`, `BRK`, `GAS`)**: Bottom-right handbrake, brake/reverse, and throttle pedals.
- **Top HUD**: Pause (`❚❚`) and Restart (`↻`) buttons.

---

## Surface Friction Reference

| Surface ID | Display Name | Base $\mu$ | Rolling Drag | Particle Type |
| --- | --- | --- | --- | --- |
| `asphalt` | Dry Asphalt | `1.05` | `1.00` | Tire smoke |
| `track` | Track Rubber | `1.18` | `1.00` | Tire smoke |
| `wet` | Wet Road | `0.68` | `1.06` | Water spray |
| `gravel` | Gravel / Dirt | `0.62` | `1.22` | Gravel dust |
| `ice` | Oil / Ice | `0.30` | `0.96` | Cold mist |

---

## Friction Lab Telemetry Drawer

When playing **FRICTION LAB** mode, the live drawer displays:

- **G-G Circle**: Plots live lateral (`LAT G`) and longitudinal (`LONG G`) acceleration against the active surface friction limit ring ($\mu$).
- **Tire Force Vectors**: Blue arrow (`#38bdf8`) shows front axle resultant force; orange arrow (`#ff5a1f`) shows rear axle resultant force.
- **Live Readouts**: Front/rear slip angles (`SLIP F`, `SLIP R`), G-forces, dynamic axle load distribution (`LOAD F/R`), and available traction percentage (`GRIP`).
- **Live Overrides**: Switch tire compounds, force road surfaces, and adjust Tire Grip Multiplier (`0.30x–1.80x`), Surface Friction (`0.25x–1.60x`), Suspension Stiffness (`20%–100%`), and Rear Grip Bias (`-35%` to `+35%`).
