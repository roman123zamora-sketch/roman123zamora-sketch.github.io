// Original dry wood synthesis. A short filtered impact excites several
// inharmonic modes. The higher modes die first, leaving the board's low knock.
const sampleRate = 48000;
const contact = (pitch, level, decay = .009, hardness = .22) => ({ pitch, level, decay, hardness });
const events = {
  move: [[0, contact(400, .40, .009, .40)]],
  capture: [[0, contact(322, .43, .011, .46)], [.019, contact(510, .19, .006, .38)]],
  castle: [[0, contact(400, .39, .009, .40)], [.044, contact(355, .25, .009, .35)]],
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
  check: [[0, contact(945, .20, .006, .36)]],
  promote: [[0, contact(875, .19, .008)]],
  mate: [[0, contact(421, .23, .011)], [.038, contact(315, .14, .013)]],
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
  const modes = [
    [.69, .32, .66], [1, .49, .57], [1.76, .24, .34], [2.51, .18, .21], [4.21, .075, .14]
  ].map(([ratio, gain, life]) => [2 * Math.PI * pitch * tuning[variant] * ratio, gain, decay * life]);
  let seed = 48791 + pitch * 373 + variant * 323;
  let edge = 0, mid = 0, low = 0, peak = 0;
  for (let i = 1; i < samples.length; i++) {
    const t = i / sampleRate;
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    edge += .31 * (seed / 2147483648 - 1 - edge);
    mid += .19 * (edge - mid);
    low += .065 * (mid - low);
    // The contact pulse hits first. Damped low modes and a little board
    // vibration follow, so the tail drops quickly without a pitched ring.
    const snap = (edge - mid) * 1.8 * Math.exp(-t / .00145);
    const knock = (mid - low * .72) * 2.5 * Math.exp(-t / .0036);
    const impact = (snap + knock) * hardness;
    let body = 0;
    for (const [frequency, gain, life] of modes) {
      body += Math.sin(frequency * t) * gain * Math.exp(-t / life);
    }
    const fade = Math.min(1, (samples.length - i - 1) / (sampleRate * .009));
    samples[i] = (body + impact) * Math.min(1, t / .00028) * fade;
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
  let next = name === "castle" ? .093 : name === "capture" ? .055 : .043;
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
