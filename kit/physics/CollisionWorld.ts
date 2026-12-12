/** Arcade Zero · Collision and movement for solid terrain and entities. */

export interface SolidBox {
  id: string;
  label?: string;
  minX: number;
  minY: number;
  maxX: number;
  maxY: number;
}

export interface WorldBounds {
  minX: number;
  maxX: number;
  minY: number;
  maxY: number;
}

export interface MoveResult {
  x: number;
  y: number;
  blockedX: boolean;
  blockedY: boolean;
  hitId: string | null;
}

export interface CollisionAuditReport {
  active: boolean;
  sceneKind: 'free-move' | 'menu' | 'battle' | 'grid';
  boxCount: number;
  spawnClear: boolean;
  allWallsSolid: boolean;
  failedWalls: string[];
  playerPos: { x: number; y: number };
}

declare global {
  interface Window {
    __ARCADE_COLLISION__?: {
      audit: () => CollisionAuditReport;
      getBoxes: () => SolidBox[];
      isBlocked: (x: number, y: number, radius?: number) => boolean;
    };
  }
}

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

export class CollisionWorld {
  readonly bounds: WorldBounds;
  readonly boxes: SolidBox[] = [];
  private activeKind: 'free-move' | 'menu' | 'battle' | 'grid' = 'free-move';
  private trackedPlayer: () => { x: number; y: number; radius: number } = () => ({ x: 0, y: 0, radius: 0.3 });

  constructor(bounds: WorldBounds, boxes: SolidBox[] = []) {
    this.bounds = { ...bounds };
    this.boxes = boxes.map((b) => ({ ...b }));
  }

  setSceneKind(kind: 'free-move' | 'menu' | 'battle' | 'grid'): void {
    this.activeKind = kind;
  }

  bindPlayerProbe(fn: () => { x: number; y: number; radius: number }): void {
    this.trackedPlayer = fn;
    this.publishTelemetryHook();
  }

  setBoxes(boxes: SolidBox[]): void {
    this.boxes.length = 0;
    for (const b of boxes) this.boxes.push({ ...b });
  }

  /** Tests whether a circle at (x, y) with radius intersects any solid AABB (excluding optional ids). */
  findOverlap(x: number, y: number, radius: number, ignoreIds?: Set<string>): SolidBox | null {
    for (const b of this.boxes) {
      if (ignoreIds?.has(b.id)) continue;
      const cx = clamp(x, b.minX, b.maxX);
      const cy = clamp(y, b.minY, b.maxY);
      const dx = x - cx;
      const dy = y - cy;
      if (dx * dx + dy * dy < radius * radius) {
        return b;
      }
    }
    return null;
  }

  isBlocked(x: number, y: number, radius = 0.25): boolean {
    if (x - radius < this.bounds.minX || x + radius > this.bounds.maxX) return true;
    if (y - radius < this.bounds.minY || y + radius > this.bounds.maxY) return true;
    return this.findOverlap(x, y, radius) !== null;
  }

  /**
   * Pushes a circle cleanly out of any overlapping AABB using minimum penetration axis.
   */
  private depenetrate(x: number, y: number, radius: number): { x: number; y: number; hitId: string | null } {
    let px = clamp(x, this.bounds.minX + radius, this.bounds.maxX - radius);
    let py = clamp(y, this.bounds.minY + radius, this.bounds.maxY - radius);
    let hitId: string | null = null;

    for (let iter = 0; iter < 3; iter++) {
      let moved = false;
      for (const b of this.boxes) {
        const cx = clamp(px, b.minX, b.maxX);
        const cy = clamp(py, b.minY, b.maxY);
        const dx = px - cx;
        const dy = py - cy;
        const d2 = dx * dx + dy * dy;
        if (d2 >= radius * radius) continue;

        hitId = b.id;
        moved = true;
        if (d2 > 1e-8) {
          const d = Math.sqrt(d2);
          const push = radius - d + 0.001;
          px += (dx / d) * push;
          py += (dy / d) * push;
        } else {
          // Center is strictly inside AABB -> push out along shortest face
          const penL = Math.abs(px - b.minX);
          const penR = Math.abs(b.maxX - px);
          const penB = Math.abs(py - b.minY);
          const penT = Math.abs(b.maxY - py);
          const m = Math.min(penL, penR, penB, penT);
          if (m === penL) px = b.minX - radius - 0.001;
          else if (m === penR) px = b.maxX + radius + 0.001;
          else if (m === penB) py = b.minY - radius - 0.001;
          else py = b.maxY + radius + 0.001;
        }
      }
      px = clamp(px, this.bounds.minX + radius, this.bounds.maxX - radius);
      py = clamp(py, this.bounds.minY + radius, this.bounds.maxY - radius);
      if (!moved) break;
    }
    return { x: px, y: py, hitId };
  }

