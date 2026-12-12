# Topology 1: `side-belt` — Side-Scrolling Shooters, Beat-em-Ups & Shmups

**First playable scene** — Walk between two depth lanes, move behind foreground cover, then enter a vehicle and return to the same lane.
**Covers**: Metal Slug, Contra, Streets of Rage, Cadillacs & Dinosaurs, Kunio-kun River City Ransom, Raiden / Gradius horizontal shmups.

## 1. Camera & Spatial Contract
- **16:9 Virtual Stage**: `STAGE_WIDTH = 16`, `STAGE_HEIGHT = 9`, camera tracks `worldScroll` seamlessly while hero moves within horizontal screen deadzone.
- **2.5D Belt Depth**: `laneY` constrained between `laneMinStageY` (foreground curb) and `laneMaxStageY` (upper sidewalk edge just below `horizonY`), plus vertical `jumpHeight` and `flightAltitude` for airborne vehicles.
- **Depth Sorting**: Render order strictly sorted by `laneY` (lower on screen = higher `renderOrder`), with grounded oval contact shadows pinned to `laneY` regardless of `jumpHeight`.

## 2. X-RAY Layer Breakdown
- `Layer 0` (`z=-5`, `parallax: 0.12`): Far sky / ocean / distant skyline.
- `Layer 1` (`z=-3`, `parallax: 0.40`): Midground buildings / landmarks anchored strictly to `horizonY`.
- `Layer 2` (`z=-1`, `parallax: 0.80`): Foreground streetlamps, railings, pillars, foliage.
- `Layer 3` (`z=+1`, `parallax: 1.00`): Wet road / cobblestone / metallic floor with Specular Puddle mask.
- `Layer 4` (`z=+3`): Heroes, enemies, barricades, POWs, empty parked vehicles, multi-phase bosses.
- `Top Card` (`z=+5`): Live Composite Normal Map.

## 3. Core Gameplay Loop & Game Feel
- **Hero 5-Row Sheet (`4×5`, `1024×1280`)**:
  - Row 0: Standing Idle (breathing, NEVER running in place)
  - Row 1: Run cycle
  - Row 2: Exclusive Ground Vehicle (Tank / Mech / Bike)
  - Row 3: Exclusive Sky Vehicle (Jet / Bomber / UFO)
  - Row 4: Dedicated 45° diagonal-up & 90° straight-up Aim/Fire poses (so overhead aerial enemies are cleanly targetable!)
- **Empty Parked Vehicle Boarding**: Parked vehicles use separate **100% unmanned open-hatch** sprites (`empty_tanks`, `empty_aircraft`). Pressing `[E]` triggers a visible parabolic leap-in animation (`startBoardingLeap`) into the open hatch before switching to piloted vehicle mode.
- **Multi-Chapter Variety**: Never just reskin backgrounds across chapters — vary core gameplay modes:
  - Ch1: `street_assault` (ground combat, destructible barricades, explosive red barrels, POW rescue, vehicle boarding)
  - Ch2: `aerial_dogfight` (forced auto-scroll sky combat in exclusive aircraft, drone swarms, sky turrets)
  - Ch3: `citadel_siege` (environmental hazards like textured lava geysers + armored gauntlet)
- **Durable Multi-Phase Bosses**: Set generous HP pools (`420 / 520 / 680 HP`) with 3 distinct attack phases (transitions at 66% and 33% HP with armor-shatter VFX, invulnerability beat, mid-battle ammo/heal crate drops, and destructible counter-barrels).
- **Juice**: Hit-flash white shader uniform (`uHitFlash`), 40–70ms hit-stop on heavy hits, dynamic point lights on muzzle flashes / explosions / boss lasers, and Neo-Geo HUD (`HP`, `SLUG ARMOR`, `ARMS`, `BOMB`, `POW`, `TIME 99`, `BOSS BAR`).
