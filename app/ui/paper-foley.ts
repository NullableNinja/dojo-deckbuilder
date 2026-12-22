// Paper Foley: every sound in the game is synthesized from noise and oscillators in the browser, so there
// are no audio files to load and nothing to license. Each sound is an office prop: a rubber stamp, a paper
// tear, a desk bell, a register, a stapler, a filing drawer. Presentation only; nothing here decides a rule.
import { useSyncExternalStore } from "react";
import type { FoleyCue, FoleySound } from "../mat/foley-cues";
import { defineRecord } from "../platform/save-record.ts";
import { saveKey } from "../platform/save-manifest.ts";
import { softFailure } from "../platform/soft-failure.ts";
type FoleySettings = { enabled: boolean; volume: number };

const DEFAULT_SETTINGS: FoleySettings = { enabled: true, volume: 0.6 };
const MAX_VOICES = 14;

function parseSettings(value: unknown): FoleySettings | null {
  const parsed = value as Partial<FoleySettings> | null;
  if (!parsed) return null;
  const volume = typeof parsed.volume === "number" && Number.isFinite(parsed.volume) ? Math.min(1, Math.max(0, parsed.volume)) : DEFAULT_SETTINGS.volume;
  return { enabled: typeof parsed.enabled === "boolean" ? parsed.enabled : DEFAULT_SETTINGS.enabled, volume };
}

export const soundRecord = defineRecord<FoleySettings>({ label: "sound setting", key: saveKey("paper-fu-sound-v1"), version: 1, parse: parseSettings, empty: () => DEFAULT_SETTINGS });
const readSettings = () => soundRecord.read();

let settings: FoleySettings = typeof window === "undefined" ? DEFAULT_SETTINGS : readSettings();
const listeners = new Set<() => void>();

function foleySettings() { return settings; }

export function setFoleySettings(update: Partial<FoleySettings>) {
  settings = { ...settings, ...update, volume: Math.min(1, Math.max(0, update.volume ?? settings.volume)) };
  soundRecord.write(settings); // false when storage is blocked: the setting lasts this visit
  // Glide to the new volume rather than jump, so moving the slider while a sound rings does not click.
  if (master && context) master.gain.setTargetAtTime(settings.volume, context.currentTime, 0.02);
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}

/** The sound settings as React state, shared by Settings and the mat's mute chip. */
export function useFoleySettings() {
  return useSyncExternalStore(subscribe, foleySettings, () => DEFAULT_SETTINGS);
}

let context: AudioContext | null = null;
let master: GainNode | null = null;
let noise: AudioBuffer | null = null;
let voices = 0;

function audio() {
  if (typeof window === "undefined" || !settings.enabled || settings.volume <= 0) return null;
  // Older Safari only has the prefixed constructor.
  const Context = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Context) return null;
  if (!context) {
    try { context = new Context(); } catch (error) { softFailure("foley-audio-context", error); return null; }
    // Several cues can ring at once (playFoleyCues, up to MAX_VOICES), so a limiter keeps their sum from clipping.
    const limiter = context.createDynamicsCompressor();
    limiter.threshold.value = -10; limiter.ratio.value = 8; limiter.attack.value = 0.002; limiter.release.value = 0.12;
    master = context.createGain();
    master.gain.value = settings.volume;
    master.connect(limiter).connect(context.destination);
    noise = context.createBuffer(1, context.sampleRate, context.sampleRate);
    const data = noise.getChannelData(0);
    for (let index = 0; index < data.length; index += 1) data[index] = Math.random() * 2 - 1;
    // Browsers start audio suspended until the page is touched; resume on the next press anywhere.
    const resume = () => { void context?.resume(); };
    window.addEventListener("pointerdown", resume, { passive: true });
    window.addEventListener("keydown", resume);
  }
  if (context.state === "suspended") void context.resume();
  return context;
}

type Envelope = { at: number; attack?: number; hold?: number; decay: number; peak: number };

