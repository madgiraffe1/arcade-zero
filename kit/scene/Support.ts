/** One cross-section, y up. The bottom of a part is y - h. Use contact geometry, not texture bounds. */
export interface Part {
  id: string;
  kind: string;
  x: number;
  y: number;
  w?: number;
  h?: number;
  on?: string; // Require a particular parent, e.g. for cargo on a moving deck.
}

export type Rule = 'ground' | 'rest' | 'span' | 'hang' | { floatBy: string };
export type Rules = Readonly<Record<string, Rule>>;
type Bounds = Pick<Part, 'x' | 'y' | 'w' | 'h'>;

const bottom = (p: Bounds) => p.y - (p.h ?? 0);
const half = (p: Bounds) => (p.w ?? 0) / 2;

/** Closest fixed surface below the whole footprint. Supply only eligible foundations. */
export function footingBelow(part: Bounds, foundations: readonly Part[], maxDrop: number) {
  let seat: Part | undefined;
  for (const base of foundations) {
    const drop = bottom(part) - base.y;
    if (drop <= 0 || drop > maxDrop || Math.abs(part.x - base.x) + half(part) > half(base)) continue;
    if (!seat || base.y > seat.y) seat = base;
  }
  return seat;
}

/** A deck's w measures the distance between bearings. Draw these exact posts behind the deck. */
export function postsBetween(deck: Part, base: Part, width: number) {
  const y = bottom(deck);
  if (y <= base.y) throw new Error(`${deck.id}: support must be below the deck`);
  return [-1, 1].map(side => ({
    id: `${deck.id}/${side < 0 ? 'left' : 'right'}`, kind: 'post',
    side, x: deck.x + side * half(deck), y, w: width, h: y - base.y, on: base.id,
  }));
}

/** Available vertical space over a footprint. Pass only solid silhouettes in its own plane. */
export function headroom(footprint: Bounds, obstacles: readonly Bounds[]): number {
  let limit = Infinity;
  for (const p of obstacles) {
    if (p.y > footprint.y && Math.abs(p.x - footprint.x) < half(p) + half(footprint)) {
      limit = Math.min(limit, Math.max(0, bottom(p) - footprint.y));
    }
  }
  return limit;
}

/** Build/test only. Grow from foundations so two unsupported objects cannot hold each other up. */
export function auditSupport(parts: readonly Part[], rules: Rules, tolerance = 0.01): string[] {
  const supported: Part[] = [];
  const pending = new Set(parts);
  const issues: string[] = [];
  for (const p of parts) {
    const rule = rules[p.kind];
    if (rule === 'ground' || (typeof rule === 'object' && rule.floatBy.trim())) {
      supported.push(p);
    } else if (rule === 'rest' || rule === 'span' || rule === 'hang') {
      continue;
    } else {
      issues.push(`${p.id}: missing support rule or lift cue for ${p.kind}`);
    }
    pending.delete(p);
  }

  function missing(p: Part): string {
    const rule = rules[p.kind];
    const hangs = rule === 'hang';
    const contact = (x: number, radius: number) => supported.some(base =>
      (!p.on || base.id === p.on) && half(base) > 0 &&
      Math.abs(x - base.x) + radius <= half(base) + tolerance &&
      Math.abs(hangs ? p.y - bottom(base) : bottom(p) - base.y) <= tolerance
    );
    if (rule === 'span') {
      if (!half(p)) return 'missing span width';
      const left = contact(p.x - half(p), 0);
      const right = contact(p.x + half(p), 0);
      if (!left && !right) return 'both ends unsupported';
      if (!left) return 'left end unsupported';
      if (!right) return 'right end unsupported';
      return '';
    }
    if (contact(p.x, half(p))) return '';
    return hangs ? 'missing overhead anchor' : 'unsupported base';
  }

  let previous;
  do {
    previous = pending.size;
    for (const p of pending) {
      if (missing(p)) continue;
      supported.push(p);
      pending.delete(p);
    }
  } while (pending.size < previous);
  for (const p of pending) issues.push(`${p.id}: ${missing(p)}`);
  return issues;
}
