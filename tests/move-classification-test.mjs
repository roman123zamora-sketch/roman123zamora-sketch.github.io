import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRuntime } from "../game/luau-runtime.js";
import { gradeLoss } from "../game/winning-odds.js";
import { analyzeReviewMove, assessMove, lossGrade, reviewClassification } from "../game/move-review.js";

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
assert.equal(allMated.result.unavoidableMate, true);
assert.deepEqual(assessMove(allMated.result, { side: "w" }).tags, ["Unavoidable Mate"]);
assert(allMated.result.mateReply);

const cp = value => ({ kind: "cp", value });
const loss = { kind: "mate", side: "b", moves: 1 };
const draw = { kind: "draw" };
assert.equal(gradeLoss({ win: 0, expected: .5 }, { win: 0, expected: 0 }), .5);
const missed = { best: { from: "a1", to: "h1" }, move: { from: "a1", to: "a2" },
  bestScore: { kind: "mate", side: "w", moves: 1 }, playedScore: cp(1200), missedMate: true };
assert.equal(reviewClassification(missed, { side: "w" }), "Excellent");
assert.deepEqual(assessMove(missed, { side: "w" }).tags, ["Missed Mate in One"]);
for (const [points, label] of [[0, "Excellent"], [1.999, "Excellent"], [2, "Good"], [4.999, "Good"],
  [5, "Inaccuracy"], [9.999, "Inaccuracy"], [10, "Bad"], [19.999, "Bad"], [20, "Blunder"]]) {
  assert.equal(lossGrade(points), label);
}
const queens = state({ f6: "wK", f7: "wQ", h8: "bK" }, "w");
for (const to of ["g7", "f8"]) assert.equal((await grade(queens, { from: "f7", to }, "w")).label, "Best Move");
const choices = { best: { from: "a1", to: "a2" }, move: { from: "a1", to: "b1" } };
assert.equal(assessMove({ ...choices, bestScore: draw, playedScore: draw, brilliant: true }, { side: "w" }).badge, "Brilliant");
assert.equal(assessMove({ ...choices, bestScore: draw, playedScore: draw, brilliant: true, simpleWin: true }, { side: "w" }).badge, "Best Move");
assert.equal(assessMove({ ...choices, bestScore: cp(100), playedScore: cp(-30) }, { side: "w" },
  { book: true, prior: { best: { expected: .55 }, played: { expected: .25 } } }).badge, "Miss");
assert.equal(assessMove({ ...choices, bestScore: cp(100), playedScore: cp(-100) }, { side: "w" },
  { prior: { best: { expected: .55 }, played: { expected: .25 } } }).badge, "Blunder",
  "Missing a chance cannot promote an objectively disastrous move");
assert.equal(assessMove({ ...choices, bestScore: cp(100), playedScore: cp(-100) }, { side: "w" },
  { book: true }).badge, "Blunder");
const knightTrap = state({ a1: "wK", c3: "wN", h1: "wR", g1: "wR", f2: "wP", g2: "wP",
  h8: "bK", d7: "bB", h7: "bP", g7: "bP" }, "w");
const knightMove = { from: "c3", to: "b5" };
for (const live of [true, false]) {
  const report = await call("reviewMove", { state: knightTrap, move: knightMove, classification: true, deep: true, live });
  const assessment = assessMove({ ...report, move: knightMove }, { side: "w" });
  assert.equal(report.materialError.reply.to, "b5");
  assert.equal(assessment.badge, "Excellent");
}
const closerBoard = { ...knightTrap.board, e8: "bR" };
delete closerBoard.g1;
const closer = await grade(state(closerBoard, "w"), knightMove, "w");
assert.equal(closer.label, "Blunder");
assert.equal(closer.result.materialError.reply.to, "b5");
const [starting] = Object.values(await call("review", { variant: "chess", moves: [] }));
const hint = await call("bestMove", { variant: "chess", state: starting });
const suggested = await call("reviewMove", { state: starting, move: hint.move, classification: true, deep: true, live: true });
assert.equal(assessMove({ ...suggested, move: hint.move }, { side: "w" }).baseGrade, "Best Move");
assert.equal(assessMove({ ...choices, bestScore: cp(400), playedScore: cp(390), provisional: true }, { side: "w" }).badge, null);
console.log("Mate, forced replies, draw preservation, knight losses, hint agreement and every quality threshold passed.");

