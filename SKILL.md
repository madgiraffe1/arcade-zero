---
name: arcade-zero
description: ARCADE ZERO · 零号机厅。用于制作、评估和打磨原创复古 2D / 2.5D 浏览器游戏。Build or review retro browser games with TypeScript and WebGL2. 覆盖街机、Mega Drive、GBA、土星和 HD-2D 风格，支持平台跳跃、横版动作、俯视冒险、战棋、射击、伪 3D 赛车、格斗和球场游戏。适用于像素美术、场景支撑、HUD、菜单、碰撞、逐帧动作、Web Audio 开机音与实机验收。
---

# ARCADE ZERO · 零号机厅 V4.2

先做一屏能玩的代表场面。玩家在默认画面里应能看清自己、下一步操作和结果。把参考画面、实际游戏截图、技术检查和美术判断分开。

## 开工

- 先确认交付范围。评估或提方案时先读现有实现、运行并看截图，保留原文件。获准改动后，优先在原项目做一个可验证的场景，保护已有玩法和存档。
- 每次选一个主机方向和一个玩法包。用户说“世嘉”时，结合画面判断 MD、土星 2D 或街机缩放，说明选择。不同关卡可换气氛，保持字形、像素密度和交互一致。
- 先说明本作自然规律和允许的例外。先画地形、建筑和连接，再布置路线与交互物。按 [场景关系](references/scene-support.md) 逐类明确物体靠什么支撑、连接到哪里、随谁运动。标题、远景和可玩场景沿用同一规律。
- 先看 [主机美术规范](references/platforms.md) 中对应的一节，再读下表的一份玩法文档。把经典作品当构图、动作和信息层级参考，制作独立角色、背景、标志与关卡。已有项目优先用用户提供的素材。

| 玩法 | 先验证的片段 | 文档 |
|---|---|---|
| 横版动作 | 走到前景遮挡后出招，敌我可辨 | [side-belt](references/archetypes/side-belt.md) |
| 惯性平台 | 加速、起跳和落点预判 | [platform-momentum](references/archetypes/platform-momentum.md) |
| 俯视冒险 | 门洞通行、檐下遮挡、对话 | [topdown-arpg](references/archetypes/topdown-arpg.md) |
| 战棋 | 选人、移动、预测、战斗、返回地图 | [tactical-srpg](references/archetypes/tactical-srpg.md) |
| 射击 | 密集弹幕中的判定点与预警 | [shmup-rail](references/archetypes/shmup-rail.md) |
| 伪 3D 赛车 | 起步、入弯、坡顶、出隧道 | [pseudo3d-road](references/archetypes/pseudo3d-road.md) |
| 格斗 | 待机、起手、命中、防御和收招 | [arena-2d](references/archetypes/arena-2d.md) |
| 球场 | 传接、腾空、入网、得分 | [court-25d](references/archetypes/court-25d.md) |

## 先定玩家需要看到的内容

- 针对普通游玩、最拥挤决策、短反馈、暂停四种状态，分别写下「玩家下一步动作 / 必须看见的对象 / 常驻读数 / 临时提示 / 可展开操作」。先在小窗画出主体的移动范围，再选信息位置。主机决定字形、色阶与节拍，玩法决定位置和优先级。
- 用 [界面规则与组件](references/game-ui.md) 组合这些角色。在没有游戏名、角色名、具体分辨率的情况下也应能解释每条布局规则。通用行为放入 `kit/ui`，游戏提供状态、投影、文案和操作。先用已有资产与预算，避免为每个游戏复制一份控件。
- 一份图集只用一个行列、朝向、锚点与时序定义。提示、打包与播放对照同一规格。新增素材前先看角色实机轮廓、动作覆盖和背景分层。调试功能保留入口，常规游玩只显示当下所需。
- 把正常截图和已知失败画面成对检查。改动前后保持输入、窗口、相机和可见信息一致。只优化实测有收益的工作，记录失败样本与未测路径，勿以更少的检查换速度。

## 制作顺序

