# Archetype: `topdown-arpg` — GBA / MD Top-Down Action RPG & Dungeon Adventure

**Covers**: *The Legend of Zelda: The Minish Cap* (GBA), *Beyond Oasis / Story of Thor* (MD), *Crusader of Centy* (MD), *Golden Sun* (overworld/dungeon exploration), *Secret of Mana*, *Pokémon Emerald* (overworld + encounter hybrid).

---

## 1. 3/4 Oblique Top-Down Projection & Depth Sorting

Classic GBA/MD top-down games are NOT flat 90° bird's-eye blueprints — they use a lush **3/4 Oblique Perspective** where north-facing walls, tree trunks, houses, and character fronts remain fully visible:
- **Strict Y-Baseline Sorting (`renderOrder = Math.floor(entity.footY)`)**: Every character, enemy, tree trunk, chest, bush, pillar, and pot sorts dynamically by its **bottom-center ground foot Y** so the hero walks naturally in front of a tree trunk and behind its leafy canopy!
- **Dual-Layer Canopy & Overhead Occlusion**:
  - `Layer 0 (Ground Terrain)`: Painted 3/4 grass, cobblestone paths, animated water tiles, dungeon floor slabs + Tangent Normal Map (makes handheld lantern/torch/magic lighting look astonishing in dark dungeons!).
  - `Layer 1 (Lower Walls & Ground Decals)`: Floor switches, cracked tiles, carpets, pits, stairs, shadows.
  - `Layer 2 (Y-Sorted World Actors & Solid Props)`: Hero, NPCs, enemies, chests, bushes, pushable statues, lower trunks/walls.
  - `Layer 3 (Overhead Canopies, Archways & Roof Tops)`: Always renders ABOVE actors (`renderOrder > maxY`) so walking under a bridge, archway, or tree canopy creates rich GBA depth.
  - `Layer 4 (Ambient Fog / Sunbeams / Torch Glow Particles)`.

---

## 2. Signature Top-Down Movement & Interaction Physics

### The Zelda "Corner-Sliding" Secret (Crucial Feel!)
Nothing feels worse in a top-down game than snagging on a doorway corner by 2 pixels!
- Use a **smaller foot-only collider** (bottom 45% of sprite height, 70% of width) instead of full head-to-toe AABB so the character's head overlaps walls naturally in 3/4 view.
- **Auto Corner-Nudge**: When moving horizontally/vertically into a solid tile corner where only one side sensor is blocked (`<= 35%` overlap), smoothly nudge the actor laterally around the corner so navigating doorways and narrow dungeon corridors feels buttery smooth!

### Real-Time Combat & Context Tools (`A` / `B` Slots)
- **4-Direction / 8-Direction Movement** with crisp 4-way facing (`Down`, `Up`, `Left`, `Right` — flip `Right` for `Left` cleanly to cut sprite count by 25%!).
- **Primary Weapon (`J` / `Z` / `A`)**: Fast sweeping 120° arc sword slash (hits grass/pots/switches AND enemies with `50ms` hit-stop + directional knockback + brief white hit-flash!) OR charge spin-attack when held!
- **Context Action / Dodge Roll (`Space` / `K`)**: Talk to NPCs, open treasure chests, lift/throw pots, pull levers when facing an interactable; otherwise perform a speedy invulnerable **Minish-Cap Dodge Roll**!
- **Equipable Tool Slot (`L` / `X` / `B`)**: Switch between **Boomerang** (stuns enemies & grabs distant items), **Bomb** (blasts cracked dungeon walls & boss armor), **Lantern / Fire Rod** (ignites braziers to unlock doors & casts real WebGL point light!), or **Shield** (deflects projectiles).

---

## 3. Dungeon & Overworld Level Design

- **Room-Transition Camera**: Smooth classic `320ms` Zelda pan between rooms (or seamless scrolling overworld zones with crisp doorway transitions into indoor dungeons!).
- **Lock-and-Key Puzzle Loop**:
  1. Explore hub room -> spot locked Boss Door + unreachable chest across a chasm/gate.
  2. Enter side wings -> solve tactile environmental puzzles (step on floor switches, push block onto rune, light 4 torches in time, defeat locked-room ambush squad) -> earn **Small Keys** & the **Dungeon Tool**.
  3. Use the new Dungeon Tool to open shortcuts and expose the **Dungeon Boss's** vulnerability (e.g., bomb cracked shell -> slash glowing core!).
- **Interactive Destructible Environment**: Cuttable grass, smashable ceramic pots, pushable stone blocks, treasure chests with dramatic 1.2s fanfare item-hold animation!

---

## 4. Authentic Commercial HUD & Asset Contract

- **Pure ARPG HUD (Zero Demo Chrome!)**:
  - Top-left: **Heart Containers** (full / half / empty ruby hearts) + compact Magic/Stamina meter.
  - Top-right: **`A` / `B` Circular Item Slot Badges** (showing current sword/tool icon + context action label like `ROLL` / `OPEN` / `TALK`).
  - Bottom-left: Rupee/Gold gem counter + Small Key icon (in dungeons).
  - Bottom-right: Compact translucent Dungeon/Overworld Minimap (only when exploring).
- **Asset Contract**:
  - **Hero 3-Facing Sheets** (`Down / Up / Right`, mirror Right -> Left): Idle, Walk (4f), Sword Slash (3f), Roll/Carry (3f) — strict bottom-center foot anchor + zero bottom pad!
  - **3/4 Tileable Ground + Wall Atlas**: Grass/stone floor, raised 3/4 north wall with bevel, destructible bush/pot, chest (closed/open), floor switch, torch brazier (emissive flame!), dungeon door (open/locked/boss).
  - **Enemies (4 archetypes)**: Slime/Chuchu (hopper), Skeleton/Moblin (patrol + spear/arrow), Armored Darknut (front-shield, flankable), and Multi-Phase Dungeon Boss!
  - **WebAudio**: Sword swish, grass snip, pot shatter, chest discovery arpeggio, secret-solved chime, heart-low beep, and heroic GBA adventure / mysterious dungeon BGM.