function envelope(ctx: AudioContext, { at, attack = 0.004, hold = 0, decay, peak }: Envelope) {
  const gain = ctx.createGain();
  // An exponential ramp cannot end at zero (Web Audio throws) or rise from it (it stays there): silence is a tiny gain.
  gain.gain.setValueAtTime(0.0001, at);
  gain.gain.exponentialRampToValueAtTime(Math.max(0.0002, peak), at + attack);
  if (hold) gain.gain.setValueAtTime(Math.max(0.0002, peak), at + attack + hold);
  gain.gain.exponentialRampToValueAtTime(0.0001, at + attack + hold + decay);
  gain.connect(master!);
  return gain;
}

type NoiseSpec = Envelope & { filter: BiquadFilterType; freq: number; freqEnd?: number; q?: number; flutter?: number };

function noiseBurst(ctx: AudioContext, spec: NoiseSpec) {
  const source = ctx.createBufferSource();
  source.buffer = noise;
  // Every burst shares one noise buffer: a random rate and start offset keep repeats from sounding identical.
  source.playbackRate.value = 0.8 + Math.random() * 0.4;
  const filter = ctx.createBiquadFilter();
  filter.type = spec.filter;
  filter.frequency.setValueAtTime(spec.freq, spec.at);
  if (spec.freqEnd) filter.frequency.exponentialRampToValueAtTime(spec.freqEnd, spec.at + (spec.attack ?? 0.004) + (spec.hold ?? 0) + spec.decay);
  filter.Q.value = spec.q ?? 0.8;
  const gain = envelope(ctx, spec);
  let tail: AudioNode = filter;
  if (spec.flutter) {
    // Paper tears and tape rips are not smooth: chop the amplitude with a fast square wave.
    const chopper = ctx.createGain();
    chopper.gain.value = 0.55;
    const lfo = ctx.createOscillator();
    lfo.type = "square"; lfo.frequency.value = spec.flutter;
    const depth = ctx.createGain(); depth.gain.value = 0.45;
    lfo.connect(depth).connect(chopper.gain);
    lfo.start(spec.at); lfo.stop(spec.at + 1.5);
    filter.connect(chopper);
    tail = chopper;
  }
  source.connect(filter);
  tail.connect(gain);
  const offset = Math.random() * 0.5;
  source.start(spec.at, offset, 0.9);
  track(source);
}

type ToneSpec = Envelope & { type: OscillatorType; freq: number; freqEnd?: number; lowpass?: number };

function tone(ctx: AudioContext, spec: ToneSpec) {
  const osc = ctx.createOscillator();
  osc.type = spec.type;
  osc.frequency.setValueAtTime(spec.freq, spec.at);
  const end = spec.at + (spec.attack ?? 0.004) + (spec.hold ?? 0) + spec.decay;
  if (spec.freqEnd) osc.frequency.exponentialRampToValueAtTime(spec.freqEnd, end);
  const gain = envelope(ctx, spec);
  if (spec.lowpass) {
    const filter = ctx.createBiquadFilter();
    filter.type = "lowpass"; filter.frequency.value = spec.lowpass;
    osc.connect(filter).connect(gain);
  } else osc.connect(gain);
  osc.start(spec.at);
  osc.stop(end + 0.05);
  track(osc);
}

function track(node: AudioScheduledSourceNode) {
  voices += 1;
  node.onended = () => { voices = Math.max(0, voices - 1); };
}

/** A desk bell: a few inharmonic partials that ring out. */
function bell(ctx: AudioContext, at: number, base: number, peak: number) {
  for (const [ratio, level, decay] of [[1, 1, 1.1], [2.76, 0.45, 0.6], [5.4, 0.22, 0.35], [8.9, 0.1, 0.2]] as const) {
    tone(ctx, { at, type: "sine", freq: base * ratio, peak: peak * level, decay });
  }
}

