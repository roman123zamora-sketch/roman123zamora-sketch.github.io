import assert from "node:assert/strict";
import { moveBadges } from "../game/winning-odds.js";
import { boardSound, createMatchSoundTracker, placementCue, preloadDigitalSounds, digitalCueNames, digitalSample, digitalSampleUrl } from "../game/soft-digital-sounds.js";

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
  const sample = digitalSample(cue.name, 0, cue.accents);
  assert.ok(peak(sample.samples) < .51);
}
assert.deepEqual(boardSound({}, {status:"checkmate"}, "solved").accents.map(([name]) => name), ["solved"]);
assert.equal(placementCue({special:"castleQ",captured:"wR"}), "castle");
preloadDigitalSounds();
for (const name of Object.keys(moveBadges)) assert.ok(digitalCueNames.includes("grade-" + name.toLowerCase().replaceAll(" ", "-")));
for (const name of digitalCueNames) {
  const sample = digitalSample(name);
  assert.ok(sample.samples.every(Number.isFinite), name);
  assert.equal(sample.samples[0], 0, name);
  assert.equal(sample.samples.at(-1), 0, name);
  assert.ok(sample.duration >= .025 && sample.duration < .2, name);
}
const move = digitalSample("move");
const capture = digitalSample("capture");
assert.ok(move.duration >= .04 && move.duration <= .07);
assert.ok(capture.duration >= .04 && capture.duration <= .08);
assert.ok(peak(capture.samples) / peak(move.samples) > .85);
assert.ok(peak(capture.samples) / peak(move.samples) < 1.2);
for (const cue of ["button", "clock", "grade-best-move", "wrong"]) assert.ok(peak(digitalSample(cue).samples) < peak(move.samples) * .6);
assert.notDeepEqual(digitalSample("move", 1).samples, move.samples);
const url = digitalSampleUrl(move);
try {
  const wav = new DataView(await (await fetch(url)).arrayBuffer());
  assert.equal(wav.getUint32(24, true), move.sampleRate);
  assert.equal(wav.getUint32(40, true), move.samples.length * 2);
} finally { URL.revokeObjectURL(url); }
console.log("Marble board cues, levels, fades, compound moves, and WAV fallback passed.");

const countContacts = sample => {
  const active = [];
  for (let i = 0; i < sample.samples.length; i += 48) {
    if (peak(sample.samples.subarray(i,i + 48)) > .035) active.push(i);
  }
  return active.filter((time,index) => !index || time - active[index-1] > 288).length;
};
assert.equal(countContacts(move), 1);
assert.equal(countContacts(capture), 2);
assert.equal(countContacts(digitalSample("castle")), 2);
const buzzer = digitalSample("illegal");
assert.equal(countContacts(buzzer), 2);
assert.ok(buzzer.duration >= .09 && buzzer.duration <= .12);
assert.ok(peak(buzzer.samples) < .15);
assert.notDeepEqual(buzzer.samples, digitalSample("wrong").samples);
assert.equal(countContacts(digitalSample("clock")), 3);
// Fast double contact for a capture; longer gap for the two castling placements.
const span = (sample, start, end) => peak(sample.samples.subarray(start * 48, end * 48));
assert.ok(span(move, 0, 3) > .14 && span(move, 20, 44) < .015);
assert.ok(peak(move.samples) <= .22 && peak(capture.samples) <= .235);
assert.ok(span(move, 0, .25) < peak(move.samples) * .42);
assert.ok(span(buzzer, 35, 49) > .09 && span(buzzer, 57, 67) === 0 && span(buzzer, 82, 99) > .08,
  "Wrong-move buzzer should sustain before cutting off, not fade into a note");
assert.ok(span(capture, 0, 3) > .07 && span(capture, 17, 20) > .17);
assert.ok(span(digitalSample("castle"), 30, 48) < .015);
assert.ok(span(digitalSample("castle"), 49, 52) > .14);
const checkedCapture = boardSound({captured:true},{status:"check"});
assert.ok(checkedCapture.accents[0][1] > capture.duration);
assert.equal(countContacts(digitalSample(checkedCapture.name, 0, checkedCapture.accents)), 3);
const checkedSample = digitalSample(checkedCapture.name, 0, checkedCapture.accents);
const checkStart = Math.round(checkedCapture.accents[0][1] * checkedSample.sampleRate);
assert.deepEqual(checkedSample.samples.slice(checkStart), digitalSample("check").samples);
const final = boardSound({}, {status:"checkmate",checkedColors:["b"]});
assert.equal(final.name, "finalImpact");
assert.deepEqual(final.accents.map(([name])=>name), ["mate"]);
const mated = {status:"checkmate", turn:"b"};
assert.deepEqual(boardSound({}, mated, undefined, "w").accents.map(([name])=>name), ["mate-win"]);
assert.deepEqual(boardSound({}, mated, undefined, "b").accents.map(([name])=>name), ["mate-loss"]);