1. **找实机依据**。找同平台、同玩法的游玩截图和操作菜单，记录来源、主体占高、留白、明暗、镜头与选中态。优先看用户素材和现有项目，缺参考时查公开的实机页面。缺少可靠参考就标明假设。用 [美术提示模板](references/art-prompts.md) 写出本作的构图约束。
2. **先做实机样板**。把一个环境、主角和对手、一组关键动作、正常 HUD 与选中态接到真实输入和渲染路径。读 [游戏界面](references/game-ui.md)、[环境](references/environment-art.md) 和 [动作](references/animation.md) 的相关部分。截图看正常状态、信息最多的状态和命中前后。先修支撑断开、读不清、像网页、站不稳、只有一张立绘在移动的问题。
3. **验证后再扩量**。沿用通过的比例、色阶、光向和帧脚点，扩角色、场景、关卡和标题。按画面问题分配生成次数和体积。把玩法和资产质量放在行数、调用次数之前。关卡节奏见 [关卡设计](references/commercial-polish-and-level-design.md)，声音与可选过场见 [音频](references/audio-and-cinema.md)。
4. **验收**。按 [实机检查](references/visual-review.md) 在常规与紧凑窗口跑真实操作、截图、对照，再修复和复查。明示哪些关卡和路径实际跑过。保留本地可运行产物。仅在用户要求时执行 [部署](references/qa-and-deploy.md) 或推送。

## 复用现有实现

- 用用户指定的游戏目录。以下命令的工作目录是游戏根目录，`src/` 和 `kit/` 同级。先读已有构建命令。新作可用 TypeScript 和 Vite，设置 `base: './'`。多款游戏可以用 `games/<slug>/` 分开存放。
- 本 Skill 的资源路径以本文件所在目录为准。把随附的 `kit/` 复制进游戏根目录，已有工具包就对比后复用。示例见 [接入说明](references/start.md)。让游戏离开本机的 Skill 安装目录后仍能构建。使用相对 URL 解析公共素材，例如 `new URL('./assets/scenes/valley/', window.location.href)`。
- 新作默认在首次确认开始时用 [零号机厅开机动画与电子音](references/audio-and-cinema.md) 包装原有开始动作。复用 `kit/boot/ArcadeZero.ts`，播完或跳过自动继续。片头只显示主标 **ARCADE ZERO** 和口号 **INSERT IDEA. PRESS START.**，不叠加中文副标题、按钮或操作提示。保留游戏自己的标题、美术和选项。重试、返回标题和关卡直达不重播。已有项目按用户指定范围接入。
- `kit/gfx/Hd2dRenderer.ts` 提供 WebGL2、实例批处理、相机、色调和可选 GPU 法线。默认保留原生 DPR，可传第 4 个参数锁定内部缓冲尺寸。`retroFilter` 只模拟显示器。动态光、泛光与 [X-RAY](references/lighting-and-xray.md) 按风格使用，调试入口留给 F9 或开发模式。
- `kit/ui/Hud.ts` 导入共享 `hud.css`，提供像素读数、投影保护区与模态菜单。`Selection.ts` 管理双轴选择或固定画板缩放。队伍与指令布局按需载入 `party.css`。已有点阵窗口沿用 `kit/ui/retro.css` 和 `MenuCursor.ts`。`kit/gfx/SpriteClip.ts` 播放图集姿势，`RigAnimator.ts` 的 `SpringRig` 只补次级运动。`kit/audio/RetroSynth.ts` 负责 WebAudio 与 MML。
- 写 `assets.spec.json`，从游戏目录执行 `node kit/pack/pack.mjs --spec=assets.spec.json`。检查原图、打包图和实机尺寸的透明边缘、切格、镜像和脚点。保留可复用源与字体许可。
- 自由移动场景对照 [碰撞](references/collision-and-physics.md) 使用 `kit/physics/CollisionWorld.ts` 或现有等效碰撞。检查墙体、开口、贴边滑动和出生点。战棋按格子通行规则验收，赛车按车道、坡面、路肩和车体检验。
- 有结构和落点的场景用 `kit/scene/Support.ts` 或等效检查验证实际关卡。故意移除一个支点确认能报错，恢复后再检查正常视角和运动极限帧。结构检查与实机看图都要通过。
- 对照战棋的 [移动指令](references/examples/gba-orders.png)、[战斗预测](references/examples/gba-forecast.png) 和 [近战接触](references/examples/gba-strike.png)。重点看每一步如何给玩家决策所需的对象让出空间。赛车把这块空间留给弯心和前车。
