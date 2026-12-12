# Archetype 6: `pseudo3d-road` — Classic Pseudo-3D Highway & GBA Mode 7 Racers

**Covers Two Iconic Retro Racing Engines**:
- **Sub-Mode A · Arcade Z-Segment Highway Racer**: *OutRun*, *OutRun 2*, *Initial D Arcade Stage*, *Super Hang-On*, *Top Gear*, *Crazy Taxi*.
- **Sub-Mode B · GBA / SNES Mode 7 Affine Flat-Track Circuit**: *Mario Kart: Super Circuit* (GBA), *F-Zero: Maximum Velocity* (GBA), *Super Mario Kart* (SNES).

## 1A. Arcade Z-Segment Road Projection + WebGL Normal Lighting (OutRun / Initial D)

Unlike a flat side-scroller, a pseudo-3D racer creates breathless 60fps speed by projecting **discrete road segments** (`segmentLength = 200`, `drawDistance = 160..220` segments ahead) from road-space `(worldX, worldY, worldZ)` into screen space:

### Core Projection Math
For each segment `i` ahead of camera `(camX, camY, camZ)`:
1. Accumulate horizontal road curvature `dx += segment.curve`, `x += dx` (creates sweeping S-curves and hairpins!).
2. Accumulate vertical road elevation `segment.y = hills(z)` (creates blind crests, roller-coaster drops, and bridges!).
3. Project top & bottom edges with perspective scale `s = cameraDepth / dz`:
   - `screenX = halfW + s * (worldX - camX - x) * halfW`
   - `screenY = halfH - s * (worldY - camY) * halfH`
   - `screenW = s * roadWidth * halfW`
4. **Clip-Hill Occlusion (`maxY`)**: Track the highest projected hill ridge (`clipY`) from near-to-far so roadside sprites and rival cars smoothly vanish behind hill crests!

### WebGL Normal-Lit Upgrade (Our Signature Twist!)
Instead of flat untextured Canvas2D trapezoids, render the projected road + normal-mapped sprites through our **WebGL Tangent-Space Normal Map Lighting Pipeline**:
- Render the **Pseudo-3D Road Surface** with a high-detail seamless **Asphalt + Curb + Wet Specular Puddle + Tangent Normal Map** mapped smoothly onto the projected perspective strip mesh (`BufferGeometry` updated cleanly each frame — ~180 quads = 360 triangles, takes <0.3ms on GPU!).
- **Real-Time Dynamic Lights Racing Down the Road**:
  - **Twin Player Headlight Cones** projecting forward onto the curved road normal map (illuminating asphalt bumps, painted dashes, and wet puddles ahead!).
  - **Overhead Highway Streetlamps & Tunnel Lights** rushing toward the camera as real moving 3D point lights!
  - **Brake Lights, Drift Sparks & Nitro Afterburner Flame** casting red/orange/cyan reflections onto the wet road right behind the rear bumper!
  - **Interactive Mouse Searchlight** works live even while racing!

### Critical Anti-Floating & Portal Grounding Rules (Mandatory!)
Never let roadside trees, barriers, lamps, rival cars, or tunnel arches float above the road verge:
1. **Zero-Bottom-Pad Packing (`bottomPadPx = 1..2` for overhead portals, `9..10px` with baked footprint AO shadow for roadside props & rivals)**:
   - NEVER use `4%–6%` empty bottom padding in sprite cells! Foreground sprites scale up to `15–45` stage units tall; `4%` empty padding becomes a glaring 10%+ floating air gap!
   - Bake a subtle **footprint-exact dark elliptical AO contact shadow** directly beneath each non-overhead prop's actual base (`[footMinX..footMaxX]`) and rival car's wheelbase.
2. **Flatten Perspective Tunnel Arch Bases**:
   - AI-drawn 2D tunnel mouths often have perspective-receding diagonal inner wall bottoms. In the asset packer, **extrude both left & right concrete walls straight down vertically to `groundY = cellH - 2`** with a grounded dark plinth border while keeping the center roadway arch doorway clean and open!
