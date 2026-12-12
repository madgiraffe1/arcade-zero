/** Atlas cells are numbered from top left. The renderer samples with a bottom-left UV origin. */
export interface SpriteFrame {
  cell: number;
  ms: number;
  dx?: number;
  dy?: number;
}

export class SpriteClip {
  readonly duration: number;

  constructor(readonly cols: number, readonly rows: number, readonly frames: readonly SpriteFrame[]) {
    this.duration = frames.reduce((sum, f) => sum + f.ms, 0);
    if (!frames.length || frames.some(f => f.ms <= 0 || f.cell < 0 || f.cell >= cols * rows))
      throw new RangeError('Check sprite clip timing and atlas cells');
  }

  sample(elapsedMs: number, loop = false) {
    let time = Math.max(0, elapsedMs);
    if (loop) time %= this.duration;
    let frame = this.frames[this.frames.length - 1];
    for (const f of this.frames) {
      if (time < f.ms) { frame = f; break; }
      time -= f.ms;
    }
    const uW = 1 / this.cols, vH = 1 / this.rows;
    return {
      cell: frame.cell, dx: frame.dx ?? 0, dy: frame.dy ?? 0,
      uv: { u0: (frame.cell % this.cols) * uW, v0: 1 - (Math.floor(frame.cell / this.cols) + 1) * vH, uW, vH },
    };
  }
}
