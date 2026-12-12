# Topology 2: `court-25d` — 2.5D Tilted Sports & Arcade Brawlers

**Covers**: Kunio-kun Soccer (热血足球), Kunio-kun Basketball (热血篮球), NBA Jam, Street Soccer, Windjammers, Dodgeball (热血躲避球).

## 1. Camera & 3D Ball Spatial Contract
- **Wide Pitch / Court World**: Field spans `2.2×–3.0×` viewport width (`X ∈ [-20, +20]`), belt depth `Y ∈ [-3.2, +1.8]`, plus **true vertical height `Z >= 0`** for airborne balls, bicycle kicks, and monster dunks!
- **Camera Follow**: Smooth spring-damped horizontal follow biased toward the ball (`0.65 * ball.x + 0.35 * activePlayer.x`) with zoom-in punch during Super-Shot freeze frames.
- **Mandatory Contact Shadow Rule**: The ball and jumping players MUST render a crisp dark oval shadow pinned strictly at `(x, y, z=0)` scaling inversely with `z` — without a ground shadow, players CANNOT judge ball altitude in 2.5D!

## 2. X-RAY Layer Breakdown (Includes Crucial Front/Back Goal Occlusion!)
- `Layer 0` (`z=-5`, `parallax: 0.15`): Stadium night sky / sunset / floodlight towers.
- `Layer 1` (`z=-3`, `parallax: 0.45`): Cheering stadium crowd stands + animated scoreboard banners.
- `Layer 2` (`z=-1`, `parallax: 0.85`): Pitch perimeter boards, team benches, weather particles (rain/mud).
- `Layer 3` (`z=+0.5`, `parallax: 1.00`): 2.5D perspective turf / hardwood court with **Normal Map + wet specular puddles** lit by overhead stadium floodlights!
- `Layer 3.5` (`z=+1.5`): **Goal / Hoop BACK Layer** (back net / backboard behind players).
- `Layer 4` (`z=+3.0`): All players (3v3 / 5v5 / 2v2), referees, and 3D Ball / Super-Shot fireball (carrying a live moving dynamic point light!).
- `Layer 4.5` (`z=+4.0`): **Goal / Hoop FRONT Layer** (front goalposts / crossbar / front rim occluding players inside the box!).
- `Top Card` (`z=+5.5`): Live Composite Normal Map.

## 3. Core Gameplay Mechanics & "Kunio-kun" Game Feel
- **3D Ball Physics**:
  - Gravity `g`, ground restitution (`0.68` turf / `0.78` hardwood), spin/Magnus lateral curve (`vx, vy, vz` + `curveAcc`), dribble magnetism when within foot/hand radius, and wind/mud/ice turf modifiers per stadium!
- **Expressive Brawl-Sports Action**:
  - **Offense**: `[J]` Pass / Lob, `[K]` Shoot / Dunk (hold or jump-peak timing triggers **Super Shot!**), `[L]` Dash / Fake.
  - **Defense**: `[J]` Switch nearest defender, `[K]` **Slide Tackle / Shoulder Tackle / Elbow Check** — knocks opponents flying with hilarious **Kunio-kun shocked wide-eyed KO faces**, 90ms hit-stop, screen shake, and temporary dizzy stars!
- **Super Shots (必杀魔球)**:
  - Distinct signature super shots per captain: e.g., **Banana Boomerang Shot**, **Piranha/Fish Rocket**, **Meteor Fireball** (blasts the goalkeeper straight into the net with burning net ripples + dramatic 300ms super-flash freeze + real-time crimson point light blazing across the turf normal map!).
- **Smart Non-Clumping Squad AI**:
  - Give every AI teammate/opponent an assigned formation anchor `(homeX, homeY)` that shifts with possession (`attack / defend / looseBall`), with ONLY the 1 closest defender actively pressing the ball carrier while others mark passing lanes or make forward runs!

## 4. Sprite Sheet Requirements
- **Player Sheet (`4×4` or `4×5`)**: Idle/Ready · Sprint/Dribble · Kick/Pass/Jump-Shoot · Slide Tackle / Diving Save / Dunk · **Shocked / Blown-Away / Dizzy KO Chibi Expressions**.
- **Ball & Super-Ball Sheet (`4×2`)**: Row 0 normal spinning ball · Row 1 glowing/morphing Super-Shot forms (with bright Emissive map!).
- **Pitchside Props Sheet (`2×2`, magenta chroma-key + baked footprint AO shadow)**: Perimeter Sponsor Ad-Board · Covered Team Dugout Shelter (coach + cheering subs) · Pitchside Broadcast Cameraman · Fluttering Corner Flag.
- **Lighting Preset**: Default `stadium-floodlight` (night match) or `cartoon-daylight` (schoolyard match).

