# Multi-Genre WebAudio Synthesizer & 60fps Cinema Spec

## ARCADE ZERO · 零号机厅

新作默认沿用 [厂牌片头](../kit/boot/ArcadeZero.ts)。一枚四角星代币翻转落入 ZERO 的尾字，五音动机在落位时展开成和弦。画面和声音共用 [落点与总长](../kit/boot/Chime.ts)，[英文主标与口号](../kit/boot/Logo.ts) 由路径绘制。主标 **ARCADE ZERO** 保持原位，下方的口号由冰蓝色的 **INSERT IDEA.** 和金黄色的 **PRESS START.** 两部分组成。运行时无需下载视频、字体或录音。

把现有开始动作包一次，使用有定位的舞台容器。以下写法适用于 `src/main.ts` 和 `RetroSynth`。在初始化时绑定，键盘和指针共用这个入口。

```ts
import { withArcadeZero } from '../kit/boot/ArcadeZero';

const begin = withArcadeZero(
  stage,
  () => audio.sfxEnabled ? audio.unlock() : null,
  () => game.startNewRun(),
);
startButton.addEventListener('click', begin);
```

- 在玩家确认时同步解锁现有 AudioContext。其他音频实现传回已解锁的上下文，静音时返回 `null`。开始回调负责进入原有流程和启动背景音乐，把倒计时、敌人更新和按键处理留到这一刻。
- 保留标题选择。片头持续 2.2 秒，按 Enter、空格、Z、Esc 或点击可跳过。启用减少动态效果时展示静态标志。重开、读档和调试直达沿用原路径。[独立试听页](../examples/boot.html) 使用与游戏相同的两行字标，画面中不显示按钮或操作说明。点击画面或按回车、空格即可有声播放或重播。
- 验收时按正常入口看完并听一遍，再刷新验证跳过。确认跳过后没有残音，Esc 不会同时打开暂停，返回标题后再开始不重播。只检查后续游戏状态时可以带 `?boot=0`。自动截图用 `@[data-arcade-boot]` 等待片头，后续操作等待游戏自身的可见目标。

## 1. Zero-Dependency WebAudio Arcade Synthesizer

Start with `kit/audio/RetroSynth.ts`. Unlock audio on the first gesture and keep BGM and SFX controls in pause or settings. The method names below are possible game-specific wrappers.

### Universal Arcade Module (All Topologies)
- `playCoin()`: Classic 2-note crisp square-wave arpeggio (`B5 -> E6`, 80ms + 260ms).
- `playSelectMove()` / `playSelectConfirm()`: Tight FM blip (`660Hz`) + punchy major triad fanfare.
- `playCountdown(step)`: `3 / 2 / 1` brassy pulse (`440Hz`), `GO!` octave jump (`880Hz` + noise burst).
- `playVictoryFanfare()` / `playTallyTick()`: Rapid score-counter ticks (`1200Hz` short clicks) + triumphant brass chord.

### Topology-Specific Sound Modules
1. **`side-belt` (Neo-Geo Shooter / Beat-em-up)**:
   - Machine gun: rapid band-passed noise crack + pitch-dropped triangle punch (`220Hz -> 55Hz`, 45ms).
   - Rocket/Cannon/Explosion: layered sub-bass sine drop (`110Hz -> 28Hz`) + low-passed brown noise rumble + crackle.
   - Enemy KO: retro comical descending pitch sweep + crisp hit thump.
2. **`court-25d` (Kunio-kun Soccer / Streetball)**:
   - Referee whistle: dual sine (`2850Hz` + `2910Hz` beat-frequency trill with 25Hz amplitude vibrato!).
   - Kick / Ball bounce: resonant tight membrane pitch-drop (`190Hz -> 62Hz`, 60ms); hoop swish = high-passed silk noise sweep.
   - Body-check / Tackle KO: heavy slap noise + cartoon boing spring (`180Hz -> 520Hz -> 120Hz`).
   - Super-Shot charge & launch: rising FM turbine whine + booming plasma kick.
   - Crowd roar: band-passed modulated pink noise swell on goal/dunk!
3. **`arena-2d` (Street Fighter / KOF)**:
   - Light/Heavy Hit: crisp transient slap + body thump scaled by attack tier (`light / medium / heavy`).
   - Block / Parry: metallic FM clang (`1400Hz + 2150Hz` inharmonic ratio).
   - Super Flash: dramatic time-freeze resonant chime + reverse-cymbal swell.
4. **`pseudo3d-road` (OutRun / Initial D / Kart Racer)**:
   - **Continuous Engine RPM Synth**: Keep 2 persistent oscillators (`sawtooth` base + `triangle` sub-octave) routed through a velocity-tracking low-pass filter (`300Hz -> 2600Hz`). Map `speed / gearMaxSpeed` smoothly to frequency (`55Hz -> 210Hz`) with crisp RPM drops on upshifts (Gears 1 -> 5)!
   - **Tire Drift Screech**: Persistent band-pass noise node (`1800Hz–2800Hz`, Q=6) whose gain ramps smoothly with `|driftSlipAngle|`.
   - **Turbo / Nitro Boost**: Low-end turbine jet roar + crisp blow-off valve (`pssshhh!`) high-pass decay on release.
   - **Rival Pass Whoosh**: Doppler pitch-swept band-pass noise (`900Hz -> 260Hz`, 180ms) whenever passing an opponent car at high speed.

---

## 2. 60fps Layered Arcade Cinema Architecture

Pick only the beats that serve the game. Build them after the playable sample. Keep transitions skippable and preserve the current selection.

1. **Title Screen**:
   - Full-bleed Title art with live subtle breathing camera zoom, sweeping spotlight beams, floating ambient particles, bold arcade emblem, and ONE clear **`PRESS START`** button (zero paragraphs or instructional clutter!).
2. **Opening Movie (`6–9 seconds`, skippable with `SPACE / ESC / Click`)**:
   - 2–3 dynamic story beats animated at 60fps by panning/zooming Background Plates + animating cutout Actors (e.g., villain raid -> rival challenge -> heroes launching into action), synced to WebAudio SFX & short arcade caption ribbon.
3. **Full-Screen Select Screen**:
   - Classic arcade hangar / locker / garage backdrop, selectable Hero/Car/Team cards with visual stat bars, live portrait preview, and `CONFIRM / RACE START`.
4. **Post-Stage / Post-Race Animated Settlement Tally**:
   - Background Tally Board plate + animated rolling counters (Score / Time Bonus / Drift or POW or Goal Bonus -> Total -> Rank `S / A / B`) with `playTallyTick()` sound effects and celebratory hero cutout.
5. **Grand Ending Celebration Parade**:
   - Dedicated Ending BG + animated bouncing full cast + confetti/fireworks particles + `PLAY AGAIN` / `TITLE`.

### Crucial Framing Rule
Fit the composition inside the chosen stage aspect. Preserve the full caption and silhouette when the window is narrow.
