# Collision and movement

Apply swept tests to fast continuous movement and solids. A grid-based game needs passability, occupancy and path costs. A racer needs track and vehicle tests. For free movement use `kit/physics/CollisionWorld.ts` and inspect the collider overlay.

## Continuous movement

### Law 1: Visual-to-Physical Anchor Alignment
Collision volumes MUST live at the **true visual world coordinate** of the rendered sprite — never at a mismatched camera origin!
- In `pseudo3d-road`, the chase camera sits at `camZ = playerZ`, while the foreground player car sprite rests visually ~`4.5–5.0` road segments (`PLAYER_CAR_Z_OFFSET ≈ 960`) **ahead** of `camZ`! Solve `sy(dz) == carTireBottomY` from the projection equation to compute the exact `PLAYER_CAR_Z_OFFSET`, and run ALL rival collisions, prop collisions, overtakes, slipstreams, and `renderOrder` depth splits against `playerCarZ = playerZ + PLAYER_CAR_Z_OFFSET`!
- In `side-belt` / `court-25d` / `arena-2d`, anchor every collider to the sprite's `bottom-center` foot/wheel contact shadow (`laneY`, `groundY`).

### Law 2: Swept Continuous Anti-Tunneling
Whenever an entity moves fast (bullets, dashes, super-balls, 300+ KM/H cars), a single-frame distance check (`|z1 - z2| < eps`) **will tunnel straight through targets between frames**.
- **Cars vs. Roadside Props**: Iterate over EVERY road segment crossed during the frame: `for (let si = floor(prevCarZ / SEG); si <= floor(curCarZ / SEG); si++)`.
- **Cars vs. Rivals / Projectiles vs. Enemies**: Test the swept interval `[min(prevZ, curZ) - halfLen, max(prevZ, curZ) + halfLen]` against the target's swept interval `[min(prevTargetZ, curTargetZ) - halfLen, max(...) + halfLen]`.

### Law 3: Hard Penetration Resolution + Tactile Impact Feedback
Detecting a hit without physically blocking penetration still feels ghostly ("没碰撞体积"). Every solid collision MUST execute BOTH:
1. **Physical Resolution**:
   - **Rear-end / Front-hit**: Clamp `playerZ` strictly behind the bumper (`playerZ = min(playerZ, rival.z - PLAYER_CAR_Z_OFFSET - bumperPad)`) so you CANNOT phase through another car's trunk!
   - **Lateral overlap / Pushbox**: Immediately push overlapping actors apart along X (`playerX = obstacleX ± (halfW_A + halfW_B + margin)`) plus a damped rebound impulse `knockVelX`.
   - **Portal / Archway Obstacles** (tunnels, finish gantries, soccer goalposts): Define `portalSafeHalfW` — safe open interior inside `[-safe, +safe]`, SOLID walls/pillars outside `|x| > safe - playerHalfW`!
2. **Tactile Game Feel**:
   - Speed penalty or hit-stop (`45–110ms`), chassis/body wobble (`crashTimer`), brief red/white impact flash (`uTint` / `uHitFlash`), burst of 12–24 impact sparks, `cameraShake`, crunchy collision SFX, and combo reset/toast feedback.

---

## Per-Topology Collision Volume Matrix