## 5. Broadcast Finesse & Anti-Roughness Visual Laws (MANDATORY!)
1. **Shared 2.5D Broadcast Trapezoid Perspective (`getPitchPerspScale(y)`)**:
   - NEVER render a flat rectangle pitch where players & chalk lines ignore depth! Share ONE monotonic formula `persp = 0.86 + clamp((Y_MAX - y) / (Y_MAX - Y_MIN), -0.35, 1.35) * 0.21` across the **Pitch GLSL Shader**, **Left/Right Goals**, **1× Pitchside Props**, **Players**, and **Ball** so feet, corner flags, and goal posts stay pixel-locked onto painted chalk lines at every camera X!
2. **Exact Oblique Depth-Split Goal Geometry (NEVER Flat Worm's-Eye AI Sprites!)**:
   - AI-generated 2D goal sprites frequently draw the goal from a low worm's-eye angle where the far crossbar slants *downward*, contradicting a high-angle broadcast pitch!
   - **Fix**: Build goals procedurally from the 8 exact world corners `(±FIELD_HALF_X, FIELD_CENTER_Y ± GOAL_MOUTH_HALF_Y, Z ∈ [0, GOAL_HEIGHT_Z])` projected through `getPitchPerspScale(y)` (with cel-shaded metallic pipe & diamond rope-net textures + 16:9 stage-clip shader!).
   - **Proportional Laws**:
     - Far post top MUST sit **higher** on screen than near post top; crossbar MUST stay **strictly parallel** to the slanted painted goal line!
     - **Height-to-Mouth Ratio**: Projected vertical post height (`GOAL_HEIGHT_Z * 0.78`) MUST exceed the goal mouth Y-span (`2 * GOAL_MOUTH_HALF_Y`), e.g. `GOAL_MOUTH_HALF_Y = 0.84`, `GOAL_HEIGHT_Z = 2.40`, `GOAL_DEPTH_X = 1.72`, so `nearTop` sits cleanly ABOVE `farBot` (iconic *Super Sidekicks* / FIFA broadcast silhouette!).
     - **6-Yard Box Margin**: The painted 6-yard goal area MUST extend outside the goal posts (`sixYardHalfY = GOAL_MOUTH_HALF_Y + 0.34`), never touching the posts!
     - **Depth Split**: Split into Ground Shadow + Back Net + Far Post (`renderOrder 12..19`, behind players/ball) and Near Side Net (`opacity 0.52`) + Near Post + Crossbar (`renderOrder 224..227`, in front of players/ball inside the goal!).
3. **Seamless Pitch-to-Stadium Welding (Zero Raw Cutout Seam!)**:
   - **Zero Sky Wrap Seams**: Generate ultra-detailed 16:9 stadium panoramas, crop the lower `~2.8:1` band (`1792×640`), set `ClampToEdgeWrapping`, and pan with `uUvRepeat.x = 0.72`, `uUvOffset.x ∈ [0..0.28]` — mathematically eliminates vertical sky/mountain wrap lines!
   - **Apron + Retaining Wall AO Groove**: Never butt raw green grass straight against crowd stands! Insert a `1.0×` world-space **Stadium Running Track / Concrete / Basalt Apron** (`Y ∈ [Y_MAX + 0.14 .. Y_MAX + 0.52]`) with a turf curb bevel + soft **Retaining-Wall Cast AO Shadow** on both the bottom of Layer 0 (`wallBaseAO`) and top of Layer 1 (`wallCastShadow`).
   - **Continuous `1.0×` World Perimeter Props**: Populate the track apron with continuous **Sponsor Ad-Boards**, perspective-scaled **Home & Away Team Dugout Shelters**, ball-tracking **Broadcast Cameramen**, and **4 Fluttering Corner Flags** pinned strictly onto `(±FIELD_HALF_X, Y_MIN / Y_MAX)`. Harmonize prop ambient/sun tint per stage (dim cool-blue on night stages, warm ember on volcano stages) so white dugout canopies never glow unnaturally in dark stadiums!
4. **Pure Organic Grass Tile + Procedural Perspective Markings & Crisp Weather Shaders**:
   - Generate a **pure uniform H+V seamless hand-drawn grass blade tile (`512×512`)** with ZERO baked stripes, lines, or puddles. Compute converging mowed stripes, cleat dirt wear, fine painted chalk lines (`lw ≈ 0.052`), crisp dark-rimmed glassy rain puddles with concentric ripples (Stage 2), and sharp ridge-noise obsidian magma fissures (Stage 3) directly in perspective space inside the pitch GLSL shader!
