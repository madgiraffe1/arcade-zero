# Gameplay flow and level design

Choose the platform in [platforms.md](platforms.md) and the screen layout in [game-ui.md](game-ui.md). The examples below are a menu of ideas for matching genres.

## 1. The Commercial Game UI Law (Finished Game vs. Tech Demo)

### Strict Anti-Demo Rules (Red Line!)
During active gameplay, **NEVER** place engineering/demo widgets on the HUD:
- **FORBIDDEN on gameplay HUD**: `X-RAY 2D/3D`, `DYNAMIC LIGHT ON/OFF`, `STAGE 1 / 2 / 3` cheat tabs, `GARAGE / 换车` debug buttons, `FPS / Draw Calls`, `"Press H to hide UI"` dev hints, or developer watermark banners.
- **ONLY exception**: If the user **explicitly requests** a layer-breakdown tech demo or recording showcase mode (e.g., *"给我加一个 X-RAY 拆层开关和动态光照开关方便录视频"*), render those toggles cleanly in a compact bottom-right showcase dock.
- Select lighting for the chosen platform. Keep developer overlays behind `?dev=1` or F9.

### Player flow
Select only screens with a real player decision. An arcade run can go straight from Start to play. Tactical games may use a chapter briefing. Use one primary start action per destination.
1. **Attract / Title Screen**: Full-bleed animated art + clean emblem logo + `PRESS START` (or `NEW GAME / CONTINUE / STAGE SELECT` if console style). Zero instruction paragraphs dumped on the title screen.
2. **Brief Intro / Diegetic Select**: Roster/Vehicle/Loadout screen styled as a real in-world hangar, barracks, character portrait grid, or map.
3. **Pure Genre-Authentic Gameplay HUD**:
   - *Run-n-Gun / Beat-em-Up*: Lives, HP/Armor bar, Weapon/Ammo icon, Grenades, Score, Stage Timer, Boss HP bar (only during Boss).
   - *Platformer / Metroidvania*: Sonic (`SCORE / TIME / RINGS`) OR Castlevania/Metroid (`HP / MP / HEARTS / Corner Minimap / Equipped Soul`).
   - *Top-Down ARPG*: Heart containers, Magic/Stamina gauge, Rupees/Gold, `A` & `B` equipped item slots, Dungeon Minimap.
   - *Tactical SRPG*: Clean Turn Phase banner (`PLAYER PHASE`), Hover Terrain Box (Terrain name / DEF / AVO), Unit Mini-Card, Combat Forecast popup.
   - *Shmup*: Score + Chain Multiplier, Lives icons, Smart Bombs icons, Power Level bar.
   - *Arcade Racer*: `POS 1/12`, giant golden `TIME` countdown, `SCORE`, mini track/lap progress, Nitro/Drift gauge, Tachometer + `KM/H` + `GEAR 1-5`.
4. **Authentic `ESC` / `P` Pause Overlay**:
   - Pauses simulation & ducks BGM volume cleanly.
   - Offers ONLY genuine player actions: `RESUME`, `RESTART STAGE`, `CHANGE CHARACTER / LOADOUT` (returns to Select), `SFX / BGM` toggles, `RETURN TO TITLE`.
   - Optionally place a tiny, unobtrusive `⏸` icon button in the top-right corner for mouse/touch users.
5. **Stage Clear Tally -> Natural Progression -> Grand Ending**:
   - Clear Stage 1 -> Animated Score/Time/Rank Tally -> Stage 2 -> Stage 3 -> Grand Ending Celebration + Play Again / Title.

---

## 2. Classic Hardware Visual Secrets (Arcade · MD · GBA -> WebGL)

Channel the exact engineering tricks that made 16-bit and 32-bit classics iconic:

### Sega Mega Drive / Genesis (VDP Plane A/B + Raster Line-Scroll)
- **Multi-Band Horizontal Line-Scroll Parallax**: Split distant sky, cloud bands, ocean scanlines, and far mountains into 5–8 horizontal parallax strips scrolling at smoothly graded speeds (e.g. `0.05× -> 0.12× -> 0.25× -> 0.45× -> 1.0×`). Instantly evokes *Sonic*, *Streets of Rage 2*, and *Thunder Force IV*!
- **FM-Style Punchy Visuals & High-Velocity Readability**: Bold silhouettes, saturated primary/accent contrast against slightly cooler desaturated backgrounds so fast action stays readable at 60fps.
- **Multi-Jointed Sprite Bosses** (*Gunstar Heroes*, *Contra: Hard Corps*): Build giant mechanical bosses from articulated sub-parts (torso + segmented arms + rotating turret + glowing weakpoint core) driven by procedural IK/sine kinematics instead of stiff 2-frame static PNGs!