const { createMoveClassification, prepareReviewGrades } = await import("../ui/move-classification.js");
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
let replaySearches = 0;
const replayTools = {
  async run(_operation, { move }) {
    replaySearches++;
    return { best: move, bestScore: cp(30), playedScore: cp(30), depth: 4 };
  }
};
const reviewMatch = { variant: "chess" };
const prepared = await prepareReviewGrades(replayTools, frames, moves, reviewMatch);
assert.equal(replaySearches, 1, "Review only searches the move that live grading skipped");
assert.equal(prepared.filter(Boolean).length, 3);
assert.deepEqual(await prepareReviewGrades(replayTools, frames, moves, reviewMatch), prepared);
assert.equal(replaySearches, 1, "Reopening the same review reuses its completed analysis");
delete globalThis.Worker;
console.log("Live grades reuse one worker, skip superseded positions, keep recent reports and ignore stale badges.");

const saturated = assessMove({ ...choices, bestScore: cp(850), playedScore: cp(750) }, { side: "w" });
const balanced = assessMove({ ...choices, bestScore: cp(60), playedScore: cp(-40) }, { side: "w" });
assert.equal(saturated.baseGrade, "Excellent");
assert.equal(balanced.baseGrade, "Mistake");
assert.ok(Math.abs(balanced.odds.winLoss - .14) < .01);

const readyPlies = [];
const uniqueFrames = frames.map((position, index) => position && { ...position, halfmove: 40 + index });
const progressive = [];
let visiblePly = 3;
await prepareReviewGrades(replayTools, uniqueFrames, moves, reviewMatch, (_done, _total, ply) => {
  readyPlies.push(ply);
  assert.ok(progressive[ply]);
  visiblePly = 2;
}, { grades: progressive, focus: () => visiblePly });
assert.deepEqual(readyPlies, [3, 2, 1]);
assert.deepEqual(progressive, prepared);

const forwardPlies = [];
await prepareReviewGrades(replayTools, uniqueFrames, moves, reviewMatch,
  (_done, _total, ply) => forwardPlies.push(ply), { focus: () => 2 });
assert.deepEqual(forwardPlies, [2, 3, 1], "Review prepares the next move before returning to earlier positions");


const neutral = { ...choices, bestScore: cp(130), playedScore: draw };
const neutralA = assessMove(neutral, { side: "w", rating: 2800, opponent: 400, pace: "bullet" });
const neutralB = assessMove({ ...neutral, bestScore: cp(-130) }, { side: "b", rating: 1200, opponent: 2400 });
assert.equal(neutralA.badge, neutralB.badge);
assert.equal(neutralA.odds.loss, neutralB.odds.loss);
const openingInaccuracy = { ...choices, bestScore: cp(0), playedScore: cp(-40), depth: 4 };
assert.equal(assessMove(openingInaccuracy, { side: "w" }, { book: true }).badge, "Inaccuracy");
assert.equal(assessMove({ ...openingInaccuracy, depth: 1 }, { side: "w" }).badge, null);
assert.equal(assessMove({ ...openingInaccuracy, playedScore: { ...cp(-40), depth: 0 } }, { side: "w" }).badge, null);

let retried = 0;
const uncertain = { ...choices, bestScore: cp(0), playedScore: cp(-36), depth: 3 };
const exact = { ...choices, bestScore: cp(40), playedScore: cp(20), depth: 4 };
const crossingTools = { async run(_op, payload) { retried++; return payload.refine ? exact : uncertain; } };
const gradePayload = { state: { turn: "w" }, move: choices.move };
assert.equal((await analyzeReviewMove(crossingTools, { ...gradePayload, live: true })).provisional, true);
assert.equal(retried, 1);
assert.equal(await analyzeReviewMove(crossingTools, gradePayload, uncertain), exact);
assert.equal(retried, 2);
assert.equal(assessMove({ ...choices, playedScore: loss, bestScore: loss, unavoidableMate: true }, { side: "w" }).baseGrade, null);
console.log("Draw symmetry, shaky live grades, deeper full review, and inaccurate book moves verified.");

