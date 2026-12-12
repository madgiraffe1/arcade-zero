# Archetype: `tactical-srpg` — GBA / MD Turn-Based Tactical Strategy RPG

**Covers**: *Fire Emblem: The Blazing Blade / The Sacred Stones* (GBA), *Shining Force II* (MD), *Advance Wars* (GBA), *Final Fantasy Tactics Advance* (GBA).

---

## 1. Dual-Stage Presentation (Our Signature WebGL Showcase!)

The magic of GBA *Fire Emblem* and MD *Shining Force* is the seamless snap between **Two Distinct Visual Stages**:
1. **Stage A · Tactical Grid Map** (crisp top-down orthogonal or 2:1 isometric tile battlefield):
   - Full tilemap rendered with painted terrain (plains, forests, fortresses, bridges, mountains, rivers, villages) + subtle Tangent Normal Map directional sunlight + animated tile water/banners.
   - Crisp animated chibi/map-sprite units with faction badges (Blue = Player, Red = Enemy, Green = Ally), subtle idle bounce, HP micro-bars, and **color-coded BFS range overlays** (translucent cerulean Blue = Move Range, Crimson Red = Attack Range, Emerald Green = Heal/Support Range).
2. **Stage B · Dramatic 2.5D Side-View Battle Cut-In** (triggered on Attack / Counter / Heal!):
   - Screen wipes smoothly into a lush **2.5D Normal-Lit Duel Diorama** matching the exact tile terrain (`Forest`, `Bridge`, `Castle Gate`, `Mountain Pass`)!
   - Full-size expressive combat sprites square off left vs. right with real-time dynamic lighting, weapon trail slashes, **critical-hit cut-in flash + freeze-frame + screen shake**, floating damage numbers, HP bar drain, and XP bar fill-up!
   - *(Allow players to toggle "Quick Map Animations" in the Pause menu if they want faster turns!)*

---

## 2. Deterministic Tactical State Machine & Combat Math

### Turn State Machine
`CHAPTER_INTRO -> PLAYER_PHASE_BANNER -> CURSOR_FREE -> UNIT_SELECTED (BFS Ranges) -> MOVE_ANIMATING -> ACTION_MENU (Attack / Magic / Item / Wait) -> TARGET_PREVIEW (Forecast Panel) -> BATTLE_CUTIN -> CHECK_END_TURN -> ENEMY_PHASE_BANNER -> AI_TURN_LOOP -> VICTORY / DEFEAT`

### Core Tactical Algorithms
- **Weighted BFS Movement & Danger Zone**:
  - Terrain movement costs per unit class (Infantry: `Plain=1, Forest=2, Mountain=3, Water=∞`; Cavalry: `Plain=1, Forest=3, Mountain=∞`; Flier: `All=1`).
  - Enemy tiles block movement; ally tiles can be passed through (not stopped on).
  - Support toggling a single-button **Enemy Danger Zone** overlay showing all tiles currently reachable by enemy attacks.
- **Classic Weapon Triangle & Terrain Modifiers**:
  - **Weapon Triangle**: `Sword > Axe > Lance > Sword` (`±15% HIT`, `±1..2 DMG`), `Anima > Light > Dark > Anima` magic triangle, `Bow` effective `2×` vs. Fliers (`range 2`).
  - **Terrain Bonuses**: Forest (`+1 DEF, +20% AVO`), Fortress/Throne (`+2 DEF, +30% AVO, +10% HP regen/turn`), Bridge/Plain (`0`).
- **Transparent Combat Forecast Before Confirming**:
  - Always display clean side-by-side preview before committing an attack:
    - Unit Name, Weapon + green/red Triangle Arrow, Current `HP -> Predicted HP`, `DMG` (with `×2` badge if `Speed >= EnemySpeed + 4`!), `HIT%`, and `CRIT%`.
  - Use **2-RN True-Hit** (`avg(rand(), rand()) < hitRate`) just like GBA *Fire Emblem* so 85%+ hits feel reliably accurate and 20% enemy hits miss cleanly!
- **Tactical Enemy AI**:
  - Assign clear AI archetypes per enemy unit: `Aggressive` (pursue nearest), `Guard` (attack only if target enters range), `Boss` (hold throne/gate, counter at 1–2 range), `Thief` (target village/chest).

---

## 3. Chapter Design & Authentic Commercial HUD

- **Example tactical scenarios**:
  - **Ch.1 Skirmish**: Teach weapon triangle & forest cover on a compact `12×10` map with a mini-boss at the bridge.
  - **Ch.2 Siege / Rescue**: Defend a fortress chokepoint OR reach a village before bandits burn it + recruit an ally unit!
  - **Ch.3 Castle Assault**: Multi-pronged advance with archers behind walls, mage reinforcements, and a Throne Boss.
- **Pure Tactical HUD (Zero Demo Chrome!)**:
  - Top-left: Compact **Unit Mini-Card** when hovering a unit (Portrait, Name, Class, Lv, HP bar, Weapon icon).
  - Bottom-right: **Terrain Info Box** (Terrain name, `DEF`, `AVO`).
  - Top-center: Clean **Turn Counter & Objective Badge** (e.g., `TURN 3 · SEIZE THRONE` or `ROUT ENEMY 4/7`).
  - Center-screen sweeping ribbons on phase change (`PLAYER PHASE` / `ENEMY PHASE`) and `LEVEL UP!` stat-gain chime window.

---

## 4. Asset Contract
- **Map Units**: Compact crisp map-icon sprites per class (`Lord/Knight`, `Axe Fighter`, `Pegasus/Wyvern`, `Archer`, `Mage`, `Healer`, `Boss General`) — or for **GBA Super Robot Wars (机战)** style: `4×2` chunky 2-head-tall **SD Chibi Mecha Map Icons** + `2×2` high-detail **Full Battle-View Mechas** (Player sheet facing LEFT for Right slot; Enemy sheet facing RIGHT for Left slot — authentic Banpresto Right-vs-Left layout!) + `3×2` **Anime Pilot Bust Portraits** (reused both for dialogue cards AND undistorted `1:1` fixed-pixel-scale Eye-Flash Cut-In banners!).
- **Battle poses**. Allocate at least one original key sequence to the lead unit. See [animation](../animation.md). Have the background move more slowly than actors. Keep the contact pose and HP change readable without speed lines.
- **Micro HP bars**. Queue a dark track first and the fill immediately after using `Hd2dRenderer.queueSprite`. Keep a one-pixel outline and use a separate team marker. See [game UI](../game-ui.md) for menu placement, keyboard input, forecasting and edge tests.
- **WebAudio**: Crisp wooden/metallic cursor tick, confirm chime, marching/thruster steps, beam/saber/spell clash, dramatic cut-in sting, multi-burst Banpresto explosions, ascending Level-Up fanfare, and stirring GBA brass/chiptune map & battle BGM.
