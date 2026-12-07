import assert from "node:assert/strict";
import { moveBadges } from "../game/winning-odds.js";
import { boardSound, placementCue, preloadWoodenSounds, woodenCueNames, woodenSample, woodenSampleUrl } from "../game/wooden-sounds.js";

const peak = samples => samples.reduce((result, value) => Math.max(result, Math.abs(value)), 0);
const cases = [
  [{}, {}, "move", []],
  [{ special: "enpassant" }, {}, "capture", []],
  [{ captured: true }, { status: "check" }, "capture", ["check"]],
  [{ special: "castleK" }, { status: "check" }, "castle", ["check"]],
  [{ promotion: "N", captured: true }, { status: "check" }, "capture", ["promote","check"]],
  [{ promotion: "R", captured: true }, { status: "checkmate", terminal: true }, "capture", ["promote","mate"]],
  [{ special: "castleK" }, { status: "checkmate", terminal: true }, "castle", ["mate"]],
  [{ color: "w" }, { checkedColors: ["b","b"] }, "move", ["check"]]
];
for (const [move, after, expected, accents] of cases) {
  const cue = boardSound(move, after);
  assert.equal(cue.name, expected);
  assert.deepEqual(cue.accents.map(([name]) => name), accents);
  const sample = woodenSample(cue.name, 0, cue.accents);
  assert.ok(peak(sample.samples) < .51);
}
assert.deepEqual(boardSound({}, {status:"checkmate"}, "solved").accents.map(([name]) => name), ["solved"]);
assert.equal(placementCue({special:"castleQ",captured:"wR"}), "castle");
preloadWoodenSounds();
for (const name of Object.keys(moveBadges)) assert.ok(woodenCueNames.includes("grade-" + name.toLowerCase().replaceAll(" ", "-")));
for (const name of woodenCueNames) {
  const sample = woodenSample(name);
  assert.ok(sample.samples.every(Number.isFinite), name);
  assert.equal(sample.samples[0], 0, name);
  assert.equal(sample.samples.at(-1), 0, name);
  assert.ok(sample.duration >= .04 && sample.duration < .2, name);
}
const move = woodenSample("move");
const capture = woodenSample("capture");
assert.ok(move.duration >= .06 && move.duration <= .12);
assert.ok(capture.duration >= .08 && capture.duration <= .15);
assert.ok(peak(capture.samples) > peak(move.samples));
assert.ok(peak(capture.samples) / peak(move.samples) < 1.2);
for (const cue of ["button", "clock", "grade-best-move", "wrong"]) assert.ok(peak(woodenSample(cue).samples) < peak(move.samples) / 2);
assert.notDeepEqual(woodenSample("move", 1).samples, move.samples);
const url = woodenSampleUrl(move);
try {
  const wav = new DataView(await (await fetch(url)).arrayBuffer());
  assert.equal(wav.getUint32(24, true), move.sampleRate);
  assert.equal(wav.getUint32(40, true), move.samples.length * 2);
} finally { URL.revokeObjectURL(url); }
console.log("Wooden cue inventory, levels, fades, compound moves, and WAV fallback passed.");
