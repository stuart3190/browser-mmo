/**
 * Floating combat text (damage numbers, "Miss") drawn as short-lived DOM elements above the 3D
 * view. Purely cosmetic: values come from server combat events.
 */
export class FloatingText {
  private readonly layer: HTMLDivElement;

  private last?: { x: number; y: number; time: number; lane: number };

  constructor() {
    this.layer = document.createElement('div');
    this.layer.className = 'float-layer';
    document.body.appendChild(this.layer);
  }

  spawn(
    at: { x: number; y: number },
    text: string,
    kind: 'dealt' | 'taken' | 'crit' | 'miss' | 'xp' | 'healed',
  ): void {
    if (at.x < 0 || at.y < 0 || at.x > window.innerWidth || at.y > window.innerHeight) return;
    // Successive hits, heals and XP can arrive at the same location in one frame.
    // Fan them into stable lanes so multiple numbers remain legible.
    const now = performance.now();
    const prev = this.last;
    const lane =
      prev && now - prev.time < 365 && Math.hypot(prev.x - at.x, prev.y - at.y) < 48
        ? (prev.lane + 1) % 4
        : 0;
    this.last = { ...at, time: now, lane };
    const x = at.x + (lane === 1 ? -32 : lane === 2 ? 32 : 0);
    const y = at.y - 34 - (lane === 3 ? 47 : lane === 0 ? 0 : 24);
    const margin = Math.min(64, 12 + text.length * 6);
    if (this.layer.childElementCount >= 40) this.layer.firstElementChild?.remove();
    const el = document.createElement('div');
    el.className = `float-text ${kind}`;
    el.textContent = text;
    el.style.left = `${Math.round(Math.max(margin, Math.min(window.innerWidth - margin, x)))}px`;
    el.style.top = `${Math.round(Math.max(46, y))}px`;
    // Reduced motion styles may suppress the animationend event.
    const fallback = window.setTimeout(() => el.remove(), 1100);
    el.addEventListener('animationend', () => {
      window.clearTimeout(fallback);
      el.remove();
    });
    this.layer.appendChild(el);
  }
}
