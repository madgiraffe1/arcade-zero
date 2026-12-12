# 游戏内样板与图集提示词

先找实机画面。看一张正常游玩、一张高信息量界面和一组连续动作，记录来源和能复用的比例。优先用项目素材和用户参考。只研究构图与节奏，生成原创设计。确定平台、主体占高、轮廓、调色、光向、脚点和界面留白后再做图。

## 首屏顺序

1. 画可玩区域与禁遮挡区域。先做一小段实际场景、一个主角和一位对手。可沿用已有素材。先接进引擎，放入真实 HUD 与输入。
2. 让主角完成一次有结果的动作。确认脚点、标尺、受力和反馈。按 [实机检查](visual-review.md) 判断待机、选择、动作接触与回收。把通过的实机图和关键帧作为后续参考。
3. 先补短板，再扩阵容、关卡与封面。生成次数按角色动作与场景差异分配。独立盔甲和剪影比多塞几个角色重要。可以用现有图片、手绘素材或工作区可用的绘图工具。UI 字体、格线、窗口边框、计量条与数据由游戏绘制。

## 可替换模板

- **结构与接点**　按 [场景关系](scene-support.md) 明确「物体」的「承托面 / 固定端 / 动力来源」及可见的「连接构件」。单独出图时保留能拼接的端部。标出图块有效踏面、支点和透明留边。组装时按同一标尺复核。

- **环境**　原创「地名」，「年代和主机方向」的「玩法」实际游玩背景。以「画幅」显示，人物高约「比例」，脚线 y=「数值」。视角「描述」，光从「方向」来。远景是低反差的「地标」，中景简化成「材料与色阶」。为「移动线路」和「HUD 位置」留干净的明暗区。无人物、文字、边框。指定需要循环的边和需要拆出的前景物体。
- **动作图集**　沿用已定的原创角色与服装，用「格数」个等大格画「动作」。逐格写支撑脚、重心、肩胯、手臂和视线变化。保持头部大小、光向、朝向一致，轮廓完整，四边有间距，透明背景，无文字、地面、投影或跨格光效。
- **战棋例**　先做沿海桥面、桥两头的敌我单位、选中格与可撤回的行动指令。检查被选单位与相邻敌人可见。再做主角的蓄力、冲刺、接触、收招。
- **赛车例**　先做一段能转弯的路、低反差远景、同轴距的直行与转向车身。弯心与车尾都要留空。进入弯道截图后再扩其他车、天气与选车画面。

## 1. Preparing a sheet

1. **Chroma-Key Color Choice**: Prefer native transparency. When using a key, specify a single flat unlit background (`solid pure chroma green #00FF00` OR `solid pure chroma magenta #FF00FF`).
   - Use **Magenta (`#FF00FF`)** whenever the subject has green skin, green armor, olive helmets, foliage, or cyan-green glass!
   - Use **Green (`#00FF00`)** whenever the subject is pink, red, magenta, or purple!
   - Explicitly add: *"NO ground shadow, NO gradient background, NO drop shadow, crisp dark cartoon ink outline around the entire silhouette."*
2. **Never Bake UI Text**: Explicitly forbid text, logos, watermarks, HP bars, or speech bubbles inside generated art. Render all text crisply via HTML/Canvas overlays.
3. **Consistent Style Anchor**: Reuse the exact same art-style phrase across every prompt in a game (e.g., *"classic 1990s Neo-Geo SNK hand-drawn arcade pixel-illustrated comic art, bold black ink outlines, chunky expressive proportions, cel-shaded highlights"*).
4. **Dedicated Idle Pose**: NEVER skip an explicit **standing still / breathing Idle** row. A character running in place when stopped looks broken.

---

## 2. Multi-Layer Parallax & Horizon Locking

All layers of a stage MUST obey a single locked normalized vertical `horizonY` (typically `0.70–0.74` for side-scrollers, `0.48–0.54` for pseudo-3D racers):

- **Layer 0 (Far Sky / Ocean / Horizon)**:
  - Full-bleed horizontal panorama (`16:9` or `2:1`).
  - Specify *"horizontally tileable / symmetrical left-right edges, matching sky color and horizon height on left and right borders"*.
  - Keep contrast soft so foreground actors remain effortlessly readable.
- **Layer 1 (Midground Landmarks / Buildings / Stadium Stands)**:
  - Chroma-key background.
  - **Anti-Floating Law**: Explicitly require *"all buildings, pillars, sandbags, and walls sit firmly on a straight flat bottom ground baseline at the exact bottom edge of the frame; zero floating objects"*.
- **Layer 2 (Foreground Occlusion Props — Streetlamps, Railings, Trees, Ad Boards)**:
  - Chroma-key background; sparse vertical silhouettes (60%+ transparent negative space) so Layer 1 remains clearly visible behind them.
