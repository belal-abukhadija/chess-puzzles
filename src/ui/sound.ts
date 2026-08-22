/**
 * Move sounds, synthesised rather than shipped.
 *
 * Samples would be the better-sounding option but they are a network request
 * and a licence each; short synthesised blips cost nothing, work offline, and
 * are what the ear needs here — confirmation that a move landed, not realism.
 */

type Cue = 'move' | 'wrong' | 'solved';

interface Tone {
  /** Hz, played in order. More than one is an arpeggio. */
  readonly steps: readonly number[];
  readonly ms: number;
  readonly gain: number;
  readonly type: OscillatorType;
}

const TONES: Record<Cue, Tone> = {
  move: { steps: [440], ms: 60, gain: 0.05, type: 'triangle' },
  wrong: { steps: [190, 150], ms: 90, gain: 0.06, type: 'sawtooth' },
  solved: { steps: [523, 659, 784], ms: 90, gain: 0.05, type: 'triangle' },
};

let context: AudioContext | undefined;

/**
 * Browsers refuse to start audio before a gesture, so the context is created
 * lazily on the first cue — by which point the user has clicked or dragged.
 */
function audio(): AudioContext | undefined {
  if (context) return context;
  const Ctor =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Ctor) return undefined;
  try {
    context = new Ctor();
  } catch {
    return undefined;
  }
  return context;
}

export function playCue(cue: Cue): void {
  const ctx = audio();
  if (!ctx) return;
  if (ctx.state === 'suspended') void ctx.resume();

  const tone = TONES[cue];
  tone.steps.forEach((hz, i) => {
    const start = ctx.currentTime + (i * tone.ms) / 1000;
    const end = start + tone.ms / 1000;

    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    osc.type = tone.type;
    osc.frequency.value = hz;

    // A hard start or stop on a gain node clicks; ramp both ends.
    amp.gain.setValueAtTime(0, start);
    amp.gain.linearRampToValueAtTime(tone.gain, start + 0.008);
    amp.gain.exponentialRampToValueAtTime(0.0001, end);

    osc.connect(amp).connect(ctx.destination);
    osc.start(start);
    osc.stop(end + 0.02);
  });
}
