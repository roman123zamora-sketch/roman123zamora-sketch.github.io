import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRuntime } from "../game/luau-runtime.js";
import { classifyMove, gradeLoss } from "../game/winning-odds.js";
import { reviewClassification } from "../game/practice.js";

const run = await createRuntime(path => readFile(new URL("../game/" + path, import.meta.url), "utf8"));
const call = (op, data) => run(op, 1, 1, data);
const played = { from: "g2", to: "g4" };
const positions = Object.values(await call("review", {
  variant: "chess", moves: [{ f: "f2", t: "f3", c: "w" }, { f: "e7", t: "e5", c: "b" }]
}));
const grade = async (state, move, side) => {
  const result = await call("reviewMove", { state, move, deep: true, classification: true });
  return { result, label: reviewClassification({ ...result, move }, { side }) };
};
const { result, label } = await grade(positions.at(-1), played, "w");
assert.equal(label, "Blunder");
assert.equal(result.avoidableMate, true);
assert.deepEqual([result.mateReply.from, result.mateReply.to], ["d8", "h4"]);
assert.equal(reviewClassification({ ...result, move: played }, { side: "w", rating: 200, opponent: 3000 }, true), "Blunder");

const state = (board, turn) => ({ board, turn, fullmove: 4, halfmove: 0, analysis: { castling: {}, positions: {} } });
const mirrored = state(Object.fromEntries(Object.entries(positions.at(-1).board).map(([square, piece]) =>
  [square[0] + (9 - Number(square[1])), (piece[0] === "w" ? "b" : "w") + piece[1]])), "b");
const black = await grade(mirrored, { from: "g7", to: "g5" }, "b");
assert.equal(black.label, "Blunder");
assert.deepEqual([black.result.mateReply.from, black.result.mateReply.to], ["d1", "h5"]);
const forced = await grade(state({ a1: "wK", a8: "bR", c3: "bK" }, "w"), { from: "a1", to: "b1" }, "w");
assert.equal(forced.label, "Forced Move");
const allMated = await grade(state({ e8: "wK", a7: "bQ", h4: "bR", h1: "bK" }, "w"), { from: "e8", to: "f8" }, "w");
assert.equal(allMated.label, "Forced Move");
assert(allMated.result.mateReply);

const cp = value => ({ kind: "cp", value });
const loss = { kind: "mate", side: "b", moves: 1 };
const draw = { kind: "draw" };
assert.equal(gradeLoss({ win: 0, expected: .5 }, { win: 0, expected: 0 }), .5);
assert.equal(classifyMove(draw, loss), "Blunder");
assert.equal(classifyMove(cp(0), draw), "Excellent");
const missed = { best: { from: "a1", to: "h1" }, move: { from: "a1", to: "a2" },
  bestScore: { kind: "mate", side: "w", moves: 1 }, playedScore: cp(1200), missedMate: true };
assert.equal(reviewClassification(missed, { side: "w" }), "Miss");
assert.equal(classifyMove(loss, loss, {}, { forced: true }), "Forced Move");
assert.equal(classifyMove(cp(0), cp(0), {}, { best: true }), "Best Move");
assert.equal(classifyMove(cp(0), cp(-6)), "Excellent");
assert.equal(classifyMove(cp(0), cp(-16)), "Good");
assert.equal(classifyMove(cp(0), cp(-35)), "Inaccuracy");
assert.equal(classifyMove(cp(0), cp(-65)), "Bad");
assert.equal(classifyMove(cp(0), cp(-65), {}, { miss: true }), "Miss");
assert.equal(classifyMove(cp(200), cp(200), {}, { brilliant: true, great: true }), "Brilliant");
assert.equal(classifyMove(cp(200), cp(200), {}, { great: true }), "Great");
console.log("Both colors hanging avoidable mate, forced replies, draw preservation and every quality threshold passed.");

const { createMoveClassification } = await import("../ui/move-classification.js");
const workers = [];
globalThis.Worker = class {
  constructor() { workers.push(this); this.requests = []; }
  postMessage(message) { this.requests.push(message); }
  terminate() { this.terminated = true; }
  finish() {
    const { id, payload } = this.requests.at(-1);
    this.onmessage({ data: { id, result: {
      best: payload.move, bestScore: cp(30), playedScore: cp(30)
    } } });
  }
};
const grades = [];
const classifier = createMoveClassification(grade => grades.push(grade));
const frames = [
  { board: { a2: "wP" }, turn: "w", analysis: {} },
  { board: { h7: "bP" }, turn: "b", analysis: {} },
  { board: { a3: "wP" }, turn: "w", analysis: {} }
];
const moves = [
  { from: "a2", to: "a3", color: "w" },
  { from: "h7", to: "h6", color: "b" },
  { from: "a3", to: "a4", color: "w" }
];
const update = ply => classifier.update(frames, moves, ply, { variant: "chess" });
const flush = () => new Promise(resolve => setImmediate(resolve));
classifier.warm();
const [worker] = workers;
worker.onmessage({ data: { ready: true } });
update(1);
update(2);
update(3);
assert.equal(worker.requests.length, 1);
worker.finish();
await flush();
assert.deepEqual(grades, []);
assert.equal(worker.requests.length, 2);
assert.equal(worker.requests[1].payload.move.to, "a4");
worker.finish();
await flush();
update(1);
await flush();
assert.deepEqual(grades.map(grade => grade.square), ["a4", "a3"]);
assert.equal(workers.length, 1);
assert.equal(worker.requests.length, 2);
classifier.close();
assert(worker.terminated);
delete globalThis.Worker;
console.log("Live grades reuse one worker, skip superseded positions, keep recent reports and ignore stale badges.");