### Nintendo Game Boy Advance (PPU 4-Layer Priority + Affine + Color Math)
- **Foreground Atmospheric Occlusion Layer (BG0)**: Add translucent drifting mist, overhead stone archways, jungle vines, or waterfall spray *in front of* the player (`renderOrder > player`) to create deep 32-bit diorama depth (*Castlevania: Aria of Sorrow*, *Zelda: The Minish Cap*, *Metroid: Zero Mission*).
- **Affine Rotation/Scaling Objects**: Smoothly rotate/scale boss limbs, thrown boomerangs, spinning shields, hit-zoom cameras, and Mode 7 tracks in WebGL shaders.
- **GBA High-Legibility Palette Design**: Rich cel-shaded lighting with crisp dark outlines and distinct hue separation between interactive objects (bright warm/saturated) and background architecture (harmonized mid-tones).

### Arcade (CPS-2 / Neo-Geo / Sega Super-Scaler)
- **3-Second Legibility Rule**: Within 3 seconds of starting, the player immediately knows where they are, where to go, what is hazardous, and what feels rewarding — without reading a manual!
- **Expressive Telegraphing & Anticipation**: Every enemy attack, boss laser, or obstacle shows a crisp `0.35–0.65s` anticipation pose + bright flash/glint + distinctive rising audio cue before becoming active.

---

## 3. 4-Beat Level Design Grammar (起承转合 / Kishōtenketsu)

For stage-based games, try this four-beat pacing curve and adjust after playtesting.

1. **Beat 1 — Introduce (起 · 0%–20%)**:
   - Safe, exciting opening showcasing the stage's theme and signature mechanic (e.g., wide sweeping corner, single grunt enemy, first slope ramp, simple floor switch) with zero unfair deaths.
2. **Beat 2 — Escalate & Branch (承 · 20%–55%)**:
   - Combine the mechanic with moving hazards, enemy formations, or classic **Upper Fast/Reward Route vs. Lower Safe Route** (*Sonic*, *Castlevania*, *Metal Slug*). Reward mastery with power-ups, shortcuts, nitro/rings, or secret caches.
3. **Beat 3 — The Mid-Stage Twist (转 · 55%–82%)**:
   - Change the visual & mechanical tempo dramatically: enter a dark headlight-lit tunnel, board a parked empty vehicle, cross a collapsing lava bridge, trigger a dungeon room-lock ambush, or dodge falling volcanic boulders.
4. **Beat 4 — Climax & Showdown (合 · 82%–100%)**:
   - Clear the clutter for a focused **Stage Boss / Rival Duel** (minimum 2 distinct attack phases with clear weak-point tells and generous HP so the fight feels genuinely earned!), followed by a joyous explosion/finish fanfare and tally screen.

---

## 4. Commercial Game-Feel Juice Checklist ("手感的灵魂")

Try the items that fit the genre. Tune timings after observing real inputs.
- **Input Buffering (`100–130ms`)**: Pressing Jump, Attack, or Drift slightly before landing/recovery still executes cleanly on the first valid frame.
- **Coyote Time (`80–110ms`)**: Platformer players walking off a ledge can still jump for ~6 frames.
- **Hit-Stop / Impact Freeze (`40–95ms`)**: Brief freeze-frame on melee hits, super shots, parries, or boss weak-point strikes sells physical weight!
- **Directional Knockback + Invincibility Blink (`0.8–1.2s`)**: Getting hit knocks the player slightly back with brief flashing i-frames so players never get stun-locked to instant death.
- **Universal Ground Contact Shadows**: EVERY grounded actor, car, tree, barrier, enemy, and building casts a dark contact shadow right onto its floor/road baseline — zero floating stickers!
- **Camera Look-Ahead & Deadzone Damping**: Camera smoothly leads in the player's facing/velocity direction so incoming obstacles and enemies are always visible in time to react.
- **Layered Feedback**: Every meaningful event pairs **Visual (sparks/flash/shake/floating score popup)** + **Audio (punchy WebAudio SFX)** + **Mechanical (recoil/boost/combo increment)**.