const tracker = createMatchSoundTracker();
const match = (revision, terminal = false, startedAt = 42) => ({
  matchId: "match-1", startedAt, revision, state: { terminal }
});
const played = [{ from: "e2", to: "e4" }];
assert.equal(tracker.state(match(1), [], false), "setup");
assert.equal(tracker.state(match(2), played, true), "move");
assert.equal(tracker.state(match(2), played, true), undefined);
assert.equal(tracker.state(match(1), [], true), undefined);
assert.equal(tracker.state(match(3), played, true), undefined);
assert.equal(tracker.state(match(4), played, false), undefined);
assert.equal(tracker.state(match(5), [], true), "lift");
assert.equal(tracker.state(match(6, true), played, true), "move");
assert.equal(tracker.result(match(6, true), { matchId: "match-1", result: "win" }), undefined);
assert.equal(tracker.state(match(1, false, 43), [], false), "setup");
assert.equal(tracker.result(match(1, false, 43), { matchId: "match-1", result: "draw" }), "draw");
assert.equal(tracker.result(match(1, false, 43), { matchId: "match-1", result: "draw" }), undefined);
assert.equal(tracker.state(match(1, true, 44), played, false), undefined);
assert.equal(tracker.result(match(1, true, 44), { matchId: "match-1", result: "win" }), undefined);
console.log("Snapshot duplicates, stale revisions, reconnect, undo, rematch, and terminal cue priority passed.");

const energy = samples => samples.reduce((sum, value) => sum + value * value, 0);
assert.ok(Math.abs(10 * Math.log10(energy(capture.samples) / energy(move.samples))) < 2,
  "Capture weight should come from texture, with comparable signal energy");
const toneStrength = (cue, frequency, start, end) => {
  const {sampleRate,samples}=digitalSample(cue);
  let sin=0, cos=0;
  for (let i=start;i<end;i++) {
    const phase=2*Math.PI*frequency*i/sampleRate;
    sin+=samples[i]*Math.sin(phase);
    cos+=samples[i]*Math.cos(phase);
  }
  return Math.hypot(sin,cos);
};
// A recognizable electrical buzz has audible harmonics at a steady pitch.
for (const [start, end] of [[960, 2160], [3456, 4704]]) {
  assert.ok(toneStrength("illegal", 392, start, end) > .48 * toneStrength("illegal", 196, start, end));
  assert.ok(toneStrength("illegal", 196, start, end) > 4 * toneStrength("illegal", 270, start, end));
}
// A sustained, clear lead pitch gives each ending its own contour.
for (const [cue, start, end, pitch, other] of [
  ["mate",0,1600,1174.66,587.33], ["mate",5600,7000,587.33,1174.66],
  ["setup",0,1600,587.33,1174.66], ["win",6200,7600,1174.66,587.33],
  ["loss",6000,7600,293.665,783.99], ["draw",4050,5900,391.995,783.99]
]) assert.ok(toneStrength(cue,pitch,start,end) > 2*toneStrength(cue,other,start,end), cue);

const paletteSamples = digitalCueNames.map(name => digitalSample(name));
assert.equal(new Set(paletteSamples.map(sample => sample.samples.join(","))).size, paletteSamples.length, "No two event waveforms should be identical");
for (const { samples } of paletteSamples) {
  const difference = peak(samples.map((value, index) => index ? value - samples[index - 1] : value));
  assert.ok(difference < .12, "Avoid sample discontinuities");
}
const finished = createMatchSoundTracker();
finished.state(match(1), [], false);
assert.equal(finished.result(match(1), {matchId:"match-1",result:"win"}), "win");
finished.state(match(1,false,43), [], false);
assert.equal(finished.result(match(1,false,43), {matchId:"match-1",result:"loss"}), "loss");
console.log("Distinct non-clipping cue palette, smooth envelopes, and electrical buzz timing passed.");
