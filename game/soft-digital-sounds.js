// Short, dry sine voices with a little soft upper partial on the board pulses.
const sampleRate = 48000;
const tone = (pitch, level, milliseconds, body = 0) => ({ pitch, level, milliseconds, body });
const events = {
  move: [[0, tone(720, .38, 53, .14)]],
  capture: [[0, tone(570, .37, 65, .20)]],
  check: [[0, tone(1290, .21, 37)]],
  castle: [[0, tone(720, .37, 51, .14)], [.047, tone(658, .24, 48, .12)]],
  promote: [[0, tone(810, .16, 39)], [.047, tone(1080, .145, 48)]],
  mate: [[0, tone(810, .20, 41)], [.051, tone(540, .15, 59)]],
  clock: [[0, tone(1830, .15, 26, .08)]],
  lift: [[0, tone(680, .083, 31)]],
  wrong: [[0, tone(449, .12, 43, .08)]],
  button: [[0, tone(875, .10, 29, .06)]],
  "toggle-on": [[0, tone(1040, .105, 31)]],
  "toggle-off": [[0, tone(680, .10, 31)]],
  open: [[0, tone(720, .09, 31)], [.032, tone(915, .065, 32)]],
  close: [[0, tone(605, .10, 37)]],
  setup: [[0, tone(630, .17, 48)], [.054, tone(840, .15, 53)]],
  ending: [[0, tone(590, .17, 44)], [.052, tone(450, .13, 57)]],
  draw: [[0, tone(555, .14, 45)], [.052, tone(518, .11, 52)]],
  solved: [[0, tone(780, .15, 39)], [.048, tone(990, .12, 51)]]
};
const badges = {
  "forced-move": 515, "book-move": 635, blunder: 295, bad: 353, inaccuracy: 455,
  good: 660, excellent: 761, "best-move": 874, brilliant: 1047, great: 940, miss: 415
};
for (const [name, pitch] of Object.entries(badges)) {
  events["grade-" + name] = [[0, tone(pitch, .10, 36)]];
}

export const digitalCueNames = Object.keys(events);
const tuning = [1, .976, 1.024, .992];
const cache = new Map();

function pulse({ pitch, level, milliseconds, body }, variant) {
  const samples = new Float32Array(Math.round(sampleRate * milliseconds / 1000));
  const angular = 2 * Math.PI * pitch * tuning[variant] / sampleRate;
  const attackSamples = Math.round(sampleRate * (milliseconds < 30 ? .00085 : .0015));
  const sustainSamples = samples.length - attackSamples - 1;
  let peak = 0;
  for (let i = 1; i < samples.length - 1; i++) {
    const attack = Math.sin(Math.PI / 2 * Math.min(1, i / attackSamples)) ** 2;
    const remaining = 1 - Math.max(0, i - attackSamples) / sustainSamples;
    const envelope = attack * remaining ** 3;
    const upper = body * Math.sin(2 * angular * i) * Math.exp(-i / (sampleRate * .005));
    samples[i] = (Math.sin(angular * i) + upper) * envelope;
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
  let next = name === "castle" ? .091 : name === "capture" ? .045 : .034;
  if (move.promotion) {
    accents.push(["promote", next]);
    next += .098;
  }
  if (completion === "solved") accents.push(["solved", next + .018]);
  else if (after?.status === "checkmate") accents.push(["mate", next + .024]);
  else if (after?.status === "draw" || after?.status === "stalemate") accents.push(["draw", next + .018]);
  else if (after?.terminal) accents.push(["ending", next + .018]);
  else if (after?.status === "check" ||
    Object.values(after?.checkedColors ?? {}).some(side => side !== move.color)) accents.push(["check", next]);
  return { name, accents };
}

export function digitalSample(name, variation = 0, accents = []) {
  const variant = name === "move" ? variation % tuning.length : 0;
  const key = JSON.stringify([name, variant, accents]);
  if (cache.has(key)) return cache.get(key);
  const layers = [[name, 0], ...accents].flatMap(([cue, delay]) => events[cue].map(([offset, voice]) =>
    [Math.round((delay + offset) * sampleRate), pulse(voice, cue === name ? variant : 0)]));
  const samples = new Float32Array(Math.max(...layers.map(([offset, voice]) => offset + voice.length)));
  for (const [offset, voice] of layers) {
    voice.forEach((value, index) => { samples[offset + index] += value; });
  }
  const sample = { sampleRate, samples, duration: samples.length / sampleRate };
  cache.set(key, sample);
  return sample;
}

export function preloadDigitalSounds() {
  for (let variation = 0; variation < tuning.length; variation++) digitalSample("move", variation);
  for (const cue of ["capture", "castle", "check", "ending", "setup", "clock"]) digitalSample(cue);
  for (const move of [{}, {captured:true}, {special:"castleK"}]) {
    const { name, accents } = boardSound(move, {status:"check"});
    digitalSample(name, 0, accents);
  }
}

export function digitalSampleUrl({ sampleRate, samples }) {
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
