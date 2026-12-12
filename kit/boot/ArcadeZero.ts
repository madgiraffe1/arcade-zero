import { LENGTH, playChime } from './Chime';
import { createLogoRenderer } from './Logo';

/** Call from a user gesture. Supply the game's unlocked context, or null for muted play. */
export function playArcadeZero(stage: HTMLElement, audio: AudioContext | null): Promise<void> {
  const screen = document.createElement('canvas');
  const scale = Math.max(60, Math.min(120, Math.round(stage.clientWidth * devicePixelRatio / 16)));
  screen.width = 16 * scale;
  screen.height = 9 * scale;
  screen.dataset.arcadeBoot = 'zero';
  screen.setAttribute('role', 'button');
  screen.setAttribute('aria-label', 'ARCADE ZERO · 零号机厅，点击或按回车跳过');
  screen.tabIndex = 0;
  Object.assign(screen.style, {
    position: 'absolute', inset: '0', width: '100%', height: '100%', objectFit: 'contain',
    background: '#010310', zIndex: '1000', cursor: 'pointer', outline: 'none',
  });
  const ctx = screen.getContext('2d', { alpha: false });
  if (!ctx) return Promise.resolve();

  const draw = createLogoRenderer(ctx);
  const still = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const previous = document.activeElement;
  stage.append(screen);
  screen.focus({ preventScroll: true });
  const start = performance.now();
  const beat = audio?.currentTime ?? 0;
  const stop = audio && playChime(audio, beat);

  return new Promise(resolve => {
    let frame: number;
    function finish() {
      cancelAnimationFrame(frame);
      window.removeEventListener('keydown', onKey, true);
      screen.remove();
      stop?.();
      if (previous instanceof HTMLElement) previous.focus({ preventScroll: true });
      resolve();
    }
    function onKey(e: KeyboardEvent) {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      e.stopImmediatePropagation();
      e.preventDefault();
      if (!e.repeat && ['Space', 'Enter', 'Escape', 'KeyZ'].includes(e.code)) finish();
    }
    function tick(now: number) {
      const elapsed = audio?.state === 'running' ? audio.currentTime - beat : (now - start) / 1000;
      if (elapsed >= LENGTH) return finish();
      if (!still) draw(Math.max(0, elapsed));
      frame = requestAnimationFrame(tick);
    }
    window.addEventListener('keydown', onKey, true);
    screen.addEventListener('click', finish, { once: true });
    if (still) draw(1.45);
    tick(start);
  });
}

/** Bind once to the title's existing start action. Restarts need no extra input or replay. */
export function withArcadeZero(stage: HTMLElement, unlock: () => AudioContext | null, start: () => void) {
  let state: 'ready' | 'playing' | 'done' = 'ready';
  return async () => {
    if (state === 'playing') return;
    if (state === 'ready' && new URLSearchParams(location.search).get('boot') !== '0') {
      state = 'playing';
      await playArcadeZero(stage, unlock());
      state = 'done';
    }
    start();
  };
}
