# Archetype: `platform-momentum` — MD / GBA Platformers & Metroidvania

**Covers Two Iconic Retro Pillars**:
- **Sub-Type A · MD High-Speed Momentum Platformer**: *Sonic the Hedgehog 2/3&K*, *Ristar*, *Rocket Knight Adventures*, *Gunstar Heroes* (platform stages).
- **Sub-Type B · GBA / MD Precision Action-Platformer & Metroidvania**: *Castlevania: Aria of Sorrow*, *Metroid: Zero Mission*, *Mega Man Zero*, *Shinobi III*, *Ghosts 'n Goblins*.

---

## 1. Camera, Parallax & MD/GBA Multi-Layer Depth

- **Camera Rig**: Smooth horizontal + vertical follow with **velocity look-ahead**, vertical deadzone (prevents nauseating up/down bobbing on small hops), and **strict room/zone bounds clamping** (instant or smooth-pan room transitions in Metroidvania!).
- **MD VDP Line-Scroll Parallax Stack**:
  - `Layer 0 (Far Sky / Moon / Vista)`: Split into 4–6 horizontal speed bands (`0.04×..0.18×`) — clouds, ocean shimmer, distant peaks move at subtly different speeds.
  - `Layer 1 (Midground Architecture)`: Castle arches, industrial ruins, waterfalls, ancient pillars (`0.35×..0.55×`, strictly grounded on room/floor baselines!).
  - `Layer 2 (Interactive Tile World + Slopes + Moving Platforms)`: `1.0×` world space with crisp tileset/painted terrain strips + Tangent Normal Maps + emissive torches/lava/crystals.
  - `Layer 3 (Actors, Projectiles, Collectibles, Multi-Joint Bosses)`: Grounded with exact foot alignment & contact shadows.
  - `Layer 4 (GBA Foreground Occlusion BG0)`: `1.15×..1.25×` translucent mist, foreground stone columns, hanging vines, or backlit window frames in front of the player.

---

## 2. Physics & Collision Architecture

### Sub-Type A: High-Speed Momentum & Slope Sensors (Sonic Style)
- **Height-Map Tile Sensors (Not Naive Box-Only Collision!)**:
  - Store per-tile `heightArray[16]` and `surfaceAngle` (`0..360°`).
  - Cast **2 Floor Sensors (A/B)** downward from left/right feet, **2 Ceiling Sensors (C/D)** upward, and **2 Wall Push Sensors (E/F)** horizontally.
  - Maintain ground speed `gsp` along the slope tangent: `vx = gsp * cos(angle)`, `vy = gsp * sin(angle)`, adding gravity slope pull `gsp -= slopeFactor * sin(angle)`.
  - For 360° loops/quarter-pipes, switch between **4 Quadrant Modes** (`Floor / RightWall / Ceiling / LeftWall`) at `45° / 135° / 225° / 315°` thresholds while `|gsp| > fallThreshold`!
- **Spin Dash & Rolling Momentum**: Crouch + tap Jump charges `spinRev`, releasing high-speed ball form that gains downhill speed and smashes enemies on contact.
- **Ring Economy**: Holding >= 1 Ring prevents instant death; taking a hit scatters bouncing collectible Rings with 2s blink timer!

### Sub-Type B: Precision Action & Metroidvania (Castlevania / Metroid / Mega Man Zero)
- **Tight Snappy Kinematics**:
  - High horizontal acceleration (`~0.08s` to full speed), near-instant turnaround, **Variable Jump Height** (releasing Jump cuts upward `vy` by `0.5×`), **Coyote Time (`95ms`)**, and **Jump Input Buffer (`120ms`)**.
  - **Signature Traversal Unlocks**: Double Jump -> Wall Slide & Wall Jump -> Air Dash / Backdash (with translucent blue/violet **afterimage ghost trail**!) -> Ground Slam / Morph-Slide through 1-tile tunnels.
- **Interconnected Room Graph & Ability Gating**:
  - Define world as a grid of typed rooms (`corridor`, `verticalShaft`, `saveShrine`, `relicChamber`, `bossArena`) connected by door portals (`left/right/top/bottom`).
  - Gate key doors behind acquired movement abilities (e.g., high ledge requires Double Jump; red barrier requires Charge Shot / Fire Soul; narrow floor gap requires Slide).
  - Track `visitedRooms: Set<roomId>` and render a crisp **GBA-style Corner Minimap** (blue explored rooms, gold save rooms, red boss room, blinking player dot!).

---

## 3. Level Design & Commercial HUD

- Apply [scene support rules](../scene-support.md) before laying out routes. Define takeoff and landing planes, the structures that carry them and visible anchors for spans. One-way collision describes traversal only. Draw the actual supports behind the player. Keep distinct cues for fixed and moving terrain. Test both limits, riding and pause recovery.

- **Multi-Route Level Craft (MD Style)**: Every Act has a fast, skilled **High Route** (springs, grind rails, rings/power-ups) and a forgiving **Low Route** (hazards, enemies, recovery platforms).
- **Metroidvania Pacing (GBA Style)**: Loop players back past earlier locked doors right after unlocking a new mobility relic -> instant "Aha!" empowerment loop! Include healing Save Shrines right before Boss doors.
- **Authentic HUD (Zero Demo Chrome!)**:
  - *Momentum*: Top-left `SCORE`, `TIME`, `RINGS` (flashes red at 0), bottom-left `LIVES` icon.
  - *Metroidvania*: Top-left compact `HP` bar + `MP/HEART` counter + active Relic/Soul icon; top-right crisp `5×4` tile Minimap; bottom Boss Name + segmented HP bar during Boss fights only.

---

## 4. Asset Contract
- **Hero Sheet**: Idle (4f) · Run/Sprint (6f) · Jump/Fall/Wall-Slide (4f) · Attack/Slash/Shoot (4f) · Dash/Roll/Hurt (4f) — zero bottom pad, aligned feet!
- **Environment**: Seamless painted terrain tileset (top grass/stone, slopes 22°/45°, inner fill, one-way platforms, spikes, breakable walls) + Normal Map + Emissive torches/crystals.
- **Enemies & Multi-Phase Boss**: 4–6 distinct patrol/flyer/shield enemy behaviors + 1 multi-part articulated Boss with clear windup tells.
- **WebAudio**: Crisp jump whoosh, ring/pickup chime, sword slash/shot, metallic clang on armored foes, boss warning siren, and energetic MD FM-synth or GBA gothic/chiptune BGM.
