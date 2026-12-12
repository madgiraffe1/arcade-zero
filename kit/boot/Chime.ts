/** Seconds from the first frame. The fifth attack seats the token in the wordmark. */
export const LAND = 0.7;
export const LENGTH = 2.2;

/** One shared bus, so a skip fades the entire sting, including its echoes. */
export function playChime(ctx: BaseAudioContext, start = ctx.currentTime) {
  const bus = ctx.createGain();
  bus.gain.value = 1.25;
  bus.connect(ctx.destination);

  // A few odd partials give the lower voice a rounded chip pulse.
  const pulse = ctx.createPeriodicWave(new Float32Array(8), new Float32Array([0, 1, 0, 0.31, 0, 0.16, 0, 0.08]));

  // A short, bright FM attack settles into a round carrier. Two quiet taps pan
  // opposite the throw, with no feedback or tail left running in the game.
  const bells = ctx.createGain();
  bells.connect(bus);
  for (const [seconds, pan, amount] of [[0.164, -0.72, 0.19], [0.329, 0.72, 0.09]]) {
    const delay = ctx.createDelay();
    const side = ctx.createStereoPanner();
    const mix = ctx.createGain();
    delay.delayTime.value = seconds;
    side.pan.value = pan;
    mix.gain.value = amount;
    bells.connect(delay).connect(side).connect(mix).connect(bus);
  }

  function note(at: number, hz: number, duration: number, volume: number, pan: number,
                voice: 'bell' | 'triangle' | 'pulse' | 'kick' = 'bell') {
    const t = start + at;
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    const side = ctx.createStereoPanner();
    side.pan.value = pan;
    osc.frequency.setValueAtTime(hz, t);
    if (voice === 'bell') {
      const mod = ctx.createOscillator();
      const index = ctx.createGain();
      mod.frequency.value = hz * 2.007;
      index.gain.setValueAtTime(hz * 1.55, t);
      index.gain.exponentialRampToValueAtTime(hz * 0.025, t + 0.115);
      mod.connect(index).connect(osc.frequency);
      mod.start(t);
      mod.stop(t + duration);
    } else if (voice === 'kick') {
      osc.frequency.exponentialRampToValueAtTime(64, t + 0.108);
    } else if (voice === 'pulse') {
      osc.setPeriodicWave(pulse);
      osc.frequency.setValueAtTime(hz * 0.88, t);
      osc.frequency.exponentialRampToValueAtTime(hz, t + 0.025);
    } else {
      osc.type = 'triangle';
    }
    const attack = voice === 'triangle' ? 0.016 : 0.003;
    amp.gain.setValueAtTime(0, t);
    amp.gain.linearRampToValueAtTime(volume, t + attack);
    amp.gain.exponentialRampToValueAtTime(volume * 0.26, t + duration * 0.38);
    amp.gain.exponentialRampToValueAtTime(0.0001, t + duration);
    osc.connect(amp).connect(side).connect(voice === 'bell' ? bells : bus);
    osc.start(t);
    osc.stop(t + duration);
  }

  // D – A – F# – C# – D. One octave, two quick pickups, then a wide Dadd9.
  note(0, 292, 0.17, 0.14, 0, 'kick');
  const melody = [
    [0.028, 587.33, 0.29, -0.36], [0.163, 880, 0.31, -0.16],
    [0.326, 739.99, 0.40, 0], [0.56, 1108.73, 0.23, 0.26], [LAND, 1174.66, 0.94, 0.36],
  ];
  for (const [beat, pitch, decay, pan] of melody) {
    note(beat, pitch, decay, 0.19, pan);
    note(beat, pitch / 2, decay * 0.87, 0.115, -pan, 'pulse');
  }
  note(LAND, 245, 0.25, 0.21, 0, 'kick');
  note(LAND, 73.42, 1.12, 0.14, 0, 'triangle');
  for (const [i, pitch] of [146.83, 220, 369.99, 659.26].entries()) {
    note(LAND + i * 0.012, pitch, 1.43, 0.15 - i * 0.022, (i % 2 ? 1 : -1) * 0.32, 'triangle');
  }
  note(0.98, 1760, 0.38, 0.054, -0.42);
  note(1.12, 2349.32, 0.64, 0.043, 0.42);
  note(1.12, 880, 0.39, 0.045, -0.45, 'pulse');
  note(1.44, 1174.66, 0.42, 0.044, 0.48);

  return () => {
    const now = ctx.currentTime;
    bus.gain.setTargetAtTime(0, now, 0.004);
    setTimeout(() => bus.disconnect(), 32);
  };
}
