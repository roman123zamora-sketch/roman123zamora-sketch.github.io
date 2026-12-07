// Dry impacts layer a brief filtered transient over the short sine body.
const sampleRate = 48000;
const tone = (pitch, level, milliseconds, body = 0, texture = 0) => ({ pitch, level, milliseconds, body, texture });
const tap = tone(765, .38, 44, .19, .66);
const clockTick = tone(1940, .12, 17, 0, .22);
const events = {
  move: [[0, tap]],
  finalImpact: [[0, tone(652, .42, 47, .19, .71)]],
  capture: [[0, tone(575, .405, 48, .24, .96)]],
  check: [[0, tone(1490, .23, 32)]],
  castle: [[0, tap], [.063, { ...tap, level: .29 }]],
  promote: [[0, tone(860, .17, 45, .08)], [.047, tone(1289, .15, 54, .045)]],
  mate: [[0, tone(900, .20, 43)], [.053, tone(600, .15, 54)]],
  clock: [[0, clockTick], [.041, clockTick], [.082, clockTick]],
  lift: [[0, tone(680, .083, 31)]],
  wrong: [[0, tone(449, .12, 43, .08)]],
  button: [[0, tone(875, .10, 29, .06)]],
  "toggle-on": [[0, tone(1040, .105, 31)]],
  "toggle-off": [[0, tone(680, .10, 31)]],
  open: [[0, tone(720, .09, 31)], [.032, tone(915, .065, 32)]],
  close: [[0, tone(605, .10, 37)]],
  setup: [[0, tone(630, .15, 42)], [.054, tone(890, .14, 48)]],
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
const tuning = [1, .99, 1.012, .996];
const cache = new Map();

function pulse({ pitch, level, milliseconds, body, texture }, variant) {
  const samples = new Float32Array(Math.round(sampleRate * milliseconds / 1000));
  const angular = 2 * Math.PI * pitch * tuning[variant] / sampleRate;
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
  const gain = level / peak;
  for (let i = 0; i < samples.length; i++) samples[i] *= gain;
  return samples;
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
  let next = name === "castle" ? .119 : name === "capture" ? .065 : .057;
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
