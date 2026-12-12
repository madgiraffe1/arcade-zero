# Topology 3: `arena-2d` — Classic 1v1 & Tag-Team Fighting Games

**Covers**: Street Fighter II/III, King of Fighters, Samurai Shodown, Fatal Fury, Darkstalkers.

## 1. Camera & Spatial Contract
- **Bounded Stage Arena**: Arena width `1.6×–1.8×` viewport width (`X ∈ [-12, +12]`), fixed single ground baseline `groundY`.
- **Dual-Fighter Elastic Camera**: Centers on midpoint `(p1.x + p2.x) / 2` clamped to stage edges; smoothly zooms slightly IN when fighters stand close and zooms OUT when separated (Samurai Shodown / KOF feel!).
- **Auto-Facing**: Grounded fighters always face each other automatically (`uFlipX` updates + fragment shader flips `N.x = -N.x` so normal-map lighting remains physically accurate!).

## 2. X-RAY Layer Breakdown
- `Layer 0` (`z=-5`, `parallax: 0.20`): Distant temple / sunset city / arena sky.
- `Layer 1` (`z=-3`, `parallax: 0.55`): Midground dojo / street storefront / animated cheering spectators.
- `Layer 2` (`z=-1`, `parallax: 0.90`): Foreground pillars, lanterns, torches (casting flickering warm dynamic point lights onto the fighters' normal maps!).
- `Layer 3` (`z=+1`, `parallax: 1.00`): Reflective tatami / wet stone / wooden ring floor (specular highlights under fireballs & footsteps).
- `Layer 4` (`z=+3`): Fighter 1, Fighter 2, energy projectiles (Hadouken), hit-sparks, super-flash beams.
- `Top Card` (`z=+5`): Live Composite Normal Map.

## 3. Core Combat Architecture & Game Feel
- **Deterministic Frame-Data State Machine**: Every attack defines `{ startupFrames, activeFrames, recoveryFrames, damage, chipDamage, hitstun, blockstun, pushback, knockback, hitstopMs, hitbox, hurtbox }`.
- **Input Ring Buffer (180ms window)**: Record directional + button history so classic special motions (`↓ ↘ → + Punch`, `→ ↓ ↘ + Punch`, or accessible 1-button Special `[U]` + Super `[I]` alongside classic motions!) feel buttery and responsive.
- **Hit-Stop & Screen Shake**: Pause attacker & defender animation clocks for `65ms` (light), `105ms` (heavy), or `180ms` (Super KO finish) on impact while vibrating the defender's sprite horizontally — this single detail makes 2D fighting feel 10× heavier!
- **Guard, Throw & Super Gauge**:
  - Hold Back (`←` when facing right) = High Block; Hold Down-Back = Low Block (metallic block spark + spark point light).
  - Building Super Meter (`0–100%`) unlocks a darkened screen Super-Flash freeze + massive normal-lit energy beam or multi-hit rush!
- **Match Flow**: Best-of-3 rounds (`ROUND 1 · FIGHT!` -> `K.O.!` slow-mo -> Victory Pose -> Post-Match Quote/Tally).

## 4. Sprite Sheet Requirements
- **Fighter Sheet (`4×5` or `4×6`)** with strict `bottom-center` foot anchor and generous padding so extended kicks/punches never clip:
  - Row 0: Breathing Fighting Stance (4f)
  - Row 1: Walk Forward/Back, Crouch, Jump (4f)
  - Row 2: Light Punch, Heavy Punch, Low Kick, Heavy/Sweep Kick (4f)
  - Row 3: Standing Block, Hitstun Recoil, Launched/Knockdown, Victory Pose (4f)
  - Row 4: Special Move / Fireball Release / Rising Uppercut / Super Pose (4f)
- **Normal Maps + Rim Lighting**: High-contrast normal maps make muscles, gi folds, and metal weapons gleam dramatically when a fireball glides across the arena!
