/** Long-lived, fixed artboards (e.g. an illustrated roster). Scale as one unit on resize. */
export function fitSelection(board: HTMLElement) {
  const parent = board.parentElement!;
  const observer = new ResizeObserver(() => {
    if (!board.offsetWidth) return;
    const scale = Math.min(1, parent.clientWidth / board.offsetWidth, (parent.clientHeight - 24) / board.offsetHeight);
    board.style.transform = `scale(${scale})`;
  });
  observer.observe(parent);
  observer.observe(board);
  return () => observer.disconnect();
}

/** One focus context shared by title, course, roster and confirmation. */
export function selectionKeys(root: HTMLElement, cancel: () => void) {
  root.onkeydown = e => {
    const change = (selector: string, selected: string, delta: number) => {
      const buttons = Array.from(root.querySelectorAll<HTMLButtonElement>(selector));
      if (!buttons.length) return;
      const index = buttons.findIndex(b => b.classList.contains(selected));
      const next = buttons[(index + delta + buttons.length) % buttons.length];
      next.click();
      next.focus();
    };
    switch (e.code) {
      case 'ArrowLeft': case 'ArrowRight':
        change('.pick-option', 'selected', e.code === 'ArrowRight' ? 1 : -1);
        break;
      case 'ArrowUp': case 'ArrowDown':
        change('[data-st]', 'active', e.code === 'ArrowDown' ? 1 : -1);
        break;
      case 'Escape': case 'KeyX':
        if (!e.repeat) cancel();
        break;
      case 'Enter': case 'KeyZ': case 'Space':
        if (!e.repeat) root.querySelector<HTMLButtonElement>('.pick-confirm')?.click();
        break;
      default: return;
    }
    e.preventDefault();
    e.stopPropagation();
  };
  root.querySelector<HTMLButtonElement>('.pick-option.selected')?.focus({ preventScroll: true });
}
