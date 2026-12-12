import { MenuCursor } from './MenuCursor';
import './hud.css';

// Original 7×9 scoreboard alphabet. One path per glyph, with stepped corners.
const shapes: Record<string, string> = {
  '0': 'M1 0H6V1H7V8H6V9H1V8H0V1H1ZM2 2V7H5V2Z',
  '1': 'M3 0H5V7H7V9H1V7H3V3H1V2H2V1H3Z',
  '2': 'M0 0H6V1H7V5H6V6H2V7H7V9H0V5H1V4H5V2H0Z',
  '3': 'M0 0H6V1H7V4H6V5H7V8H6V9H0V7H5V5H2V3H5V2H0Z',
  '4': 'M0 0H2V4H4V1H6V4H7V6H6V9H4V6H0Z',
  '5': 'M0 0H7V2H2V3H6V4H7V8H6V9H0V7H5V5H0Z',
  '6': 'M1 0H6V2H2V3H6V4H7V8H6V9H1V8H0V1H1ZM2 5V7H5V5Z',
  '7': 'M0 0H7V4H6V5H5V6H4V9H2V6H3V5H4V4H5V2H0Z',
  '8': 'M1 0H6V1H7V4H6V5H7V8H6V9H1V8H0V5H1V4H0V1H1ZM2 2V3.5H5V2ZM2 5.5V7H5V5.5Z',
  '9': 'M1 0H6V1H7V8H6V9H1V7H5V6H1V5H0V1H1ZM2 2V4H5V2Z',
  ':': 'M0 2H2V4H0ZM0 6H2V8H0Z',
};

/** CSS controls size, tint and shadow. Keep one accessible text value, skip idle frames. */
export function setDigits(host: HTMLElement, value: string | number) {
  const text = String(value);
  if (host.dataset.digits === text) return;
  host.dataset.digits = text;
  if (!/^[0-9:]+$/.test(text)) {
    host.textContent = text;
    return;
  }
  let x = 0;
  const glyphs = Array.from(text, c => {
    const path = `<path transform="translate(${x} 0)" d="${shapes[c]}"/>`;
    x += c === ':' ? 3 : 8;
    return path;
  });
  // Only the validated numeric alphabet enters the markup.
  host.innerHTML = `<svg role="img" aria-label="${text}" viewBox="0 0 ${x - 1} 9" width="${(x - 1) / 9}em" height="1em" fill="currentColor" fill-rule="evenodd">${glyphs.join('')}</svg>`;
}

/** Sample projected focus areas only when a screenshot is inspected. Coordinates are CSS pixels. */
export type FocusBox = { id: string; x: number; y: number; width: number; height: number };
export function trackFocus(layer: HTMLElement, project: () => FocusBox[]) {
  Object.assign(layer, { arcadeFocusBoxes: project });
  layer.dataset.arcadeScene = '';
}

/** Bind once for a modal. Pass its actual visibility on transitions, including navigation away. */
export function modalCursor(root: HTMLElement, back: () => void) {
  const cursor = new MenuCursor();
  const handle = (e: KeyboardEvent) => {
    if (cursor.handle(e, back)) e.stopImmediatePropagation();
  };
  return (open: boolean) => {
    cursor.open(open ? root : undefined);
    if (open) window.addEventListener('keydown', handle, true);
    else window.removeEventListener('keydown', handle, true);
  };
}

/** Shared competition controls. Pass local game labels, connect actions to the existing engine. */
export function competitionMenu(prefix: string, game: string, selection: string, keys: string[][]) {
  return `<div class="hud-modal hidden" id="${prefix}-pause-overlay" role="dialog" aria-modal="true" aria-label="比赛暂停">
    <section class="hud-window" data-arcade-hud>
      <div class="hud-label">${game}</div>
      <h2 class="hud-ink">PAUSE</h2>
      <div class="hud-options">
        <button id="${prefix}-p-resume">继续比赛</button>
        <button id="${prefix}-p-restart">重新开始本场</button>
        <button id="${prefix}-p-select">${selection}</button>
        <div>
          <button id="${prefix}-p-sfx">音效 <b>ON</b></button>
          <button id="${prefix}-p-bgm">音乐 <b>ON</b></button>
        </div>
        <button id="${prefix}-p-title">返回标题</button>
      </div>
      <div class="hud-keys">${keys.map(([key, action]) => `<span><kbd>${key}</kbd> ${action}</span>`).join('')}</div>
    </section>
  </div>`;
}

/** Convert a projected center in normalized device coordinates to a screen-space box. */
export function projectedBox(canvas: HTMLElement, id: string, center: {x: number; y: number}, w: number, h: number): FocusBox {
  const { left, top, width, height } = canvas.getBoundingClientRect();
  return { id, x: left + (1 + center.x - w) * width / 2, y: top + (1 - center.y - h) * height / 2,
    width: w * width, height: h * height };
}