- **Layer 3 (Road / Turf / Court Floor)**:
  - Perspective sidewalk/curb/asphalt or turf strip occupying the bottom zone (`y = horizonY..1.0`), seamless left-right tiling, rich surface texture (cobblestones, wet puddles, painted lane markings, grass stripes) so real-time Normal Map specular highlights pop!

---

## 3. Character & Action Sprite Sheets

- Choose the layout and facing from the playable view. Record columns × rows, cell order, facing, scale, ground anchor, margins and per-pose timing once. Use those values in the prompt, packing job and clip. Mirror only when handedness and asymmetric details permit it.
- Use a strip for narrow poses or a rectangle for wide silhouettes. Leave space around each pose. Preserve the scale and support foot, allow the head to move with weight transfer. Check alpha sheets as well as keyed sheets after packing.
- **Recommended Action Rows**:
  - `side-belt`: Row 0 Idle (4f) · Row 1 Run (4f) · Row 2 Ground Vehicle (4f) · Row 3 Aircraft (4f) · Row 4 Upward 45°/90° Aim & Fire (4f).
  - `court-25d`: Row 0 Idle/Ready · Row 1 Sprint Dribble · Row 2 Kick/Pass/Shoot · Row 3 Tackle/Slide/Dunk · Row 4 Shocked/Blown-Away/KO Chibi Faces.
  - `arena-2d`: Row 0 Stance Idle · Row 1 Walk/Crouch · Row 2 Light/Heavy Punch & Kick · Row 3 Block/Hurt/Knockdown · Row 4 Special/Super Move.

---

## 4. Empty Unmanned Vehicles vs. Piloted Vehicles

If players can enter/exit parked vehicles on the map, **NEVER reuse the piloted vehicle sprite as a parked vehicle**:
- Generate a dedicated **Empty Vehicle Sheet** with prompt language:
  - *"100% EMPTY UNMANNED parked vehicle, ZERO driver, ZERO character inside, hatch/lid popped wide open showing dark empty interior seat / clear empty glass canopy."*
- Inspect transparent canopies against the actual stage. Prefer an alpha sheet if the key color also appears inside the glass.

---

## 5. Multi-Angle Racing Cars & Roadside Props (`pseudo3d-road`)

- **Player Car Rear-Chase Banking Sheet (1 row × 5 or 7 frames)**:
  - Prompt: *"Rear three-quarter chase-camera view of a stylized arcade sports car in 5 distinct steering angles arranged horizontally with wide chroma-key gaps: [1] sharp left drift with counter-steered front wheels and glowing brake lights, [2] gentle left turn, [3] dead-center straight rear view, [4] gentle right turn, [5] sharp right drift. Identical wheelbase scale, crisp black outlines, bold tail-lights and dual exhausts."*
  - Optional Row 2: **Uphill / Crest Rear View** (showing lower rear diffuser/exhaust) + **Turbo Boost Flame State**.
- **Roadside Sprites (`props_roadside`)**:
  - Generate crisp isolated props on chroma-key: palm trees / pine trees, neon highway billboards, red-white chevron curve arrows, glowing streetlamp poles, tunnel entrance portal arches, checkered finish gantry, cheering crowd banners.
- **Rival / Traffic Cars**:
  - Generate 3–4 distinct rear-chase silhouettes (sedan, rival supercar, van/truck, boss hypercar) with bright tail-lights so emissive extraction makes night racing electric!

---

## 6. Sports Chibi Expressions & Depth-Split Arena Props (`court-25d`)

- **Depth-Split Structures**: Never draw a soccer goal or basketball hoop as a single flat sprite if players/balls pass inside it!
  - Generate or split into **Back Layer** (back net / backboard behind players) and **Front Layer** (front post / crossbar / front rim in front of players).
- **Super-Shot Projectiles**: Generate a dedicated 4-frame spinning/morphing **Super Ball Sheet** (e.g., flaming meteor soccer ball, banana-boomerang ball, lightning basketball) on black or chroma background so real-time point lights can ride right on the ball!

---

## 7. Packing and inspection

- Use `kit/pack/pack.mjs` with `assets.spec.json`. Set `grid.cols`, `grid.rows`, `cellW`, `cellH` and `bottomPad` inside `grid` for independently fitted subjects. Use `rowSplits` or `colSplits` for uneven source divisions. For poses drawn to a common scale, preserve the full grid by setting sheet width and height without refitting every cell. Record frame offsets separately.
- Omit `chroma` for native alpha. For keyed subjects, inspect gaps, glass, metal and bright rims against both dark and light backgrounds before enabling `globalDespill`. Inspect the packed WebP for ground alignment, clipped tips, adjacent-cell pixels, seams and color loss.
- Request a GPU normal at texture load only if the selected visual direction benefits. Do not generate or ship offline normals. Check bright paint separately from emissive areas and reduce local bloom when they merge.
- For optional title or ending art, reuse the tested scene palette and silhouette. Keep captions editable. A single illustration may serve as a static title. An animated sequence needs separate poses and a camera plan.
