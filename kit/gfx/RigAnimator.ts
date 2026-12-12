/** Arcade Zero · Secondary animation for sprites. */

export interface DeformPose {
  squashX: number;
  squashY: number;
  shearX: number;
  waveAmp: number;
  offsetX: number;
  offsetY: number;
}

export class SpringRig {
  private squash = 0;      // >0 tall stretch, <0 wide squash
  private squashVel = 0;
  private shear = 0;       // horizontal upper-body lean
  private shearVel = 0;
  private recoil = 0;      // horizontal kickback
  private recoilVel = 0;

  pulseSquash(impulse: number): void {
    this.squashVel += impulse;
  }

  pulseShear(impulse: number): void {
    this.shearVel += impulse;
  }

  pulseRecoil(impulse: number): void {
    this.recoilVel += impulse;
  }

  reset(): void {
    this.squash = this.squashVel = this.shear = this.shearVel = this.recoil = this.recoilVel = 0;
  }

  step(
    dt: number,
    elapsed: number,
    opts: {
      breathAmp?: number;
      breathSpeed?: number;
      targetShear?: number;
      waveAmp?: number;
      phaseOffset?: number;
    } = {}
  ): DeformPose {
    const k = 155;
    const damp = 14;
    const targetShear = opts.targetShear ?? 0;

    // Critically-underdamped spring integration (snappy arcade anime bounce!)
    const aSq = -k * this.squash - damp * this.squashVel;
    this.squashVel += aSq * dt;
    this.squash += this.squashVel * dt;

    const aSh = k * (targetShear - this.shear) - damp * this.shearVel;
    this.shearVel += aSh * dt;
    this.shear += this.shearVel * dt;

    const aRc = -180 * this.recoil - 16 * this.recoilVel;
    this.recoilVel += aRc * dt;
    this.recoil += this.recoilVel * dt;

    const breath = Math.sin(elapsed * (opts.breathSpeed ?? 3.6) + (opts.phaseOffset ?? 0)) * (opts.breathAmp ?? 0.022);
    const sy = Math.max(0.74, Math.min(1.30, 1 + breath + this.squash));
    // Volume-preserving inverse X squash!
    const sx = Math.max(0.76, Math.min(1.32, 1 / Math.sqrt(sy)));

    return {
      squashX: sx,
      squashY: sy,
      shearX: Math.max(-0.38, Math.min(0.38, this.shear)),
      waveAmp: opts.waveAmp ?? 0,
      offsetX: this.recoil,
      offsetY: 0,
    };
  }
}
