# 游戏界面与操作

## 先画信息区

按实际窗口截一张无界面的游玩图。圈出常驻区、当前决策区、禁止遮挡区。只给当前决策上色。危险、敌我、可用、选中用形状或字形补充颜色。把系统选项、调试入口、整段教程移出场内。

| 玩法 | 常驻 | 按需显示 | 留给玩家的视线 |
|---|---|---|---|
| 横版动作、平台 | 生命、当前资源 | 拾取、首领入场、连击 | 头顶、落点、前方两步 |
| 冒险、战棋 | 回合或生命与物品 | 地形、单位、对话、指令 | 当前位置、门口、移动终点 |
| 格斗、球场 | 双方、时间、比分 | 招式、犯规、得分 | 交锋点、球与球门 |
| 射击、赛车 | 残机或名次与时间 | 连锁、分段、换挡 | 弹道、车尾、弯心和消失点 |

## 用角色组合界面

先确定游戏容器边界，在同一层排版。菜单多用少量有边界的窗口，常驻计分优先直接描边，读数与计量条可以并排。只选一个最大的读数。对称对抗让双方共享中轴时间，单人竞速把速度移到不占前方路线的角落。队伍多时按可用宽高改变行列，保留当前人、数值和选中提示。场面越忙越要留出连续的空白。

| 状态 | 可复用形式 | 切换条件 |
|---|---|---|
| 常驻 | `hud-readout` 大数和单位、`hud-track segmented` 分段量表、`hud-clock` 时限 | 只在数据变化时刷新，保持数位宽度 |
| 临时 | `hud-flash hud-ink` 短反馈、`hud-caption` 副文 | 事件结束即退场，避免覆盖操作点 |
| 决策 | `hud-window` 内的 `hud-action` 与 `hud-options` | 选中、禁用、返回都可见，按当前角色更新 |
| 系统 | `competitionMenu` 或自有 `hud-modal` 配合 `modalCursor` | 暂停时接管输入，所有离开路径都释放游标 |

从游戏入口导入 `kit/ui/Hud.ts` 中实际需要的函数。它带入 `hud.css`，无需下载字体或创建画布。舞台最外层使用 `data-hud`，可取 `arcade`、`stadium`、`action`、`adventure` 或自定。配色由 `--ink`、`--paper`、`--gold`、`--cool`、`--hot`、`--panel` 和 `--trim` 控制。布局规则与配色独立。容器要有明确宽高，`--u` 依据短边缩放。`data-anchor` 取 top 或 bottom，可带 -left / -right。位置冲突时先重排或移走低频信息，保留全部操作和状态。角落并不天然安全。

```html
<div data-hud="arcade" style="position:absolute;inset:0">
  <div data-anchor="top-left" data-arcade-hud class="hud-stack">
    <div class="hud-readout hud-ink"><span class="hud-label">1P</span><strong id="points"></strong></div>
    <div class="hud-track segmented" style="width:10em"><i id="energy"></i></div>
  </div>
</div>
```

`setDigits(points, String(score).padStart(6, '0'))` 接受数字和时钟。量表宽度以当前值占最大值的比例计算。对话、标题和中文指令使用可编辑的文本。仅在已具备点阵字体或有明确预算时使用下方字体方案。

## 选择界面和可变长度队伍

- `kit/ui/Selection.ts` 提供 `selectionKeys(root, cancel)`。引入同目录的 `selection.css`，先确定两条选择轴，左右切换 `.pick-option.selected`，上下切换 `[data-st].active`，确认触发唯一的 `.pick-confirm`。点击与键盘复用相同选择事件，离开时清除 `root.onkeydown`。只有单一等待操作的标题页可直接聚焦开始按钮。
- 已有整体绘制的选择屏可用 `fitSelection(board)`，随容器尺寸变化等比缩小，卸载时调用返回的清理函数。确保最上方标题和最下方确认按钮都在视口里。小屏文字不足时改用分行或分页。
- `kit/ui/party.css` 的 `hud-party` 通过 `--cols` 改变列数。每项含 `hud-face` 和数值组。探索时可以横排，战斗中按角色队形把队伍放在空白角，选中项同时改变明暗和字色。用 `hud-command` 和 `hud-actions` 容纳短指令，长说明按选择展开。
- 高频操作直接绑定按键，低频工具用 `details.hud-drawer` 和可见的 `summary`。覆盖层收起后点击不应被遮挡，复查快捷键和指针仍能调用所有操作。

## 主体与状态验收