| Topology | Mandatory Solid Volumes | Resolution & Depth Rule |
|---|---|---|
| **`pseudo3d-road`** | 1) **Every roadside prop** (`barrier`, `palm`, `pine`, `lamp`, `neonSign`, `chevron`) with `hitboxHalfW`<br>2) **Overhead portals** (`tunnel`, `gantry`) with `portalSafeHalfW` solid side walls<br>3) **Every rival & boss car** (`PLAYER_HALF_W + rivalHalfW`, swept Z bumper) | Anchor player collider at `playerCarZ = camZ + PLAYER_CAR_Z_OFFSET`; hard bumper clamp on rear-end; lateral pushback on door-rub; rebound back onto tarmac on roadside crash; props/rivals at `segOffset < playerCarSeg` draw `renderOrder > playerCar`! |
| **`side-belt`** | 1) Hero vs. destructible barricades/crates/tanks (solid blocker or leap-over)<br>2) Swept projectiles/grenades vs. enemies & multi-phase Boss hurtboxes<br>3) 2.5D belt depth band (`|laneY_A - laneY_B| < laneTolerance` + `jumpHeight` overlap) | Never allow bullets to skip thin enemies at high speed; enemies respect barricade collision; contact shadow matches exact collision center. |
| **`court-25d`** | 1) True 3D `(x, y, z)` sphere-vs-cylinder for Ball vs. Players/Goalkeeper<br>2) Solid Goalposts / Crossbar / Backboard / Rim cylinder bounce<br>3) Player tackle/body-check volumes | Ball bounces realistically off metal goalposts/rims with metallic *CLANG*; tackle hits trigger hit-stop + knockback + dizzy state. |
| **`arena-2d`** | 1) **Pushbox** (always active; prevents fighters overlapping)<br>2) **Hurtbox** (body/crouch/air vulnerable AABBs)<br>3) **Hitbox** (active ONLY during `activeFrames` of an attack) | Separate Pushbox BEFORE checking Hitbox vs. Hurtbox; resolve trades, corner pushback (attacker pushed back when defender is cornered!), and blockstun. |

---

## Common Collision & Traffic Pitfalls (Must-Avoid Anti-Patterns!)

Lessons learned from real playtesting — NEVER repeat these mistakes:

1. **Over-Sized "Hair-Trigger" Hitboxes (Ruins Arcade Flow)**:
   - **Pitfall**: Making car/character collision half-widths equal to or larger than the visual sprite (e.g., `combinedHalfW = 0.48` when two cars visually span `0.36`), causing infuriating phantom air-collisions when the player clearly steered around a rival.
   - **Rule (75%–82% Hitbox Forgiveness Law)**: Gameplay hitboxes MUST be **`75%–82%` of the true visual sprite width** (`PLAYER_HALF_W ≈ 0.14`, `rivalHalfW ≈ 0.14`, `combinedHalfW ≈ 0.28`). Near-misses should thrill the player, NOT punish them!
2. **Roadside Obstacles Encroaching on the Asphalt Lane**:
   - **Pitfall**: Placing tire barriers at `±1.18` with `hitboxHalfW = 0.28` + `PLAYER_HALF_W = 0.24` makes the inner hit wall `1.18 - 0.52 = 0.66` — causing players driving cleanly inside the right asphalt lane to crash into invisible barriers!
   - **Rule (Playable Lane Immunity Law)**: Every roadside obstacle & tunnel/gantry pillar MUST satisfy **`|prop.offset| - prop.hitboxHalfW - PLAYER_HALF_W >= 1.02`** (strictly outside the painted `[-1.0, +1.0]` road!). Staying on tarmac must NEVER trigger phantom roadside crashes; only genuinely veering off the curb hits solid verge hazards.
3. **Finish-Line AI Traffic Pileup Wall**:
   - **Pitfall**: Clamping AI traffic cars to `r.z = finishZ - 1000` causes every AI car to stop and stack into a ridiculous bumper-to-bumper wall blocking the finish gantry!
   - **Rule (Continuous Flow & AI-to-AI Spacing Law)**:
     - NEVER freeze AI traffic at a stationary stop Z before the finish line — let traffic drive naturally past the finish line and despawn beyond `finishZ + 2400`.
     - Enforce **AI-to-AI spacing** (`>= 1400–1800` Z units in the same lane) and check lane occupancy before AI lane changes so cars NEVER overlap or form 3-wide impassable walls.
     - Recycle passed traffic ahead ONLY when ample runway remains before the finish (`playerZ < finishZ - 20000`), keeping the final 20% clear for the climactic Boss Duel!
4. **Over-Punishing Side-Rub Friction**:
   - **Pitfall**: Slashing player speed by 60%+ on a light door-to-door scrape breaks arcade momentum.
   - **Rule**: Distinguish **Rear-End Impact** (clamp Z behind trunk, moderate speed match `0.68×`) from **Side Door-Rub** (clean lateral separation + sparks + gentle `0.92×` scrub so racing stays fast and exhilarating!).
