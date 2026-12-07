// A compact contact pulse excites two damped resonances in the piece and
// board. Filtered vibration fills out the body of the knock without room tone.
const sampleRate = 48000;
const contact = (pitch, level, decay = .009, hardness = .22) => ({ pitch, level, decay, hardness });
const events = {
  move: [[0, contact(548, .40, .009, .31)]],
  capture: [[0, contact(474, .43, .0105, .35)], [.009, contact(612, .13, .0055, .24)]],
  castle: [[0, contact(548, .39, .009, .31)], [.044, contact(497, .25, .009, .29)]],
  lift: [[0, contact(730, .085, .004)]],
  wrong: [[0, contact(290, .13, .006, .12)]],
  button: [[0, contact(770, .105, .0048)]],
  "toggle-on": [[0, contact(952, .105, .0045)]],
  "toggle-off": [[0, contact(607, .10, .005)]],
  open: [[0, contact(740, .10, .005)], [.023, contact(920, .065, .005)]],
  close: [[0, contact(546, .105, .0055)]],
  clock: [[0, contact(1510, .17, .0038, .42)]],
  setup: [[0, contact(570, .20)], [.052, contact(825, .17, .010)]],
  ending: [[0, contact(520, .21, .010)], [.061, contact(352, .15, .012)]],
  draw: [[0, contact(482, .17)], [.059, contact(451, .12)]],
  check: [[0, contact(1075, .19, .0052, .34)]],
  promote: [[0, contact(875, .19, .008)]],
  mate: [[0, contact(506, .20, .008)], [.032, contact(412, .11, .009)]],
  solved: [[0, contact(775, .16, .009)], [.034, contact(1024, .14, .011)]]
};
const badges = {
  "forced-move": 515, "book-move": 635, blunder: 295, bad: 353, inaccuracy: 455,
  good: 660, excellent: 761, "best-move": 874, brilliant: 1047, great: 940, miss: 415
};
for (const [name, pitch] of Object.entries(badges)) {
  events["grade-" + name] = [[0, contact(pitch, .11, .007, .17)]];
}

export const woodenCueNames = Object.keys(events);
const tuning = [1, .976, 1.024, .992];
const cache = new Map();

function strike({ pitch, level, decay, hardness }, variant) {
  const samples = new Float32Array(Math.ceil(sampleRate * Math.max(.041, decay * 8)));
  const modes = [[1, .48, .58], [1.91, .27, .32]].map(([ratio, gain, life]) => {
    const angle = 2 * Math.PI * pitch * tuning[variant] * ratio / sampleRate;
    const radius = Math.exp(-1 / (sampleRate * decay * life));
    return { drive: gain * Math.sin(angle), coefficient: 2 * radius * Math.cos(angle),
      damping: radius * radius, previous: 0, older: 0 };
  });
  let seed = 48791 + pitch * 373;
  let edge = 0, middle = 0, low = 0, dc = 0, peak = 0;
  for (let i = 1; i < samples.length; i++) {
    const t = i / sampleRate;
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    edge += .32 * (seed / 2147483648 - 1 - edge);
    middle += .17 * (edge - middle);
    low += .032 * (middle - low);
    const vibration = middle - low;
    const attack = Math.min(1, t / .00038);
    const pressure = attack * Math.exp(-t / .00086);
    const impact = (edge - middle) * hardness * pressure;
    const board = vibration * .78 * attack * Math.exp(-t / (decay * .78));
    let resonance = 0;
    for (const mode of modes) {
      const value = mode.coefficient * mode.previous - mode.damping * mode.older +
        mode.drive * pressure * (.12 + vibration * .67);
      mode.older = mode.previous;
      mode.previous = value;
      resonance += value;
    }
    const dry = impact + board + resonance;
    dc += .019 * (dry - dc);
    const fade = Math.min(1, (samples.length - i - 1) / (sampleRate * .009));
    samples[i] = (dry - dc) * fade;
    peak = Math.max(peak, Math.abs(samples[i]));
  }
  const gain = level / peak;
  for (let i = 0; i < samples.length; i++) samples[i] *= gain;
  return samples;
}

export function placementCue(move) {
  if (move.special?.startsWith("castle")) return "castle";
  return move.captured || move.special === "enpassant" ? "capture" : "move";
}

export function boardSound(move, after, completion) {
  const name = placementCue(move);
  const accents = [];
  let next = name === "castle" ? .093 : name === "capture" ? .048 : .041;
  if (move.promotion) {
    accents.push(["promote", next]);
    next += .039;
  }
  if (completion === "solved") accents.push(["solved", next + .018]);
  else if (after?.status === "checkmate") accents.push(["mate", next + .024]);
  else if (after?.status === "draw" || after?.status === "stalemate") accents.push(["draw", next + .018]);
  else if (after?.terminal) accents.push(["ending", next + .018]);
  else if (after?.status === "check" ||
    Object.values(after?.checkedColors ?? {}).some(side => side !== move.color)) accents.push(["check", next]);
  return { name, accents };
}

export function woodenSample(name, variation = 0, accents = []) {
  const variant = name === "move" ? variation % tuning.length : 0;
  const key = JSON.stringify([name, variant, accents]);
  if (cache.has(key)) return cache.get(key);
  const layers = [[name, 0], ...accents].flatMap(([cue, delay]) => events[cue].map(([offset, voice]) =>
    [Math.round((delay + offset) * sampleRate), strike(voice, cue === name ? variant : 0)]));
  const samples = new Float32Array(Math.max(...layers.map(([offset, voice]) => offset + voice.length)));
  for (const [offset, voice] of layers) {
    voice.forEach((value, index) => { samples[offset + index] += value; });
  }
  const sample = { sampleRate, samples, duration: samples.length / sampleRate };
  cache.set(key, sample);
  return sample;
}

export function preloadWoodenSounds() {
  for (let variation = 0; variation < tuning.length; variation++) woodenSample("move", variation);
  for (const cue of ["capture", "castle", "check", "ending", "setup", "clock"]) woodenSample(cue);
  for (const move of [{}, {captured:true}, {special:"castleK"}]) {
    const { name, accents } = boardSound(move, {status:"check"});
    woodenSample(name, 0, accents);
  }
}

export function woodenSampleUrl({ sampleRate, samples }) {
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