3. **Measure Exact Portal Doorway Span -> Hug Outside Curbs**:
   - Full highway width from left curb to right curb is **`2.0 * p.sw`**.
   - Measure the packed tunnel/gantry's exact hollow doorway ratio (`doorHalfRatio = doorWidthPx / (2 * cellW)`), and solve **`widthScale`** so inner concrete tunnel walls / gantry steel truss legs land squarely **OUTSIDE the curbs (`±1.07..±1.14 * p.sw`)** — NEVER hanging across the asphalt lanes!
   - Raise close-range culling for overhead portals (`maxW = def.overhead ? 180 : 34`) and render down to `n = 1` so tunnels glide smoothly past the camera without popping out early.
   - On hill transitions, anchor overhead portals to **`anchorY = Math.min(p.sy, projCache[n - 1]?.sy ?? p.sy)`** with `~2%` ground sink (`py = anchorY + h * 0.478`).
4. **Hill-Clip Guard (`uClipYMax`)**:
   - On flat or uphill road segments, `projCache[n].clipY === p.sy`! Passing `uClipYMax = p.clipY` unconditionally into the fragment shader **razor-slices off grounded prop bases & contact shadows**!
   - ALWAYS guard hill clipping:
     ```ts
     const isBehindHill = p.clipY > p.sy + 0.018;
     slot.mat.uniforms.uClipYMax.value = isBehindHill ? p.clipY : -99.0;
     ```
5. **Streetlamp Facing Orientation**: Check which direction the source streetlamp arm points and flip `flipX` on the opposite verge so ALL streetlamps arch gracefully OVER the highway!

---

## 1B. GBA Mode 7 Affine Flat-Track Circuit (Mario Kart: Super Circuit / F-Zero)

Use Mode 7 when the player wants **full 360° free steering around a closed circuit map** (sharp U-turns, shortcuts, grass off-road, lap counter, minimap, item boxes, battle arenas):
- **Single-Pass WebGL Perspective Ground Plane Shader**:
  - Render the lower horizon half (`y = -halfH .. horizonY`) as a single fullscreen quad using exact ray-plane intersection (equivalent to GBA Mode 2 per-scanline affine matrix `(PA, PB, PC, PD)`!):
    ```glsl
    // For fragment screen (sx, sy < horizonY):
    float depth = (uCamHeight * uFocal) / max(0.002, uHorizonY - sy);
    vec2 forward = vec2(sin(uCamYaw), -cos(uCamYaw));
    vec2 right   = vec2(cos(uCamYaw),  sin(uCamYaw));
    vec2 worldXZ = uCamPos + forward * depth + right * (sx * depth / uFocal);
    vec2 trackUv = worldXZ / uTrackWorldSize;
    ```
  - Sample a **2048×2048 top-down Circuit Albedo + Tangent Normal Map + Surface Collision Mask** (Road = fast grip, Rumble = vibration, Dirt/Grass = 0.55× drag, Boost Pad = `+45%` turbo surge, Wall/Water = solid bounce/Lakitu rescue!).
- **Billboards & Racers**: Project karts/trees/item-boxes/pipes into camera space `(localX, localZ)` via the inverse `uCamYaw` rotation, sort far-to-near by `localZ`, pick the rival kart's relative viewing angle (`atan2(dx, dz) - rivalHeading`) from an 8-angle sprite strip, and light them with the same unified WebGL Normal Map shader!
- **Kart Gameplay Loop**: Hop-into-Drift (`Space`) -> Spark color charge (`Blue -> Orange -> Pink Mini-Turbo!`), floating `?` Item Boxes (Turbo Mushroom, Homing Shell, Banana Hazard, Star Invincibility), 3 Laps with strict sequential checkpoint gates (anti-shortcut cheat), and live corner **Track Minimap** with racer dots!

---

## 2. Commercial Racing HUD & Hidden Dev X-RAY Mode
- **Shipped Gameplay HUD (Zero Tech-Demo Buttons!)**:
  - Top-left: `POS 1/12` + Stage/Course name + compact Track Progress or Corner Minimap.
  - Top-center: Giant golden arcade `TIME` countdown (or `LAP 1/3`) + `SCORE` + Boss Gap alert (only during Boss Duel).
  - Bottom-left: `NITRO` gauge + live `DRIFT ×N` / `SLIPSTREAM` indicator (visible only when active).
  - Bottom-right: Authentic **Tachometer / `KM/H` / `GEAR 1-5`** cluster ONLY (plus tiny `⏸` pause icon top-right; full Pause Menu on `ESC/P`).
- **Optional Dev / Showcase X-RAY Mode (`?dev=1` or `F9`)**:
  - Splits into 6 draggable 3D cards: `Layer 0` Sky -> `Layer 1` Skyline -> `Layer 2` Pseudo-3D/Mode 7 Road -> `Layer 3` Roadside Props -> `Layer 4` Player & Rival Cars -> `Top Card` Live Composite Normal Map.

