import assert from "node:assert/strict";
import { moveBadges } from "../game/winning-odds.js";
import { plasticSample, plasticSampleUrl } from "../game/plastic-sounds.js";

const events = ["move", "capture", "castle", "promote", "capturePromote", "lift", "check", "wrong",
  "hover", "button", "toggle-on", "toggle-off", "open", "close", "queue", "release", "clock",
  "setup", "mate", "solved", "ending", "draw"];
const grades = Object.keys(moveBadges).map(name => "grade-" + name.toLowerCase().replaceAll(" ", "-"));
events.push(...grades);
assert.equal(new Set(grades.map(name => plasticSample(name).samples[100])).size, grades.length);
function peak(samples) {
  return samples.reduce((result, value) => Math.max(result, Math.abs(value)), 0);
}
for (const name of events) {
  const sample = plasticSample(name);
  assert(sample.duration < .25 && sample.duration > .015, name);
  assert(sample.samples.every(Number.isFinite), name);
  assert(peak(sample.samples) < .5 && peak(sample.samples) > .008, name);
  assert.equal(sample.samples[0], 0, name);
  assert(Math.abs(sample.samples.at(-1)) < .001, name);
}
const move = plasticSample("move");
for (let variant = 1; variant <= 3; variant++) {
  const other = plasticSample("move", variant);
  assert.notDeepEqual(other.samples, move.samples);
  assert(Math.abs(peak(other.samples) / peak(move.samples) - 1) < .25);
}
// Every cue begins at contact and its late tail is quieter than its early decay.
for (const name of events) {
  const { samples } = plasticSample(name);
  const fifth = Math.floor(samples.length / 5);
  for (let window = 1; window < 5; window++) {
    assert(peak(samples.slice(window * fifth, (window + 1) * fifth)) <
      peak(samples.slice((window - 1) * fifth, window * fifth)), name);
  }
}
assert(peak(plasticSample("hover").samples) < peak(plasticSample("button").samples));
assert(peak(plasticSample("button").samples) < peak(move.samples) / 2);
assert.equal(plasticSample("move", 4), move);
assert(peak(plasticSample("clock").samples) < peak(move.samples) / 3);
for (const name of ["capture", "castle", "capturePromote", "promote"]) {
  assert(plasticSample(name).duration > move.duration, name);
}
const url = plasticSampleUrl(move);
try {
  const data = new DataView(await (await fetch(url)).arrayBuffer());
  assert.equal(data.getUint32(24, true), move.sampleRate);
  assert.equal(data.getUint32(40, true), move.samples.length * 2);
} finally {
  URL.revokeObjectURL(url);
}
console.log(`${events.length} single-contact cues, four placement variants, levels, decays, and WAV fallback passed.`);