const trickyMove = { from: "f3", to: "g5", color: "w" };
const trickyReport = {
  best: { from: "a2", to: "a3" }, move: trickyMove, bestScore: cp(30), playedScore: cp(3), depth: 4,
  tricky: { kind: "mate", adequate: 1, total: 6 }
};
const practical = assessMove(trickyReport, { side: "w" });
assert.equal(practical.badge, "Tricky");
assert.equal(practical.baseGrade, "Good");
assert.equal(assessMove({ ...trickyReport, playedScore: cp(-18) }, { side: "w" }).baseGrade, "Inaccuracy");
assert.equal(assessMove({ ...trickyReport, playedScore: cp(-18) }, { side: "w" }).badge, "Tricky");
for (const change of [
  { playedScore: cp(28) }, { playedScore: cp(-200) }, { playedScore: cp(-400) },
  { best: trickyMove }, { depth: 2 }, { provisional: true }, { tricky: undefined },
  { missedMate: true }, { materialError: { reply: played } }, { forced: true },
]) assert.notEqual(assessMove({ ...trickyReport, ...change }, { side: "w" }).badge, "Tricky");
assert.notEqual(assessMove(trickyReport, { side: "w" }, { book: true }).badge, "Tricky");
const opposite = { ...trickyReport, bestScore: cp(-30), playedScore: cp(-3) };
assert.equal(assessMove(opposite, { side: "b" }).badge, "Tricky");

const trickyFrames = [{ turn: "w", board: {}, halfmove: 88, fullmove: 49, analysis: {} }, {}];
const operations = [];
const trickyTools = {
  async run(op) {
    operations.push(op);
    if (op === "trickyMove") return trickyReport.tricky;
    return { ...trickyReport, tricky: undefined };
  }
};
const trickyGrades = await prepareReviewGrades(trickyTools, trickyFrames, [trickyMove], reviewMatch);
assert.equal(trickyGrades[1].grade.name, "Tricky");
assert.equal(trickyGrades[1].grade.square, "g5");
assert.equal(trickyGrades[1].baseGrade, "Good");
assert.deepEqual(operations, ["reviewMove", "trickyMove"]);
await prepareReviewGrades(trickyTools, trickyFrames, [trickyMove], reviewMatch);
assert.equal(operations.length, 2, "Reopening Review must reuse the tactical proof.");
console.log("Tricky stays within Good/Inaccuracy, preserves base grade, and verifies only once in Review.");

const failureFrames = frames.map((position, index) => position && { ...position, halfmove: 100 + index });
const failedProgress = [];
const partial = await prepareReviewGrades({
  async run(_op, { move }) {
    if (move.to === "h6") throw Error("One work item failed");
    return { best: move, bestScore: cp(30), playedScore: cp(30), depth: 4 };
  }
}, failureFrames, moves, reviewMatch, (_done, _total, ply) => failedProgress.push(ply));
assert.deepEqual(failedProgress, [1, 2, 3]);
assert.ok(partial[1] && 2 in partial && !partial[2] && partial[3]);

const abortFrames = frames.map((position, index) => position && { ...position, halfmove: 110 + index });
let resolveReview, activeReview = true;
const aborted = [];
const reviewJob = prepareReviewGrades({
  run: () => new Promise(resolve => { resolveReview = resolve; })
}, abortFrames, moves, reviewMatch, () => assert.fail("Canceled review published"), {
  grades: aborted, isCurrent: () => activeReview
});
assert.equal(typeof resolveReview, "function");
activeReview = false;
resolveReview({ best: moves[0], bestScore: cp(30), playedScore: cp(30), depth: 4 });
await reviewJob;
assert.deepEqual(aborted, []);
console.log("An unavailable move does not stop later review results; canceled jobs cannot publish.");