Before expanding the garage, record the first bend under acceleration. Check the turn-in pose, wheel contact patch, skyline and slope. Reserve the horizon and the moving car as protected areas. Place status digits on the perimeter and compare with the target platform. Repeat the [visual checks](../visual-review.md) on the same section of road at both window sizes.

## 3. Arcade Driving Physics & Game Feel
- **Responsive Arcade Steering + Centrifugal Force**:
  - Cornering pushes car outward: `playerX -= dt * (speed / maxSpeed)^2 * currentSegment.curve * centrifugalFactor`.
  - Steering into a sharp corner while tapping Brake/Drift (`SPACE` or `SHIFT`) kicks out the rear tail into a **controlled Arcade Drift** (triggers sharp-angle drift frame, rear tire smoke + sparks, continuous tire screech audio, and charges the **NITRO / TURBO Gauge**!).
- **Slipstream Drafting**: Tucking behind a rival car builds airflow lines + speed bonus, then slingshotting past triggers a Doppler whoosh!
- **Off-Road Rumble & Mandatory Solid Collision Volumes** (see `references/collision-and-physics.md`):
  - **Visual Chase-Car Z Anchor**: Solve `PLAYER_CAR_Z_OFFSET` (`~960` units / `~4.8` segments ahead of `camZ`) from the road projection math so collisions match the player's visible front bumper, NOT `camZ = 0`!
  - **Swept Roadside & Portal Collisions**: Every roadside prop (`barrier`, `palm`, `pine`, `lamp`, `neonSign`, `chevron`) carries `solid: true` + `hitboxHalfW`; overhead `tunnel` & `gantry` arches carry `portalSafeHalfW` (open inside, solid walls/pillars outside). Sweep EVERY crossed segment `prevCarSeg..curCarSeg` so 400 KM/H cars NEVER tunnel through barriers!
  - **Solid Rival Bumper Clamping**: Test swept Z intervals `[prevCarZ, curCarZ]` vs `[prevRivalZ, curRivalZ]` with combined `hitboxHalfW ~ 0.48`. Rear-ending physically clamps `playerZ` behind the rival's trunk (ZERO phasing through!), drops speed, nudges the rival forward, and kicks sparks/wobble/SFX; side-by-side contact physically pushes both cars apart!
  - **Perspective-Correct Road Mesh UVs**: Always pass projective homogeneous `aRoadCoord = vec3(u * q, v * q, q)` (`q = scale`) to the road vertex shader and divide by `vRoadCoord.z` in the fragment shader so trapezoid road strips NEVER exhibit diagonal triangle sawtooth zigzags!
  - **Depth Split**: Props and rivals closer than `PLAYER_CAR_Z_OFFSET` (`segOffset < 5`) render with `renderOrder > playerCar` so they pass cleanly in front of the player car!
- **Checkpoint Time-Extend / Stage Split**: Classic OutRun `CHECKPOINT! +25s` banner & voice/chime, or 3 distinct linked Stages/Circuits with unique lighting presets (`sunset-golden` -> `neon-cyber` -> `volcanic-boss` or `cartoon-daylight`) and a **Stage Rival / Boss Duel**!

## 4. Sprite & Asset Contract
- **Player Car Sheet (`5×2` or `7×2`)**:
  - Row 0 (Flat Road): Hard-Left Drift · Slight-Left · Center Straight · Slight-Right · Hard-Right Drift (exact identical wheelbase anchor!).
  - Row 1 (Uphill Crest / Turbo Boost): matching steering angles with rear exhaust blue/orange afterburner glow (Emissive map!).
- **Rival / Traffic Cars (`4×1` or `4×2`)**: Rear-chase views with bright tail-light Emissive maps.
- **Roadside Props Atlas (`4×2`)**: Palms/Trees, Neon Billboards, Curve Warning Chevrons, Streetlamp Poles, Tunnel Entrance Arch, Checkered Start/Finish Gantry, Crowd Stand, Boost Pad / Item Box (if kart mode).
- **Road Texture Strip (Tileable)**: Albedo with optional GPU-derived surface normals, specular mask and emissive details (neon lane strips for night/tunnel stages).
- **Audio Module**: Continuous 5-gear RPM engine synth + tire drift screech + nitro jet roar + Doppler rival pass whoosh + Eurobeat / Synthwave WebAudio BGM!
