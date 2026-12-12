/** One active menu. The game owns navigation between screens and the return action. */
export class MenuCursor {
  private root?: HTMLElement;
  private readonly hover = (event: Event) => {
    const button = (event.target as Element).closest('button');
    if (button && !button.disabled && button !== document.activeElement) this.focus(button);
  };

  open(root?: HTMLElement, preferred?: HTMLElement | null) {
    this.root?.querySelector('[data-cursor]')?.removeAttribute('data-cursor');
    this.root?.removeEventListener('pointermove', this.hover);
    this.root = root;
    if (!root) return;
    root.addEventListener('pointermove', this.hover);
    const buttons = this.buttons();
    this.focus(buttons.find(b => b === preferred) ?? buttons[0]);
  }

  private buttons() {
    return Array.from(this.root!.querySelectorAll<HTMLButtonElement>('button:enabled'))
      .filter(b => b.getClientRects().length && getComputedStyle(b).visibility !== 'hidden');
  }

  private focus(button?: HTMLElement) {
    this.root?.querySelector('[data-cursor]')?.removeAttribute('data-cursor');
    button?.setAttribute('data-cursor', '');
    button?.focus({ preventScroll: true });
  }

  handle(event: KeyboardEvent, back: () => void, tick?: () => void): boolean {
    if (!this.root) return false;
    const prev = ['ArrowUp', 'ArrowLeft', 'KeyW', 'KeyA'].includes(event.code);
    const next = ['ArrowDown', 'ArrowRight', 'KeyS', 'KeyD'].includes(event.code);
    const confirm = ['KeyZ', 'Enter', 'Space'].includes(event.code);
    const cancel = ['KeyX', 'Backspace'].includes(event.code);
    if (!prev && !next && !confirm && !cancel && event.code !== 'Tab') return false;
    event.preventDefault();
    if ((confirm || cancel) && event.repeat) return true;
    if (cancel) { back(); return true; }
    const buttons = this.buttons();
    if (!buttons.length) return true;
    const current = buttons.findIndex(b => b.hasAttribute('data-cursor'));
    if (confirm) buttons[Math.max(0, current)].click();
    else {
      const delta = prev || event.shiftKey ? -1 : 1;
      this.focus(buttons[current < 0 ? 0 : (current + delta + buttons.length) % buttons.length]);
      tick?.();
    }
    return true;
  }
}
