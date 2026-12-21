// Original stone-on-board impacts are synthesized locally; no audio assets are fetched.
const sampleRate = 48000;
// Four pitches give the interface, match, and feedback tones a common voice
// without making every action sound like the same beep.
const tonic = 587.33;
const third = 698.46;
const fourth = 783.99;
const fifth = 880;
const octave = 1174.66;
const tone = (pitch, level, milliseconds, attack = 3.0, color = .12) =>
  ({ pitch, level, milliseconds, attack, color });
const stoneContact = (pitch, level, milliseconds, weight) => ({ pitch, level, milliseconds, weight });
const tap = stoneContact(1, .186, 44, .70);
const glancingContact = stoneContact(1.10, .076, 21, .22);
const captureContact = stoneContact(.92, .199, 48, .85);
const rookContact = stoneContact(.87, .163, 42, .55);
const clockTick = tone(1421, .071, 20, 1.5, .21);
const events = {
  move: [[0, tap]],
  finalImpact: [[0, stoneContact(.82, .215, 51, 1)]],
  capture: [[0, glancingContact], [.017, captureContact]],
  check: [[0, tone(1110, .139, 47, 1.8, .23)]],
  castle: [[0, tap], [.049, rookContact]],
  promote: [[0, tone(fourth, .116, 62)], [.035, tone(octave, .097, 76, 4)]],
  mate: [[0, tone(octave, .145, 73, 2.8, .17)], [.048, tone(fourth, .126, 94, 4)], [.087, tone(tonic, .110, 99, 5)]],
  "mate-win": [[0, tone(octave, .143, 58, 2.8, .17)], [.042, tone(fifth, .112, 65)], [.084, tone(octave * 1.5, .101, 91, 5)]],
  "mate-loss": [[0, tone(octave, .139, 58, 2.8, .17)], [.042, tone(third, .111, 72)], [.088, tone(tonic * .5, .104, 98, 5)]],
  clock: [[0, clockTick], [.044, clockTick], [.088, clockTick]],
  lift: [[0, tone(747, .063, 30, 6, .06)]],
  illegal: [[0, { buzzer: true, level: .129, milliseconds: 111 }]],
  wrong: [[0, tone(523.25, .073, 51, 4.4)], [.030, tone(440, .045, 59, 4.4)]],
  button: [[0, tone(910, .062, 27, 1.7, .17)]],
  "toggle-on": [[0, tone(fifth, .071, 40, 2.8, .19)]],
  "toggle-off": [[0, tone(tonic, .067, 37, 2.1)]],
  open: [[0, tone(tonic, .060, 44)], [.022, tone(fourth, .052, 52, 4.2)]],
  close: [[0, tone(fourth, .050, 36)], [.020, tone(tonic, .060, 45, 4.0)]],
  setup: [[0, tone(tonic, .105, 66)], [.045, tone(fourth, .100, 61)], [.085, tone(fifth, .078, 67)]],
  ending: [[0, tone(third, .091, 64)], [.040, tone(tonic, .108, 80)]],
  win: [[0, tone(tonic, .111, 59)], [.048, tone(fifth, .118, 68)], [.089, tone(octave, .102, 96, 4)]],
  loss: [[0, tone(fourth, .108, 69)], [.042, tone(third, .082, 79)], [.084, tone(tonic * .5, .079, 101, 6)]],
  draw: [[0, tone(fourth, .086, 67)], [.038, tone(fourth * .5, .098, 95, 5)]],
  solved: [[0, tone(third, .106, 58)], [.041, tone(octave, .100, 72, 3.6, .17)]]
};
const badges = {
  "forced-move": [tonic,.03], "book-move": [fourth,.04],
  blunder: [329.63,.19,47], bad: [392,.16,44], inaccuracy: [466.16,.10,43],
  good: [third,.08], excellent: [fifth,.10], "best-move": [octave,.17],
  brilliant: [1396.91,.19,50], great: [1046.50,.14,43], tricky: [830.61,.22], miss: [415.30,.22,47]
};
for (const [name, [pitch, color, duration = 38]] of Object.entries(badges)) {
  events["grade-" + name] = [[0, tone(pitch, .072, duration, 2.5, color)]];
}

export const digitalCueNames = Object.keys(events);
const tuning = [1, .983, 1.018, .992];
const cache = new Map();

function normalize(samples, peak, level) {
  const gain = level / peak;
  for (let i = 1; i < samples.length - 1; i++) samples[i] *= gain;
  return samples;
}

