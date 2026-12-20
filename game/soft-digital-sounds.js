// Original stone-on-board impacts are synthesized locally; no audio assets are fetched.
const sampleRate = 48000;
const tone = (pitch, level, milliseconds, body = 0, texture = 0) => ({ pitch, level, milliseconds, body, texture });
// The tail is the low note of the finish. The start inverts the same fourth.
const signaturePitch = 988;
const crestPitch = signaturePitch * 4 / 3;
const checkPitch = signaturePitch * 1.5;
const stoneContact = (pitch, level, milliseconds, weight, seed) =>
  ({ pitch, level, milliseconds, weight, seed });
// A lighter piece lifts clear just before the shoulder of the capturing piece lands.
const tap = stoneContact(1, .213, 44, .70, 874);
const glancingContact = stoneContact(1.16, .091, 21, .23, 139);
const captureContact = stoneContact(.92, .227, 48, .79, 516);
const rookContact = stoneContact(.96, .172, 40, .59, 246);
const clockTick = tone(1940, .12, 17, 0, .22);
const events = {
  move: [[0, tap]],
  finalImpact: [[0, stoneContact(.87, .238, 47, .91, 570)]],
  capture: [[0, glancingContact], [.016, captureContact]],
  check: [[0, tone(checkPitch, .215, 32)]],
  castle: [[0, tap], [.049, rookContact]],
  promote: [[0, tone(signaturePitch, .16, 42, .075)], [.047, tone(checkPitch, .145, 51, .04)]],
  mate: [[0, tone(crestPitch, .20, 43, .045)], [.053, tone(signaturePitch, .175, 57)]],
  clock: [[0, clockTick], [.041, clockTick], [.082, clockTick]],
  lift: [[0, tone(680, .083, 31)]],
  illegal: [[0, { buzzer: true, level: .14, milliseconds: 106 }]],
  wrong: [[0, tone(449, .12, 43, .08)]],
  button: [[0, tone(875, .10, 29, .06)]],
  "toggle-on": [[0, tone(1040, .105, 31)]],
  "toggle-off": [[0, tone(680, .10, 31)]],
  open: [[0, tone(720, .09, 31)], [.032, tone(915, .065, 32)]],
  close: [[0, tone(605, .10, 37)]],
  setup: [[0, tone(signaturePitch, .13, 34)], [.043, tone(crestPitch, .115, 39)]],
  ending: [[0, tone(590, .17, 44)], [.052, tone(450, .13, 57)]],
  draw: [[0, tone(555, .14, 45)], [.052, tone(518, .11, 52)]],
  solved: [[0, tone(signaturePitch * .8, .135, 37)], [.048, tone(signaturePitch, .105, 45)]]
};
const badges = {
  "forced-move": 515, "book-move": 635, blunder: 295, bad: 353, inaccuracy: 455,
  good: 660, excellent: 761, "best-move": 874, brilliant: 1047, great: 940, tricky: 826, miss: 415
};
for (const [name, pitch] of Object.entries(badges)) {
  events["grade-" + name] = [[0, tone(pitch, .10, 36)]];
}

export const digitalCueNames = Object.keys(events);
const tuning = [1, .983, 1.018, .992];
const cache = new Map();

function normalize(samples, peak, level) {
  const gain = level / peak;
  for (let i = 1; i < samples.length - 1; i++) samples[i] *= gain;
  return samples;
}

function stonePulse({ pitch, level, milliseconds, weight, seed }, variant) {
  const samples = new Float32Array(Math.round(sampleRate * milliseconds / 1000));
  // Felt under the base rounds off the impact; the short stone modes still
  // color the contact without the bright edge of bare stone hitting the board.
  const modes = [
    [426, weight * .43, 4.8], [909, weight * .36, 4.0], [1579, .28, 2.7],
    [2393, .14, 1.8], [3371, .065, 1.1], [4741, .026, .70]
  ].map(([frequency, amplitude, decay]) => ({
    step: 2 * Math.PI * frequency * pitch * tuning[variant] / sampleRate,
    amplitude, damping: 1000 / (decay * sampleRate)
  }));
  let peak = 0, lowPass = 0, floor = 0, noise = seed + variant * 193;
  for (let i = 1; i < samples.length - 1; i++) {
    noise = (Math.imul(noise, 1664525) + 1013904223) >>> 0;
    lowPass += .28 * (noise / 2147483648 - 1 - lowPass);
    floor += .11 * (lowPass - floor);
    const grain = (lowPass - floor) * .15 * Math.exp(-i / 44);
    const body = modes.reduce((sum, { step, amplitude, damping }, mode) =>
      sum + amplitude * Math.sin(step * i + mode * .71) * Math.exp(-damping * i), 0);
    const attack = Math.sin(Math.PI / 2 * Math.min(1, i / 40)) ** 2;
    const fade = Math.min(1, (samples.length - 1 - i) / 144);
    samples[i] = attack * fade * (body + grain);
    peak = Math.max(peak, Math.abs(samples[i]));
  }
  return normalize(samples, peak, level);
}

