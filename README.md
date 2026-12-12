<p align="center">
  <img src="docs/media/zero.webp" alt="ARCADE ZERO · 零号机厅" width="100%">
</p>

<p align="center"><strong>INSERT IDEA. PRESS START.</strong></p>
<p align="center">给编程智能体的复古游戏制作 Skill，用 TypeScript、WebGL2 和 Web Audio 做能在浏览器里玩的 2D / 2.5D 游戏。</p>
<p align="center">
  <a href="https://github.com/madgiraffe1/arcade-zero/releases/latest/download/arcade-zero.zip"><strong>下载 Skill</strong></a>　·　
  <a href="https://github.com/madgiraffe1/arcade-zero/releases/latest/download/arcade-zero.html">试听开机动画</a>　·　
  <a href="SKILL.md">制作指南</a>　·　
  <a href="README.en.md">English</a>
</p>

## 先看实机

<table>
  <tr>
    <td width="50%"><img src="docs/media/valley.webp" alt="少年武者经过有木柱支撑的栈桥，向浮岛跳跃"><br><b>云阶奇谭 · 横版跳跃</b><br>木桥落在桥墩上，浮岛有自己的悬浮规则。</td>
    <td width="50%"><img src="docs/media/road.webp" alt="海滨公路赛车，车速显示在画面右下角"><br><b>Neon Drift ’89 · 伪 3D 赛车</b><br>速度表退到路肩，留出前车和弯心。</td>
  </tr>
  <tr>
    <td><img src="references/examples/gba-orders.png" alt="战棋机体旁边的移动指令菜单"><br><b>机战新纪元 · 移动指令</b><br>选单靠近当前机体，给选中格留出空间。</td>
    <td><img src="references/examples/gba-strike.png" alt="两台机甲在城市上空交锋"><br><b>机战新纪元 · 近战演出</b><br>读数留在两端，中央呈现接触和击退。</td>
  </tr>
</table>

这些画面来自用工具包开发的游戏。仓库提供制作方法、共享代码和实机参考图，完整游戏工程单独维护。

## 安装

在游戏项目的根目录执行以下命令，或将 [发行包](https://github.com/madgiraffe1/arcade-zero/releases/latest) 解压到同一位置。

```sh
git clone --depth 1 https://github.com/madgiraffe1/arcade-zero.git .agents/skills/arcade-zero
```

确认 `.agents/skills/arcade-zero/SKILL.md` 存在。客户端使用其他 Skill 目录时，保留整个 `arcade-zero` 文件夹。也可以让编程智能体直接阅读 [SKILL.md](SKILL.md)。

## 第一次开机

把下面这段话交给智能体。先做一个可以反复玩的房间，能更快看出跳跃手感和界面有没有问题。

> 用 $arcade-zero 做一款原创 GBA 风格的横版冒险。主角是一名送信员，要在落日之前穿过山谷。先做一屏，让我能跳上升降台、通过栈桥、把信交给守塔人。桥要有支点，云台可以漂浮。掉下去能立刻重试。请实际跑一遍，在宽屏和小窗分别检查落脚点与 HUD。

想先看代码，可以从 [独立接入示例](references/start.md) 开始。美术可使用已有图片、手绘素材或工作区可用的绘图工具。

## 选一台机器，选一种玩法

[主机美术指南](references/platforms.md) 覆盖街机、Mega Drive、GBA、土星和 HD-2D。先定画面的比例、色阶与字形，再选玩法，决定镜头、操作和信息布局。

| 动作与探索 | 竞技与策略 |
| --- | --- |
| [横版动作](references/archetypes/side-belt.md) · 前后景遮挡 | [格斗](references/archetypes/arena-2d.md) · 出招与收招 |
| [惯性平台](references/archetypes/platform-momentum.md) · 起跳和落点 | [球场](references/archetypes/court-25d.md) · 传接与射门 |
| [俯视冒险](references/archetypes/topdown-arpg.md) · 进门与对话 | [战棋](references/archetypes/tactical-srpg.md) · 选人和预测 |
| [射击](references/archetypes/shmup-rail.md) · 弹幕和判定点 | [伪 3D 赛车](references/archetypes/pseudo3d-road.md) · 坡度与过弯 |

## 工具箱

- **画面与动作**　[WebGL2 渲染器](kit/gfx/Hd2dRenderer.ts) 提供批量绘制、法线和光照。[动作指南](references/animation.md) 说明如何把关键帧对准命中时刻。
- **界面与声音**　[HUD 和点阵菜单](references/game-ui.md) 让读数避开主体。[开机动画](references/audio-and-cinema.md) 用 Canvas 和 Web Audio 实时绘制和发声，支持静音、跳过与减少动态效果。
- **关卡与物理**　[场景支撑](references/scene-support.md) 检查桥面、吊挂物和移动载体。[碰撞指南](references/collision-and-physics.md) 处理高速移动、边界和出生点。
- **素材与验收**　[图集打包](kit/pack/pack.mjs) 使用 FFmpeg、ffprobe 和 cwebp。[实机检查](references/visual-review.md) 支持手动复查，自动截图需要 ego-browser。

[版本记录](CHANGELOG.md) · [开发与验证](CONTRIBUTING.md) · [字体许可](kit/ui/font-licenses.txt)
