import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRuntime } from "../game/luau-runtime.js";

const dispatch = await createRuntime(path => readFile(new URL("../game/" + path, import.meta.url), "utf8"));
const evaluate = (board, turn, settings = {}) =>
  dispatch("analysis", 0, 0, { board, turn, castling: {}, positions: {}, halfmove: 0, fullmove: 20, ...settings });

const whiteAhead = { a1: "wK", c2: "wQ", h8: "bK" };
for (const turn of ["w", "b"]) {
  const result = await evaluate(whiteAhead, turn);
  assert.equal(result.kind, "cp");
  assert(result.value > 0 && result.depth > 0);
}

const whiteMate = await evaluate({ f6: "wK", f7: "wQ", h8: "bK" }, "w");
const blackMate = await evaluate({ f3: "bK", f2: "bQ", h1: "wK" }, "b");
assert.deepEqual([whiteMate.kind, whiteMate.side, whiteMate.moves], ["mate", "w", 1]);
assert.deepEqual([blackMate.kind, blackMate.side, blackMate.moves], ["mate", "b", 1]);
const ended = await evaluate({ f6: "wK", g7: "wQ", h8: "bK" }, "b");
assert(ended.terminal && ended.side === "w" && ended.moves === 0);
const draw = await evaluate(whiteAhead, "w", { halfmove: 150 });
assert.equal(draw.kind, "draw");
assert.equal(draw.terminal, true);
console.log("Fixed White perspective, mate for both colors, checkmate and automatic draw passed.");

const { createEvaluationBar } = await import("../ui/evaluation-bar.js");
const workers = [];
globalThis.Worker = class {
  constructor() { workers.push(this); queueMicrotask(() => this.onmessage({ data: { ready: true } })); }
  postMessage(message) { this.message = message; }
  answer(result) { this.onmessage({ data: { id: this.message.id, result } }); }
  terminate() { this.terminated = true; }
};
const fake = () => ({
  style: { setProperty(name, value) { this[name] = value; } }, attributes: {},
  setAttribute(name, value) { this.attributes[name] = value; },
  toggleAttribute(name, value) { this.attributes[name] = Boolean(value); }
});
const w = fake();
const b = fake();
const fill = fake();
const label = { querySelector: selector => selector.includes('"w"') ? w : b };
const meter = { insertAdjacentHTML() {}, classList: { toggle: (_, flipped) => { meter.flipped = flipped; } } };
const element = Object.assign(fake(), {
  querySelector: selector => ({ ".eval-meter": meter, ".eval-white": fill, output: label })[selector]
});
const bar = createEvaluationBar(element);
const state = { board: whiteAhead, turn: "w", analysis: {} };
const match = { variant: "chess", mode: "bot", botMode: "guided", matchId: "one", side: "w", state };
const tick = () => new Promise(resolve => setImmediate(resolve));
bar.update({ ...match, botMode: undefined });
assert(element.hidden);
assert.equal(workers.length, 0);
bar.update(match);
await tick();
const obsolete = workers[0];
assert.equal(obsolete.message.op, "analysis");
const next = { ...match, state: { ...state, turn: "b" } };
bar.update(next);
await tick();
assert(!obsolete.terminated);
obsolete.answer({ kind: "cp", value: 900, depth: 2 });
await tick();
assert.equal(w.textContent, "…");
assert.equal(workers.length, 1);
assert.equal(obsolete.message.payload.turn, "b");
obsolete.answer({ kind: "cp", value: 80, depth: 2 });
await tick();
assert.equal(w.textContent, "+0.80");
assert.equal(b.textContent, "−0.80");
const refinement = workers[1];
assert.equal(refinement.message.op, "analysisDeep");
const pendingRefinement = refinement.message;
bar.update({ ...next, state: { ...next.state } });
await tick();
assert.equal(refinement.message, pendingRefinement, "An in-flight refinement should be shared");
refinement.answer({ kind: "cp", value: 120, depth: 4 });
await tick();
assert.equal(w.textContent, "+1.20");
bar.update({ ...next, state: { ...next.state, board: { ...next.state.board } } });
assert.equal(w.textContent, "+1.20", "Equivalent positions should reuse their refined evaluation immediately");
assert(Math.abs(parseFloat(fill.style["--eval-white-share"]) - 56) < 1e-8);
assert.equal(workers.length, 2);
bar.update({ ...next, side: "b" });
assert(meter.flipped);
assert.equal(w.textContent, "+1.20");
const lastFill = fill.style["--eval-white-share"];
bar.update(next, null, undefined, null, { projected: true });
assert.equal(fill.style["--eval-white-share"], lastFill);
assert.equal(w.title, "Waiting for confirmed move");
bar.update(next, null, undefined, null, { outcome: "draw" });
assert.equal(w.textContent, "Draw");
assert.equal(fill.style["--eval-white-share"], "50%");
bar.update({ ...next, side: "b" }, null, undefined, null, { outcome: "win", projected: true });
assert.equal(fill.style["--eval-white-share"], "0%");
assert.equal(b.textContent, "Win");
assert.equal(w.textContent, "Lost");
bar.update({ ...next, state: { ...state, halfmove: 1 } });
await tick();
const failing = obsolete;
failing.onerror();
await tick();
assert.equal(w.title, "Evaluation unavailable");
assert.equal(fill.style["--eval-white-share"], "50%");
bar.update({ ...next, state: { ...state, halfmove: 2 } });
await tick();
assert.notEqual(workers.at(-1), failing);
assert.equal(workers.at(-1).message.op, "analysis");
bar.close();
console.log("Obsolete scores, staged refinement, orientation and terminal display passed.");


const { createEvaluationCalculator, terminalScore, whiteFill } = await import("../game/evaluation-calculator.js");
for (const [value, percent] of [[-1000, 0], [-300, 35], [0, 50], [200, 60], [300, 65], [1000, 100]]) {
  assert.equal(whiteFill({ kind: "cp", value }), percent);
}
assert.equal(whiteFill({ kind: "mate", side: "b" }), 0);


assert.equal(terminalScore({ status: "playing" }, "*", "w"), undefined);
const teacher = { ...match, botMode: "play", matchId: "teacher" };
const beforeTeacher = workers.length;
bar.update(teacher);
assert(element.hidden);
bar.update(teacher, null, null, null, { teacherEval: true });
await tick();
assert.equal(element.hidden, false);
assert.equal(workers.length, beforeTeacher + 1);
bar.update({ ...teacher, mode: "online" }, null, null, null, { teacherEval: true });
assert(element.hidden);
assert(workers.at(-1).terminated);
bar.close();

const depthRuns = [];
const shallow = { kind: "cp", value: 5, depth: 1 };
const quickScore = { kind: "cp", value: 25, depth: 3 };
const deepScore = { kind: "cp", value: 40, depth: 4 };
let deepRuns = 0;
const calculator = createEvaluationCalculator(() => ({
  async run(op) {
    depthRuns.push(op);
    return op === "analysisDeep" ? (++deepRuns === 1 ? shallow : deepScore) : quickScore;
  },
  close() {}
}));
const readout = [], publish = score => { if (score) readout.push(score); };
await calculator.evaluate(state, publish, assert.fail);
await calculator.evaluate(state, publish, assert.fail);
await calculator.evaluate(state, publish, assert.fail);
assert.deepEqual(readout, [quickScore, quickScore, quickScore, deepScore, deepScore]);
assert.deepEqual(depthRuns, ["analysis", "analysisDeep", "analysisDeep"]);
calculator.close();
console.log("Teacher opt-in, ranked exclusion, unknown result handling, and deeper cache retries passed.");
