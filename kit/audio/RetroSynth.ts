/** Arcade Zero · Web Audio effects, MML parsing and music playback. */

const NOTE_SEMITONES: Record<string, number> = {
  c: 0, d: 2, e: 4, f: 5, g: 7, a: 9, b: 11,
};

function midiToHz(midi: number): number {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

export interface MmlNote {
  freq: number; // 0 = rest
  steps: number;
}

/**
 * Parses compact MML notation (e.g. "o4 c d e+ f- >g <a r c2") into timed frequency steps!
 */
export function parseMml(mml: string): MmlNote[] {
  const out: MmlNote[] = [];
  let octave = 4;
  const tokens = mml.trim().toLowerCase().split(/\s+/);
  for (const tok of tokens) {
    if (!tok) continue;
    let i = 0;
    while (i < tok.length && (tok[i] === '>' || tok[i] === '<')) {
      octave += tok[i] === '>' ? 1 : -1;
      i++;
    }
    if (i >= tok.length) continue;
    if (tok[i] === 'o') {
      const oct = parseInt(tok.slice(i + 1), 10);
      if (!Number.isNaN(oct)) octave = oct;
      continue;
    }
    const ch = tok[i++];
    if (ch === 'r') {
      const len = parseInt(tok.slice(i), 10) || 1;
      out.push({ freq: 0, steps: len });
      continue;
    }
    const semi = NOTE_SEMITONES[ch];
    if (semi === undefined) continue;
    let acc = 0;
    if (tok[i] === '+' || tok[i] === '#') { acc = 1; i++; }
    else if (tok[i] === '-') { acc = -1; i++; }
    const len = parseInt(tok.slice(i), 10) || 1;
    const midi = (octave + 1) * 12 + semi + acc;
    out.push({ freq: midiToHz(midi), steps: len });
  }
  return out;
}

export interface MmlTrackSpec {
  stepMs: number;
  leadType: OscillatorType;
  leadVol: number;
  leadMml: string;
  bassType?: OscillatorType;
  bassVol?: number;
  bassMml?: string;
}

export class RetroSynth {
  private ctx: AudioContext | null = null;
  sfxEnabled = true;
  bgmEnabled = true;
  private bgmDuck = 1.0;
  private bgmTimer: number | null = null;
  private activeTrackId = '';

  protected ensure(): AudioContext | null {
    if (!this.ctx) {
      const AC = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!AC) return null;
      this.ctx = new AC();
    }
    if (this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  unlock(): AudioContext | null {
    return this.ensure();
  }

  setBgmDuck(v: number): void {
    this.bgmDuck = v;
  }

  tone(
    freq: number,
    dur: number,
    type: OscillatorType,
    vol: number,
    slideTo?: number,
    delay = 0
  ): void {
    if (!this.sfxEnabled) return;
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo !== undefined) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), now + dur);
    }
    g.gain.setValueAtTime(0.0001, now);
    g.gain.linearRampToValueAtTime(vol, now + 0.008);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(g).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + dur + 0.02);
  }

  noise(dur: number, vol: number, filterFreq: number, delay = 0): void {
    if (!this.sfxEnabled) return;
    const ctx = this.ensure();
    if (!ctx) return;
    const now = ctx.currentTime + delay;
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const filt = ctx.createBiquadFilter();
    filt.type = 'bandpass';
    filt.frequency.setValueAtTime(filterFreq, now);
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, now);
    g.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    src.connect(filt).connect(g).connect(ctx.destination);
    src.start(now);
    src.stop(now + dur + 0.02);
  }

  startMmlTrack(id: string, spec: MmlTrackSpec): void {
    if (this.activeTrackId === id && this.bgmTimer !== null) return;
    this.stopBgm();
    this.activeTrackId = id;
    if (!this.bgmEnabled) return;

    const leadSeq = parseMml(spec.leadMml);
    const bassSeq = spec.bassMml ? parseMml(spec.bassMml) : [];
    let leadCursor = 0, leadHold = 0;
    let bassCursor = 0, bassHold = 0;

    this.bgmTimer = window.setInterval(() => {
      if (!this.bgmEnabled || !this.ctx || this.ctx.state !== 'running') return;
      const now = this.ctx.currentTime;
      const sec = spec.stepMs * 0.001;

      if (leadSeq.length > 0 && leadHold <= 0) {
        const note = leadSeq[leadCursor % leadSeq.length];
        leadCursor++;
        leadHold = note.steps;
        if (note.freq > 0) {
          const osc = this.ctx.createOscillator();
          const g = this.ctx.createGain();
          osc.type = spec.leadType;
          osc.frequency.setValueAtTime(note.freq, now);
          g.gain.setValueAtTime(spec.leadVol * this.bgmDuck, now);
          g.gain.exponentialRampToValueAtTime(0.0001, now + sec * note.steps * 0.92);
          osc.connect(g).connect(this.ctx.destination);
          osc.start(now);
          osc.stop(now + sec * note.steps);
        }
      }
      leadHold--;

      if (bassSeq.length > 0 && bassHold <= 0) {
        const bnote = bassSeq[bassCursor % bassSeq.length];
        bassCursor++;
        bassHold = bnote.steps;
        if (bnote.freq > 0) {
          const osc = this.ctx.createOscillator();
          const g = this.ctx.createGain();
          osc.type = spec.bassType ?? 'triangle';
          osc.frequency.setValueAtTime(bnote.freq, now);
          g.gain.setValueAtTime((spec.bassVol ?? 0.045) * this.bgmDuck, now);
          g.gain.exponentialRampToValueAtTime(0.0001, now + sec * bnote.steps * 0.92);
          osc.connect(g).connect(this.ctx.destination);
          osc.start(now);
          osc.stop(now + sec * bnote.steps);
        }
      }
      bassHold--;
    }, spec.stepMs);
  }

  stopBgm(): void {
    if (this.bgmTimer !== null) {
      window.clearInterval(this.bgmTimer);
      this.bgmTimer = null;
    }
    this.activeTrackId = '';
  }
}