- 输入已绑定且首屏已呈现时，给可见状态设置 `data-arcade-ready`。每个独立面板标一次 `data-arcade-hud`；给需要检查文本溢出的定宽区域标 `data-hud-fit`。模态用 `role="dialog" aria-modal="true"`，检查其内部窗口。
- 静态路线可用 `data-arcade-focus` 定位。动态主体用 `trackFocus(layer, () => boxes)`，每个元素是 `{id,x,y,width,height}`，按视窗 CSS 像素给出。用当前相机投影的脸、脚、落点或球的位置，容器有偏移时加上它。函数只在验收时调用，不增加每帧布局读取。
- 先用已知会遮挡的位置验证能报错，再做实机正例。检查时间变成两位、比分改变、长中文、关键技能、暂停返回和调试开关。对比原始画面和动起来的实际输入，禁止用隐藏功能换通过。

## 共用窗口

从游戏 `src/main.ts` 引入 `../kit/ui/retro.css` 和同目录的 `MenuCursor.ts`。给舞台指定 `data-machine`，取值见 [平台](platforms.md)。在固定比例容器内相对定位画布和 UI。全屏和小窗按同一比例缩放，指针按画布的实际边界换算。每个游戏单独决定面板位置。

```html
<div data-machine="gba">
  <section class="retro-window retro-menu" data-arcade-hud id="orders">
    <button disabled>补给</button>
    <button>移动</button>
    <button>待机</button>
  </section>
</div>
```

```ts
const cursor = new MenuCursor()
cursor.open(document.getElementById('orders')!)
window.addEventListener('keydown', event => {
  if (cursor.handle(event, returnToMap, tick)) return
  handleWorldInput(event)
})
// 在 returnToMap 中先调用 cursor.open()，再让地图接管输入
```

- `retro-window` 的 GBA 皮肤通过 `frame.svg` 九宫格拉伸。设置 `--px` 控制边框像素，`--panel`、`--ink`、`--paper`、`--accent` 和 `--edge` 控制色阶。MD 用细硬边，街机用厚实底边，土星用双线金属边。为各玩法重排布局，避免同一排卡片换色。
- `retro-digits` 和默认中文用 Fusion Pixel 12px。常规尺度优先试 12、24、36 像素。数值右对齐，留足最大值宽度。检查汉字、标点、百分号和最宽名字。字体来自 [Fusion Pixel](https://github.com/TakWolf/fusion-pixel-font/releases/tag/2026.11.10)，发行时将 `kit/ui/font-licenses.txt` 随字体带入包，示例见战棋的 `vite.config.ts`。
- `retro-portrait` 接方形头像背景，指定宽度和对应图集定位。`retro-meter` 内放一个按百分比定宽的子元素，`--fill` 指定颜色。保留数值和空槽。`retro-dialogue` 配头像、说话人和两行短句。`retro-forecast` 依次放敌方、对比标记、我方。`retro-tally` 按两列排结果，主要操作单列在下面。
- `retro-menu` 包围按钮。DOM 顺序即方向键顺序，原生 `disabled` 跳过禁用行。打开或重建菜单后调用 `cursor.open(root, preferredButton)`，方向键或 WASD 循环，Z、Enter、空格确认，X、退格返回。指针和键盘共享游标。进入子菜单或暂停时保存选择，返回恢复焦点，关闭时释放输入。说明栏采用玩家真实可用的按键。
- 以正常、禁用、高亮、按下、取消五个状态预览窗口。测试鼠标、纯键盘与混用，长按确认不能跨两屏。动效字号和点阵都需要实机截图检验。

## 战棋样板

本仓库 960×540 的实际渲染截图，仅供观察相应状态的构图，独立演示入口的数值可能不同。先看对应的一张，再画新游戏自己的窗口。

- [移动后的指令](examples/gba-orders.png)　选中格与黄条游标同时可见，禁用行保留原因。看指令框与单位的距离。
- [预测](examples/gba-forecast.png)　短时占据中间区域，敌我数据逐行对齐，确认与返回都可达。
- [近战接触](examples/gba-strike.png)　状态栏留在两端，镜头把交锋带到中央，对话在脚点下方。

指令框从光标两边选空位，为状态栏留边并减少被覆盖的单位。靠边时移动状态栏，预测时隐藏下层 HUD。信息过长先缩短文案、分页或改变布局。预测值取自结算所用的规则。战斗演出可跳过，关闭演出后数值和回图状态一致。

## 界面验收

为互不包含的面板添加 `data-arcade-hud`，为光标、主角或操作区建立可随对象移动的空定位元素 `data-arcade-focus`。它可以透明无背景，保留布局和可见性，禁用指针事件。预测等有意覆盖全屏的状态应隐藏失效的底层标记。没有标记的画布主体需要人工看图或指定保护区。
