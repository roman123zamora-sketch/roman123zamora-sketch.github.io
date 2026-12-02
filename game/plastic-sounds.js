// A short contact excites the shell and board independently. Each voice uses
// a different balance of mass, air, and edge so it keeps its own character.
const sampleRate = 48000;
const tap = (pitch, peak, ring, edge = .32, mass = .38) => ({ pitch, peak, ring, edge, mass });
const cues = {
  move: tap(780, .44, .009, .37, .43),
  capture: tap(680, .48, .012, .49, .53),
  castle: tap(725, .45, .012, .32, .52),
  promote: tap(910, .44, .012, .33, .32),
  capturePromote: tap(795, .48, .013, .43, .55),
  lift: tap(960, .16, .0045, .45, .15),
  check: tap(1110, .41, .011, .39, .42),
  wrong: tap(565, .17, .0065, .18, .64),
  hover: tap(1260, .064, .004, .61, .10),
  button: tap(1040, .19, .0057, .48, .26),
  "toggle-on": tap(1180, .19, .006, .45, .19),
  "toggle-off": tap(825, .17, .0055, .29, .36),
  open: tap(980, .19, .007, .35, .32),
  close: tap(730, .18, .006, .42, .45),
  queue: tap(1150, .18, .0054, .46, .24),
  release: tap(810, .16, .0052, .30, .30),
  clock: tap(1420, .12, .004, .48, .13),
  setup: tap(780, .24, .009, .25, .47),
  mate: tap(550, .47, .023, .34, .74),
  solved: tap(965, .35, .015, .28, .34),
  ending: tap(490, .43, .021, .27, .75),
  draw: tap(635, .36, .017, .24, .62),
  "grade-forced-move": tap(780, .24, .008, .27, .39),
  "grade-book-move": tap(895, .28, .012, .32, .33),
  "grade-blunder": tap(510, .37, .015, .46, .74),
  "grade-bad": tap(580, .31, .012, .41, .62),
  "grade-inaccuracy": tap(675, .26, .009, .36, .45),
  "grade-good": tap(850, .24, .007, .29, .36),
  "grade-excellent": tap(1045, .27, .009, .30, .31),
  "grade-best-move": tap(1190, .30, .012, .25, .29),
  "grade-brilliant": tap(1370, .34, .016, .20, .24),
  "grade-great": tap(1070, .31, .014, .24, .35),
  "grade-miss": tap(690, .31, .014, .19, .57)
};

// Small differences in weight and pitch keep successive landings natural.
const placementVariants = [
  { tuning: 1, dynamics: 1 },
  { tuning: .957, dynamics: .98 },
  { tuning: 1.05, dynamics: .99 },
  { tuning: .984, dynamics: 1.01 }
];
const cache = new Map();

export function plasticSample(name, variation = 0) {
  const variant = name === "move" ? variation % placementVariants.length : 0;
  const key = name + ":" + variant;
  if (cache.has(key)) return cache.get(key);
  const cue = cues[name];
  if (!cue) throw new Error("Unknown plastic sound: " + name);
  const { pitch, peak, ring, edge, mass } = cue;
  const { tuning, dynamics } = placementVariants[variant];
  const duration = ring * 5;
  const samples = new Float32Array(Math.ceil(duration * sampleRate));
  const modes = [
    [.53, mass * .58, .69], [1, .48, 1], [1.43, .28, .61],
    [2.21, .16, .36], [3.37, .09, .19]
  ].map(([ratio, gain, decay]) => ({
    angular: 2 * Math.PI * pitch * tuning * ratio, gain, decay: ring * decay
  }));
  let seed = 31741 + variant * 4567 + Math.round(pitch) * 101;
  let fast = 0;
  let slow = 0;
  let measuredPeak = 0;
  for (let i = 1; i < samples.length; i++) {
    const t = i / sampleRate;
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const noise = seed / 2147483648 - 1;
    fast += .39 * (noise - fast);
    slow += .085 * (fast - slow);
    const strike = (fast - slow * .58) * edge * Math.exp(-t / .00165);
    let body = 0;
    for (const mode of modes) {
      body += mode.gain * Math.sin(mode.angular * t) * Math.exp(-t / mode.decay);
    }
    // A tiny surface return rounds the attack into one tactile contact.
    const reflectedTime = t - .0024;
    const reflection = reflectedTime > 0 ?
      Math.sin(modes[1].angular * reflectedTime) * Math.exp(-reflectedTime / .0023) * mass * .11 : 0;
    const attack = Math.min(1, t / .00042);
    const fade = Math.min(1, (samples.length - 1 - i) / (sampleRate * .008));
    samples[i] = (strike + body + reflection) * attack * fade * fade;
    measuredPeak = Math.max(measuredPeak, Math.abs(samples[i]));
  }
  const gain = peak * dynamics / measuredPeak;
  for (let i = 0; i < samples.length; i++) samples[i] *= gain;
  const sample = { sampleRate, samples, duration };
  cache.set(key, sample);
  return sample;
}

export function plasticSampleUrl({ sampleRate, samples }) {
  const bytes = new Uint8Array(44 + samples.length * 2);
  const wav = new DataView(bytes.buffer);
  for (const [offset, label] of [[0, "RIFF"], [8, "WAVE"], [12, "fmt "], [36, "data"]]) {
    bytes.set([...label].map(character => character.charCodeAt(0)), offset);
  }
  for (const [offset, value] of [[4, bytes.length - 8], [16, 16], [24, sampleRate], [28, sampleRate * 2], [40, samples.length * 2]]) {
    wav.setUint32(offset, value, true);
  }
  for (const [offset, value] of [[20, 1], [22, 1], [32, 2], [34, 16]]) wav.setUint16(offset, value, true);
  samples.forEach((value, index) => wav.setInt16(44 + index * 2, Math.round(value * 32767), true));
  return URL.createObjectURL(new Blob([bytes], { type: "audio/wav" }));
}