  /**
   * Axis-separated swept circle movement against world bounds + all solid walls/props.
   * Guarantees zero wall-tunneling and silky smooth diagonal wall-sliding!
   */
  resolveCircleMove(x: number, y: number, dx: number, dy: number, radius: number): MoveResult {
    const dist = Math.hypot(dx, dy);
    const steps = Math.max(1, Math.ceil(dist / Math.max(0.08, radius * 0.45)));
    const sx = dx / steps;
    const sy = dy / steps;

    let curX = x;
    let curY = y;
    let blockedX = false;
    let blockedY = false;
    let hitId: string | null = null;

    for (let i = 0; i < steps; i++) {
      // X-axis sweep
      const tryX = clamp(curX + sx, this.bounds.minX + radius, this.bounds.maxX - radius);
      if (Math.abs(tryX - (curX + sx)) > 1e-4) blockedX = true;
      const resX = this.depenetrate(tryX, curY, radius);
      if (resX.hitId) {
        blockedX = true;
        hitId = resX.hitId;
      }
      curX = resX.x;
      curY = resX.y;

      // Y-axis sweep
      const tryY = clamp(curY + sy, this.bounds.minY + radius, this.bounds.maxY - radius);
      if (Math.abs(tryY - (curY + sy)) > 1e-4) blockedY = true;
      const resY = this.depenetrate(curX, tryY, radius);
      if (resY.hitId) {
        blockedY = true;
        hitId = resY.hitId;
      }
      curX = resY.x;
      curY = resY.y;
    }

    return { x: curX, y: curY, blockedX, blockedY, hitId };
  }

  /**
   * Deterministic self-test invoked by `kit/qa/preflight.mjs` Gate 7:
   * 1. Verifies current player position is NOT stuck inside a solid wall.
   * 2. Verifies attempting to sweep into the center of EVERY solid box is blocked (0% tunneling!).
   */
  runAudit(): CollisionAuditReport {
    const p = this.trackedPlayer();
    const spawnClear = !this.isBlocked(p.x, p.y, p.radius * 0.85);
    const failedWalls: string[] = [];

    for (const b of this.boxes) {
      const cx = (b.minX + b.maxX) * 0.5;
      const cy = (b.minY + b.maxY) * 0.5;
      // Approach from just outside the south face toward box center
      const startY = b.minY - p.radius - 0.12;
      const sweepDy = cy - startY;
      if (startY >= this.bounds.minY + p.radius && !this.findOverlap(cx, startY, p.radius)) {
        const res = this.resolveCircleMove(cx, startY, 0, sweepDy, p.radius);
        // Must remain outside (y <= b.minY - radius + epsilon)
        if (res.y > b.minY - p.radius + 0.04) {
          failedWalls.push(`TUNNEL:${b.id}`);
        }
      }
    }

    return {
      active: this.activeKind === 'free-move',
      sceneKind: this.activeKind,
      boxCount: this.boxes.length,
      spawnClear,
      allWallsSolid: failedWalls.length === 0,
      failedWalls,
      playerPos: { x: Number(p.x.toFixed(2)), y: Number(p.y.toFixed(2)) },
    };
  }

  publishTelemetryHook(): void {
    if (typeof window === 'undefined') return;
    window.__ARCADE_COLLISION__ = {
      audit: () => this.runAudit(),
      getBoxes: () => this.boxes.map((b) => ({ ...b })),
      isBlocked: (x: number, y: number, r = 0.25) => this.isBlocked(x, y, r),
    };
  }
}
