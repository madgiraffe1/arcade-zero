# 把 Arcade Zero 接到游戏里

## 先看一次片头

进入解压后的 `arcade-zero` 目录，运行下面的命令。打开终端显示的本地地址，在地址后加上 `/examples/boot.html`。点击画面播放，Esc 跳过，再按回车可重播。

```sh
npx --yes vite@6.4.6 --host 127.0.0.1 --open /examples/boot.html
```

[片头示例](../examples/boot.html) 只依赖随附的 TypeScript 模块。独立试听页在 [GitHub Releases](https://github.com/madgiraffe1/arcade-zero/releases/latest) 提供，下载 HTML 后可以离线打开。

## 新项目的目录

下文以游戏根目录为当前工作目录。项目级安装时，把完整 Skill 放到 `.agents/skills/arcade-zero/`。如果安装在别处，使用实际的 Skill 目录。已有 `kit/` 时先比较差异，按需复用，保留项目定制。

```sh
cp -R .agents/skills/arcade-zero/kit ./kit
```

```text
my-game/
├── index.html
├── src/main.ts
├── kit/
├── art/
├── assets.spec.json
└── public/assets/scenes/valley/
```

从 `src/main.ts` 引用 `../kit/`。复制后，协作者只需要游戏项目本身就能构建。原图和图集清单用于重打包，运行游戏时只加载打包产物。

```ts
import '../kit/ui/retro.css';
import { RetroSynth } from '../kit/audio/RetroSynth';
import { withArcadeZero } from '../kit/boot/ArcadeZero';

const audio = new RetroSynth();
const stage = document.querySelector<HTMLElement>('#stage')!;
const button = document.querySelector<HTMLButtonElement>('#start')!;
button.addEventListener('click', withArcadeZero(
  stage,
  () => audio.sfxEnabled ? audio.unlock() : null,
  startGame,
));
```

用自己的入口函数替换 `startGame`。将舞台设为 `position: relative`，保留原有开始按钮。背景音乐、关卡时钟和敌人更新在回调中启动。使用随附中文字体时，把 [字体许可](../kit/ui/font-licenses.txt) 一起放入发行包。

## 打包一张图

准备 `art/valley.png` 并把以下内容保存为 `assets.spec.json`。需要本机命令 `ffmpeg`、`ffprobe` 和 `cwebp`。

```json
{
  "outDir": "public/assets/scenes/valley",
  "manifest": { "title": "Valley" },
  "assets": [
    { "id": "sky", "src": "art/valley.png", "out": "sky.webp" }
  ]
}
```

```sh
node kit/pack/pack.mjs --spec=assets.spec.json
```

检查输出目录中的 `sky.webp` 和 `manifest.json`，再参考 [图集规则](art-prompts.md) 添加角色。先在真实画面里确认脚点、轮廓和碰撞，再扩展动作。最后按 [实机检查](visual-review.md) 走一遍开始、互动、暂停和重试。