function stamp(ctx: AudioContext, at: number, size = 1) {
  tone(ctx, { at, type: "sine", freq: 150 * size, freqEnd: 52, peak: 0.85, decay: 0.16 });
  noiseBurst(ctx, { at, filter: "lowpass", freq: 900, peak: 0.5, decay: 0.06 });
  noiseBurst(ctx, { at: at + 0.004, filter: "bandpass", freq: 2400, q: 2, peak: 0.25, decay: 0.025 });
}

/** A short paper slap (a hit landing): a flat palm thump under a crisp crack, pitched by take (0 crisp … 2 a thud). */
function slap(ctx: AudioContext, at: number, intensity: number, take: number) {
  const pitch = [1.25, 1, 0.72][take] ?? 1;
  noiseBurst(ctx, { at, filter: "bandpass", freq: 2600 * pitch, q: 1.8, peak: 0.6 * intensity, attack: 0.001, decay: 0.045 });
  noiseBurst(ctx, { at, filter: "lowpass", freq: 700 * pitch, peak: 0.55 * intensity, attack: 0.002, decay: 0.09 });
  tone(ctx, { at, type: "sine", freq: 140 * pitch, freqEnd: 60, peak: 0.6 * intensity, decay: 0.1 });
}

const SOUNDS: Record<FoleySound, (ctx: AudioContext, at: number, intensity: number, variant: number) => void> = {
  slap: (ctx, at, intensity, variant) => slap(ctx, at, intensity, variant),
  stamp: (ctx, at, intensity) => stamp(ctx, at, intensity),
  tear: (ctx, at, intensity) => {
    noiseBurst(ctx, { at, filter: "bandpass", freq: 1600, freqEnd: 4200, q: 1.4, peak: 0.55 * intensity, attack: 0.01, decay: 0.12 + 0.12 * intensity, flutter: 70 });
    tone(ctx, { at, type: "sine", freq: 110, freqEnd: 60, peak: 0.55 * intensity, decay: 0.12 });
  },
  "tear-heavy": (ctx, at, intensity) => {
    noiseBurst(ctx, { at, filter: "bandpass", freq: 900, freqEnd: 3800, q: 1.1, peak: 0.75 * intensity, attack: 0.008, decay: 0.38, flutter: 52 });
    tone(ctx, { at, type: "sine", freq: 95, freqEnd: 38, peak: 0.95, decay: 0.3 });
    tone(ctx, { at, type: "sawtooth", freq: 70, freqEnd: 45, peak: 0.22, decay: 0.18, lowpass: 400 });
  },
  knockout: (ctx, at) => {
    // A filing drawer slammed shut, then the bell.
    noiseBurst(ctx, { at, filter: "lowpass", freq: 520, freqEnd: 140, peak: 0.9, attack: 0.006, decay: 0.42 });
    tone(ctx, { at, type: "sine", freq: 78, freqEnd: 36, peak: 1, decay: 0.45 });
    tone(ctx, { at, type: "triangle", freq: 523, peak: 0.12, decay: 0.7 });
    tone(ctx, { at, type: "triangle", freq: 787, peak: 0.08, decay: 0.55 });
    bell(ctx, at + 0.32, 1180, 0.32);
  },
  bell: (ctx, at) => bell(ctx, at, 1320, 0.22),
  card: (ctx, at, intensity) => noiseBurst(ctx, { at, filter: "highpass", freq: 2600, freqEnd: 5200, peak: 0.16 * intensity, attack: 0.02, decay: 0.08 }),
  shuffle: (ctx, at) => { for (let index = 0; index < 6; index += 1) noiseBurst(ctx, { at: at + index * 0.035, filter: "highpass", freq: 3000, peak: 0.1, decay: 0.03 }); },
  riffle: (ctx, at, intensity) => {
    // A deck riffled: two half-stacks flick down edge by edge (a quickening run of paper ticks, alternating sides),
    // then the bridge cascades them together and a tap squares the deck.
    const flicks = 16;
    for (let index = 0; index < flicks; index += 1) {
      const t = at + 0.3 * Math.pow(index / flicks, 0.8) + Math.random() * 0.006;
      noiseBurst(ctx, { at: t, filter: "bandpass", freq: 2400 + (index % 2) * 1100 + Math.random() * 500, q: 2.4, peak: (0.07 + Math.random() * 0.05) * intensity, attack: 0.001, decay: 0.014 });
    }
    noiseBurst(ctx, { at: at + 0.32, filter: "lowpass", freq: 700, freqEnd: 2600, peak: 0.13 * intensity, attack: 0.04, decay: 0.16 });
    noiseBurst(ctx, { at: at + 0.54, filter: "bandpass", freq: 1100, q: 1.6, peak: 0.14 * intensity, attack: 0.002, decay: 0.035 });
    tone(ctx, { at: at + 0.54, type: "sine", freq: 180, freqEnd: 110, peak: 0.12 * intensity, decay: 0.05 });
  },
  tick: (ctx, at) => noiseBurst(ctx, { at, filter: "bandpass", freq: 3200, q: 4, peak: 0.18, attack: 0.001, decay: 0.018 }),
  register: (ctx, at) => {
    noiseBurst(ctx, { at, filter: "bandpass", freq: 2800, q: 3, peak: 0.25, attack: 0.001, decay: 0.02 });
    noiseBurst(ctx, { at: at + 0.06, filter: "bandpass", freq: 2200, q: 3, peak: 0.25, attack: 0.001, decay: 0.02 });
    bell(ctx, at + 0.1, 1760, 0.18);
  },
  tape: (ctx, at) => noiseBurst(ctx, { at, filter: "bandpass", freq: 3400, freqEnd: 2200, q: 1.6, peak: 0.32, attack: 0.01, hold: 0.12, decay: 0.08, flutter: 95 }),
  rip: (ctx, at) => noiseBurst(ctx, { at, filter: "bandpass", freq: 2400, freqEnd: 5200, q: 1.2, peak: 0.38, attack: 0.005, decay: 0.16, flutter: 120 }),
  fanfare: (ctx, at) => {
    // A small brass certification: C, E, G, then the high C held.
    [523.25, 659.25, 783.99].forEach((freq, index) => {
      tone(ctx, { at: at + index * 0.09, type: "sawtooth", freq, peak: 0.16, decay: 0.12, lowpass: 2000 });
    });
    tone(ctx, { at: at + 0.27, type: "sawtooth", freq: 1046.5, peak: 0.2, hold: 0.25, decay: 0.4, lowpass: 2400 });
    tone(ctx, { at: at + 0.27, type: "sawtooth", freq: 523.25, peak: 0.12, hold: 0.25, decay: 0.4, lowpass: 1600 });
    stamp(ctx, at + 0.62, 1.1);
  },
  stapler: (ctx, at) => {
    for (const offset of [0, 0.13]) {
      tone(ctx, { at: at + offset, type: "sine", freq: 240, freqEnd: 95, peak: 0.6, decay: 0.08 });
      noiseBurst(ctx, { at: at + offset, filter: "bandpass", freq: 4200, q: 3, peak: 0.3, attack: 0.001, decay: 0.03 });
    }
  },
  slide: (ctx, at, intensity) => noiseBurst(ctx, { at, filter: "lowpass", freq: 500, freqEnd: 2200 * intensity, peak: 0.22, attack: 0.12, decay: 0.3 }),
  whoosh: (ctx, at) => noiseBurst(ctx, { at, filter: "bandpass", freq: 400, freqEnd: 3200, q: 1.2, peak: 0.3, attack: 0.06, decay: 0.12 }),
  chime: (ctx, at) => {
    tone(ctx, { at, type: "sine", freq: 660, freqEnd: 990, peak: 0.18, attack: 0.02, decay: 0.35 });
    tone(ctx, { at: at + 0.08, type: "sine", freq: 1320, peak: 0.1, decay: 0.5 });
  },
  victory: (ctx, at) => {
    [523.25, 659.25, 783.99, 1046.5, 783.99, 1046.5].forEach((freq, index) => {
      tone(ctx, { at: at + index * 0.11, type: "triangle", freq, peak: 0.24, hold: index === 5 ? 0.3 : 0, decay: index === 5 ? 0.6 : 0.12 });
    });
    bell(ctx, at + 0.62, 1568, 0.18);
  },
  defeat: (ctx, at) => {
    // The sad trombone, filed in triplicate.
    [[392, 370], [370, 349], [349, 262]].forEach(([from, to], index) => {
      tone(ctx, { at: at + index * 0.34, type: "sawtooth", freq: from, freqEnd: to, peak: 0.14, hold: index === 2 ? 0.35 : 0.12, decay: 0.18, lowpass: 900 });
    });
  },
  crackle: (ctx, at) => { for (let index = 0; index < 9; index += 1) noiseBurst(ctx, { at: at + Math.random() * 0.45, filter: "bandpass", freq: 1800 + Math.random() * 2500, q: 2, peak: 0.12 + Math.random() * 0.12, attack: 0.001, decay: 0.02 }); },
  laminator: (ctx, at) => {
    tone(ctx, { at, type: "sawtooth", freq: 110, peak: 0.12, attack: 0.05, hold: 0.35, decay: 0.15, lowpass: 600 });
    noiseBurst(ctx, { at, filter: "lowpass", freq: 1200, peak: 0.1, attack: 0.05, hold: 0.35, decay: 0.15 });
  },
  bloop: (ctx, at) => { tone(ctx, { at, type: "sine", freq: 320, freqEnd: 110, peak: 0.4, decay: 0.22 }); tone(ctx, { at: at + 0.12, type: "sine", freq: 260, freqEnd: 90, peak: 0.25, decay: 0.2 }); },
  zap: (ctx, at) => { tone(ctx, { at, type: "square", freq: 1400, freqEnd: 120, peak: 0.12, decay: 0.16, lowpass: 3000 }); noiseBurst(ctx, { at, filter: "highpass", freq: 3000, peak: 0.18, attack: 0.001, decay: 0.1, flutter: 160 }); },
  splash: (ctx, at) => noiseBurst(ctx, { at, filter: "lowpass", freq: 2400, freqEnd: 300, peak: 0.4, attack: 0.01, decay: 0.4 }),
  crumple: (ctx, at) => { for (let index = 0; index < 12; index += 1) noiseBurst(ctx, { at: at + index * 0.028 + Math.random() * 0.02, filter: "bandpass", freq: 1200 + Math.random() * 3200, q: 1.5, peak: 0.16, attack: 0.002, decay: 0.03 }); },
  buzzer: (ctx, at) => { stamp(ctx, at, 0.9); tone(ctx, { at: at + 0.08, type: "square", freq: 110, peak: 0.1, hold: 0.25, decay: 0.08, lowpass: 900 }); },
  snap: (ctx, at) => { noiseBurst(ctx, { at, filter: "bandpass", freq: 1500, q: 2, peak: 0.4, attack: 0.001, decay: 0.04 }); tone(ctx, { at, type: "sine", freq: 300, freqEnd: 150, peak: 0.3, decay: 0.06 }); },
};

/** Plays one sound now. Silent when sound is off, the page is hidden, or too many voices are already ringing. */
export function playFoley(sound: FoleySound, intensity = 1, delay = 0, variant = 0) {
  const ctx = audio();
  if (!ctx || !master || !noise || document.hidden || voices > MAX_VOICES) return;
  SOUNDS[sound](ctx, ctx.currentTime + 0.01 + delay / 1000, intensity, variant);
}

export function playFoleyCues(cues: FoleyCue[]) {
  for (const cue of cues) playFoley(cue.sound, cue.intensity, cue.delay, cue.variant);
}