// A steady, harmonically rich pulse with slight mains-like flutter, rather
// than a falling note. The quick gate sounds like releasing a real buzzer.
function buzzerPulse({ level, milliseconds }) {
  const samples = new Float32Array(Math.round(sampleRate * milliseconds / 1000));
  const duration = (samples.length - 1) / sampleRate;
  const harmonics = [.80, .50, .26, -.045, -.15, -.09, .065, .055, -.045];
  let peak = 0;
  for (let i = 1; i < samples.length - 1; i++) {
    const t = i / sampleRate;
    const phase = 2 * Math.PI * 173 * t;
    const envelope = Math.sin(Math.PI / 2 * Math.min(1, t / .003)) ** 2 *
      Math.sin(Math.PI / 2 * Math.min(1, (duration - t) / .007)) ** 2;
    const flutter = .86 + .14 * Math.cos(2 * Math.PI * 62 * t);
    const signal = harmonics.reduce((sum, amplitude, n) =>
      sum + amplitude * Math.sin(phase * (n + 1) + n * .2), 0);
    samples[i] = envelope * flutter * signal;
    peak = Math.max(peak, Math.abs(samples[i]));
  }
  return normalize(samples, peak, level);
}

function renderVoice(voice, variant) {
  if (voice.buzzer) return buzzerPulse(voice);
  if (voice.weight != null) return stonePulse(voice, variant);
  return pulse(voice, variant);
}

function pulse({ pitch, level, milliseconds, body, texture }, variant) {
  const samples = new Float32Array(Math.round(sampleRate * milliseconds / 1000));
  const angular = 2 * Math.PI * pitch / sampleRate;
  const attackSamples = Math.round(sampleRate * (texture ? .00072 : .0015));
  const sustainSamples = samples.length - attackSamples - 1;
  let peak = 0, seed = 46801 + pitch * 37 + variant, smoothed = 0, bodyNoise = 0;
  for (let i = 1; i < samples.length - 1; i++) {
    const attack = Math.sin(Math.PI / 2 * Math.min(1, i / attackSamples)) ** 2;
    const remaining = 1 - Math.max(0, i - attackSamples) / sustainSamples;
    const envelope = attack * remaining ** 3;
    const upper = body * Math.sin(2 * angular * i) * Math.exp(-i / (sampleRate * .005));
    let impact = 0;
    if (texture && i < 288) {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
      smoothed += .39 * (seed / 2147483648 - 1 - smoothed);
      bodyNoise += .085 * (smoothed - bodyNoise);
      impact = (smoothed - bodyNoise * .8) * texture * attack * (1 - i / 288) ** 3;
    }
    samples[i] = (Math.sin(angular * i) + upper) * envelope + impact;
    peak = Math.max(peak, Math.abs(samples[i]));
  }
  return normalize(samples, peak, level);
}

// The network can resend a committed snapshot during clock sync or reconnect.
export const matchSoundKey = ({ matchId, startedAt }) => `${matchId}:${startedAt ?? ""}`;

export function createMatchSoundTracker() {
  const games = new Map();
  return {
    state(match, moves, attached) {
      const key = matchSoundKey(match);
      const previous = games.get(key);
      const revision = match.revision;
      if (previous?.revision != null && revision != null && revision <= previous.revision) return;
      const entry = { revision: revision ?? previous?.revision, length: moves.length, finished: previous?.finished || (!attached && match.state.terminal) };
      if (!previous && games.size >= 64) games.delete(games.keys().next().value);
      games.set(key, entry);
      if (!previous && !moves.length && !match.state.terminal) return "setup";
      if (!previous || !attached || previous.finished) return;
      if (moves.length > previous.length) {
        if (match.state.terminal) entry.finished = true;
        return "move";
      }
      if (moves.length < previous.length) return "lift";
    },
    result(match, result) {
      if (match?.matchId !== result.matchId || result.result === "aborted") return;
      const entry = games.get(matchSoundKey(match));
      if (!entry || entry.finished) return;
      entry.finished = true;
      return result.result === "draw" ? "draw" : "ending";
    }
  };
}

export function placementCue(move) {
  if (move.special?.startsWith("castle")) return "castle";
  return move.captured || move.special === "enpassant" ? "capture" : "move";
}

export function boardSound(move, after, completion) {
  const placement = placementCue(move);
  const mate = after?.status === "checkmate" && completion !== "solved";
  const name = mate && placement === "move" ? "finalImpact" : placement;
  const accents = [];
  let next = name === "castle" ? .104 : name === "capture" ? .074 : .055;
  if (move.promotion) {
    accents.push(["promote", next]);
    next += .098;
  }
  if (completion === "solved") accents.push(["solved", next + .018]);
  else if (mate) accents.push(["mate", next + .024]);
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
    [Math.round((delay + offset) * sampleRate), renderVoice(voice, cue === name ? variant : 0)]));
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
  for (const cue of ["capture", "castle", "check", "ending", "setup", "clock", "finalImpact", "mate", "promote"]) digitalSample(cue);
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