const ease = ratio => Math.sin(Math.PI / 2 * Math.max(0, Math.min(1, ratio))) ** 2;

function stonePulse({ pitch, level, milliseconds, weight }, variant) {
  const samples = new Float32Array(Math.round(sampleRate * milliseconds / 1000));
  // Model two physical parts: the felt-backed board's low response and
  // shorter, inharmonic stone modes. No broadband/random excitation.
  const modes = [
    [278, .37 * weight, 5.2, 1.5], [489, .53 * weight, 4.4, 1.0],
    [831, .35, 3.9, .71], [1559, .24, 2.6, .40],
    [2367, .097, 1.55, .28], [3761, .030, .81, .23]
  ];
  let peak = 0;
  for (let i = 1; i < samples.length - 1; i++) {
    const ms = i * 1000 / sampleRate;
    let body = 0;
    for (const [frequency, amplitude, decay, rise] of modes) {
      const phase = 2 * Math.PI * frequency * pitch * tuning[variant] * ms / 1000;
      body += ease(ms / rise) * amplitude * Math.sin(phase) * Math.exp(-ms / decay);
    }
    samples[i] = ease(ms / .48) * ease((milliseconds - ms) / 5) * body;
    peak = Math.max(peak, Math.abs(samples[i]));
  }
  return normalize(samples, peak, level);
}

// A clipped electrical reed has a stationary harmonic pattern, a brief pause,
// and a hard stop. Shaped edges remove clicks without making it sound fuzzy.
function buzzerPulse({ level, milliseconds }) {
  const samples = new Float32Array(Math.round(sampleRate * milliseconds / 1000));
  let peak = 0;
  for (let i = 1; i < samples.length - 1; i++) {
    const ms = i * 1000 / sampleRate;
    const phase = 2 * Math.PI * 196 * ms / 1000;
    const first = ease(ms / 2.4) * ease((57 - ms) / 4);
    const second = .82 * ease((ms - 67) / 2.4) * ease((milliseconds - ms) / 5);
    const reed = .65 * Math.sin(phase) + .57 * Math.sin(phase * 2 + .35) +
      .27 * Math.sin(phase * 3 + .72) - .14 * Math.sin(phase * 4) + .065 * Math.sin(phase * 6);
    samples[i] = (first + second) * reed;
    peak = Math.max(peak, Math.abs(samples[i]));
  }
  return normalize(samples, peak, level);
}

function renderVoice(voice, variant) {
  if (voice.buzzer) return buzzerPulse(voice);
  if (voice.weight != null) return stonePulse(voice, variant);
  return pulse(voice);
}

function pulse({ pitch, level, milliseconds, attack, color }) {
  const samples = new Float32Array(Math.round(sampleRate * milliseconds / 1000));
  const angular = 2 * Math.PI * pitch / sampleRate;
  let peak = 0;
  for (let i = 1; i < samples.length - 1; i++) {
    const ms = i * 1000 / sampleRate;
    const envelope = ease(ms / attack) * Math.exp(-ms / (milliseconds * .34)) *
      ease((milliseconds - ms) / (milliseconds * .38));
    const phase = angular * i;
    const overtones = color * (.78 * Math.sin(phase * 2) + .22 * Math.sin(phase * 3)) * Math.exp(-ms / 16);
    samples[i] = (Math.sin(phase) + overtones) * envelope;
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
      return ["win", "loss", "draw"].includes(result.result) ? result.result : "ending";
    }
  };
}

export function placementCue(move) {
  if (move.special?.startsWith("castle")) return "castle";
  return move.captured || move.special === "enpassant" ? "capture" : "move";
}

export function boardSound(move, after, completion, playerSide) {
  const placement = placementCue(move);
  const mate = after?.status === "checkmate" && completion !== "solved";
  const name = mate && placement === "move" ? "finalImpact" : placement;
  const accents = [];
  let next = name === "castle" ? .104 : name === "capture" ? .074 : .055;
  if (move.promotion) {
    accents.push(["promote", next]);
    next += .113;
  }
  if (completion === "solved") accents.push(["solved", next + .018]);
  else if (mate) {
    const knownSides = ["w", "b"].includes(playerSide) && ["w", "b"].includes(after.turn);
    const cue = knownSides ? (playerSide === after.turn ? "mate-loss" : "mate-win") : "mate";
    accents.push([cue, next + .024]);
  }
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
  for (const cue of ["capture", "castle", "check", "ending", "setup", "clock", "finalImpact", "mate", "mate-win", "mate-loss", "win", "loss", "draw", "illegal", "promote"]) digitalSample(cue);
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
