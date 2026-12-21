import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRuntime } from "../game/luau-runtime.js";
import { parsePgn } from "../game/game-notation.js";
import { analyzeReviewMove, assessMove } from "../game/move-review.js";
import { prepareReviewGrades, describeGrade } from "../ui/move-classification.js";

const runtime = await createRuntime(path => readFile(new URL("../game/" + path, import.meta.url), "utf8"));
const tools = { run: (op, input) => runtime(op, 0, 0, input) };
const game = `[FEN "r1b1kb1r/p1p2pp1/2p4p/3q4/3PN3/8/PPP2PPP/R1BQK2R w KQkq - 1 12"] 12. O-O`;
async function replay(text) {
  const { setup, line } = parsePgn(text);
  return Object.values((await tools.run("courseLesson", { ...setup, line, workbench: true, opening: true })).frames);
}
const frames = await replay(game);
const move = { from: "e1", to: "g1", color: "w" };
assert.equal(frames.at(-1).san, "O-O");
const report = await analyzeReviewMove(tools, { state: frames.at(-2).state, move });
assert.equal(report.provisional, false);
assert(report.depth >= 4);
assert(report.playedScore.value > 50);
assert.equal(report.materialError, undefined);
assert.equal(assessMove({ ...report, move }, { side: "w" }).badge, "Brilliant");
assert.equal(report.enabledPin.offer.to, "e4");
assert.equal(report.enabledPin.pin.to, "e1");
const prepared = await prepareReviewGrades(tools, frames.slice(-2).map(frame => frame.state), [move], { variant: "chess" });
assert.equal(prepared[1].grade.name, "Brilliant");
assert.match(describeGrade("Brilliant", prepared[1].odds), /e4.*f1–e1 pins the queen/);
const accept = await replay(game + " Qxe4 13. Re1 Qe7 14. Rxe7+ Bxe7");
assert.deepEqual(accept.slice(-5).map(x => x.san), ["Qxe4", "Re1", "Qe7", "Rxe7+", "Bxe7"]);
assert.equal(accept.at(-1).state.board.e7, "bB");
assert(!Object.values(accept.at(-1).state.board).includes("bQ"));

const cp = value => ({ kind: "cp", value, depth: 2 });
const weak = { best: { from: "d1", to: "d3" }, bestScore: cp(142), playedScore: cp(-141), depth: 2 };
const withheld = await analyzeReviewMove({ run: async () => weak }, { state: { turn: "w" }, move });
assert.equal(assessMove({ ...withheld, move }, { side: "w" }).badge, null);
console.log("Castling regression PGN, a real quiet pin, cached review rationale and withholding unsupported severe grades passed.");
