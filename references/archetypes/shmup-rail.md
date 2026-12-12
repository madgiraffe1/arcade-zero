# Archetype: `shmup-rail` — Arcade / MD / GBA Shmups & Super-Scaler Rail Shooters

**Covers Two High-Adrenaline Shooter Pillars**:
- **Sub-Type A · Vertical / Horizontal Shoot-'Em-Up (Shmup)**: *Raiden*, *DoDonPachi*, *Thunder Force IV* (MD), *Gradius*, *Ikaruga*, *M.U.S.H.A.* (MD), *R-Type*.
- **Sub-Type B · Sega Super-Scaler Pseudo-3D Rail Shooter**: *Space Harrier*, *After Burner II*, *Galaxy Force II*, *Panzer Dragoon / Star Fox* rail style.

---

## 1. Visual Depth & Real-Time Normal-Lit Drama

Shmups & rail shooters shine brightest with our **WebGL Tangent-Space Normal Map Lighting**:
- **Sub-Type A (Vertical/Horizontal Shmup)**:
  - `Layer 0`: Deep planet/ocean/cloud sea scrolling slowly (`0.15×`).
  - `Layer 1`: Mid-altitude cloud banks, orbital ring highways, or city skyline silhouettes (`0.45×`) casting soft parallax depth.
  - `Layer 2`: Ground fortress / canyon / dreadnought deck (`1.0×`, rich metallic panel Normal Map!) — **every laser beam, plasma bolt, and chain explosion casts real moving point-light reflections across the armored hull below!**
  - `Layer 3`: Ships, multi-turret bosses, power-up capsules, and **high-contrast emissive bullets** (neon magenta/cyan/gold glowing orbs with white cores so bullets NEVER blend into backgrounds!).
- **Sub-Type B (Super-Scaler Rail Shooter)**:
  - Uses a **checkerboard/textured pseudo-3D scrolling ground plane** (like `pseudo3d-road` without curves, or gently banking horizon roll!) + Z-sorted scaling pillars, alien ruins, homing missile trails, and boss dragons rushing directly toward the screen!

---

## 2. Strict Object Pooling, Micro-Hitbox & Bullet Choreography

### Zero-GC Fixed Object Pools (Locked 60fps Under 400+ Bullets!)
- Pre-allocate fixed pools (`512` enemy bullets, `160` player shots, `64` enemies, `128` explosion/spark particles) — ZERO `new` object allocations per frame during waves!

### The Bullet-Hell Micro-Hitbox Law
- The player's ship sprite may be `64×64px`, **but the actual lethal player hitbox MUST be a tiny glowing `6×6px` cockpit core** (visibly highlighted when holding Focus/Slow-Move `SHIFT`)!
- **Graze Mechanic**: Bullets passing within the outer `26px` wing halo (outside the `6px` core) emit electric cyan sparks, rapid tick SFX, and charge the **Score Multiplier / Hyper Gauge**!

### Readable Bullet-Pattern Emitters & Power-Up Economy
- Design deterministic, learnable enemy shot patterns (never random noise!):
  - **Aimed 3-Way / 5-Way Fan**, **Rotating Twin Spiral**, **Alternating Curtain Wave** (always mathematically guaranteeing safe `>= 4× coreWidth` gaps!), and **Telegraphed Warning-Line Boss Laser** (`0.6s` thin red targeting beam -> massive white-hot beam!).
- **Focus vs. Wide Fire Modes**:
  - Tap/Hold Fire = **Wide Spread** (clears popcorn formations quickly) + full speed.
  - Hold Focus (`SHIFT` / secondary fire) = **Tight Forward Laser** (high single-target boss DPS) + precision slow movement + visible core hitbox dot!
- **Smart Bomb (`X` / `Space`)**: Triggers `1.8s` full invincibility + screen-wide shockwave that **cancels ALL enemy bullets on screen into collectible golden score stars!**
- **Weapon Upgrade Chain**: Defeating red formation leaders drops cycling/tiered capsules (`Spread`, `Laser`, `Homing Missiles`, `Wingman Option` drones that trail behind your ship).

---

## 3. Wave Scripting & Multi-Turret Boss Design

- **Timeline-Driven Stage Director**: Script each 90–120s stage as an exciting choreographed rollercoaster:
  1. `0–20s`: Fast popcorn V-formations dropping initial weapon upgrades.
  2. `20–50s`: Mid-size armored gunships + ground turrets + lateral pincer waves.
  3. `50–70s`: **Mid-Boss** (crisp 15s duel dropping a Bomb/Power-Up!).
  4. `70–90s`: High-tempo environmental gauntlet (asteroid field / battleship flyover / canyon run).
  5. `90s+`: Flashing crimson **`WARNING!! APPROACHING HUGE BATTLESHIP`** siren -> **Multi-Phase Segmented Boss**:
     - Destructible left/right wing turrets (blowing them up alters the Boss's bullet patterns & awards bonus points!) -> Exposed central reactor core -> Final desperate bullet-flower phase -> Chain of 12 staggered explosions -> Stage Clear Tally!

---

## 4. Authentic Commercial HUD & Asset Contract

- **Pure Shmup HUD (Zero Demo Chrome!)**:
  - Top-left: `SCORE` + active `×CHAIN` combo timer bar.
  - Top-right: `HIGH SCORE` + `STAGE 1-3`.
  - Bottom-left: Compact ship-silhouette `LIVES` icons + `BOMB` icons + compact `POWER LV` bar.
  - Top-center (Boss only): Segmented Boss Armor/Core HP bar with phase notch markers.
- **Asset Contract**:
  - **Player Ships (2–3 selectable fighters)**: 5-frame banking strip (`Hard-Left / Bank-Left / Level / Bank-Right / Hard-Right`) + glowing thruster emissive map!
  - **Enemy Fleet Sheet**: Popcorn scout, twin-wing interceptor, armored heavy cruiser, ground turret.
  - **Multi-Part Dreadnought Boss**: Main armored hull + separate left/right destructible turret pods + glowing central reactor core + Normal Map!
  - **Bullet & Explosion Atlas**: Crisp high-contrast bright-core orbs/needles/lasers + 6-frame fiery arcade explosion burst.
  - **WebAudio**: Crisp rapid Vulcan fire, humming Focus laser, enemy hit tick, bassy chain explosions, Graze spark ping, Boss `WARNING` alarm klaxon, and driving MD FM-metal (*Thunder Force IV*) or arcade synth BGM!
