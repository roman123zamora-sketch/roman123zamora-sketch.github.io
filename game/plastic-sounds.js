// Original, deterministic Foley. Brief filtered contact noise excites a few
// inharmonic shell modes, with no reverb or sustained tonal layer.
const sampleRate = 24000;
const tap = (pitch, level, ring, edge = .29) => ({ pitch, level, ring, edge });
const cues = {
  move: tap(815, .31, .0078),
  capture: tap(735, .35, .009),
  castle: tap(780, .32, .0082),
  promote: tap(905, .32, .0082),
  capturePromote: tap(830, .35, .009),
  lift: tap(900, .098, .0048),
  check: tap(1050, .26, .0095, .24),
  wrong: tap(675, .105, .0055, .13),
  hover: tap(1030, .042, .0038, .22),
  button: tap(935, .14, .0053),
  "toggle-on": tap(960, .14, .0055),
  "toggle-off": tap(820, .13, .0053),
  open: tap(880, .14, .0055),
  close: tap(820, .13, .0054),
  queue: tap(960, .105, .005),
  release: tap(780, .095, .005),
  clock: tap(1060, .065, .0044, .18),
  setup: tap(760, .16, .007),
  mate: tap(640, .33, .021, .22),
  solved: tap(725, .25, .014, .22),
  ending: tap(595, .30, .019, .21),
  draw: tap(665, .26, .017, .21),
  "grade-forced-move": tap(785, .14, .008, .20),
  "grade-book-move": tap(905, .16, .013, .20),
  "grade-blunder": tap(465, .25, .017, .18),
  "grade-bad": tap(555, .21, .012, .19),
  "grade-inaccuracy": tap(690, .17, .008, .23),
  "grade-good": tap(835, .16, .006, .25),
  "grade-excellent": tap(1040, .17, .009, .23),
  "grade-best-move": tap(1260, .19, .012, .21),
  "grade-brilliant": tap(1475, .20, .018, .19),
  "grade-great": tap(1170, .20, .016, .19),
  "grade-miss": tap(730, .2, .014, .13)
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
  const { pitch, level, ring, edge } = cue;
  const { tuning, dynamics } = placementVariants[variant];
  const duration = ring * 5;
  const samples = new Float32Array(Math.ceil(duration * sampleRate));
  let seed = 31741 + variant * 4567;
  let filtered = 0;
  for (let i = 0; i < samples.length; i++) {
    const t = i / sampleRate;
    const phase = 2 * Math.PI * t * pitch * tuning;
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const noise = seed / 2147483648 - 1;
    filtered += .25 * (noise - filtered);
    const impact = filtered * edge * Math.exp(-t / .0015);
    const body = .46 * Math.sin(phase) * Math.exp(-t / ring)
      + .25 * Math.sin(phase * 1.68) * Math.exp(-t / (ring * .51))
      + .08 * Math.sin(phase * 2.36) * Math.exp(-t / (ring * .25));
    const attack = Math.min(1, t / .00075);
    const fade = Math.min(1, (samples.length - 1 - i) / (sampleRate * .01));
    samples[i] = (impact + body) * attack * fade * fade * level * dynamics;
  }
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
