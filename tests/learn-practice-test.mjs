import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRuntime } from "../game/luau-runtime.js";
import { basicLevels, lessonResult, moveOptions } from "../tabs/basic-lessons.js";
import { additionalPracticeMates } from "../tabs/practice-extra-mates.js";
import { learnPractice } from "../tabs/practice-lessons.js";

const runtime = await createRuntime(path => readFile(new URL("../game/" + path, import.meta.url), "utf8"));
const run = (op, input) => runtime(op, 0, 0, input);
const load = async (setup, line = setup.line) =>
  Object.values((await run("courseLesson", { ...setup, line, workbench: true, opening: true })).frames);
const data = (from, to, promotion) => ({ from, to, promotion });
const original = { board: { a1:"wK", h8:"bK", d5:"wR", b1:"wN", d8:"bR" } };
const capture = (await load(original, ["Rxd8+"])).at(-1);
assert.equal(capture.state.board.d8, "wR");
assert.equal(Object.values(capture.state.board).filter(piece => piece.startsWith("b")).length, 1);
const originalTrade = (await load(original, ["Nc3", "Rxd5", "Nxd5"])).at(-1);
assert.equal(originalTrade.state.status, "draw");
assert.equal(originalTrade.state.drawReason, "Insufficient material");
const replacement = basicLevels[0].lessons.find(lesson => lesson.id === "protection").exercises[1];
const newTrade = (await load(replacement.setup, ["Nc3", "Rxd5", "Nxd5"])).at(-1);
assert.equal(newTrade.state.status, "playing");
assert.equal(newTrade.state.board.d5, "wN");
assert.equal(newTrade.state.board.h7, "bP");

const groups = learnPractice.flatMap(group => group.groups ?? [group]);
const pieceSets = groups.find(group => group.id === "piece-checkmates").lessons;
assert.equal(pieceSets.length, 5);
let exercises = 0;
for (const group of groups) for (const lesson of group.lessons) {
  assert.equal(lesson.exercises.length, 25 + (additionalPracticeMates[lesson.id]?.length ?? 0), lesson.id);
  assert.equal(new Set(lesson.exercises.map(exercise => exercise.id)).size, lesson.exercises.length, lesson.id);
  const positions = new Set();
  for (const exercise of lesson.exercises) {
    exercises++;
    const first = (await load(exercise.setup)).at(-1);
    assert.ok(Object.values(first.legal).length, lesson.id + "/" + exercise.id);
    const key = JSON.stringify([first.state.turn, Object.entries(first.state.board).sort()]);
    assert.ok(!positions.has(key), "Repeated start in " + lesson.id + "/" + exercise.id);
    positions.add(key);
    assert.equal(exercise.question, undefined, lesson.id + "/" + exercise.id);
    assert.ok(!exercise.instruction.endsWith("?"), exercise.instruction);
    if (exercise.sequence) {
      const frames = await load(exercise.setup, exercise.sequence);
      assert.equal(frames.length, exercise.sequence.length + 1, exercise.id);
      assert.equal(exercise.sequence.length % 2, 1, exercise.id);
      if (exercise.mate) assert.equal(frames.at(-1).state.status, "checkmate", exercise.id);
      if (exercise.id.startsWith("extra-mate-")) {
        assert.equal(frames.length, 2 * exercise.mate, exercise.id);
        const proof = await run("lessonMateProof", { ...exercise.setup, mate: exercise.mate });
        assert.equal(proof?.mate, exercise.mate, exercise.id);
        assert.equal(exercise.rating, undefined);
      }
      continue;
    }
    if (exercise.playout) {
      if (exercise.proofDepth) {
        const proof = await run("lessonEndgameProof", {
          ...exercise.setup, goal: exercise.playout, depth: exercise.proofDepth
        });
        assert.ok(Object.values(proof?.line ?? {}).length, lesson.id + "/" + exercise.id);
      }
      if (exercise.proofMate) {
        const proof = await run("lessonMateProof", { ...exercise.setup, mate: exercise.proofMate });
        assert.equal(proof?.mate, exercise.proofMate, lesson.id + "/" + exercise.id);
      }
      continue;
    }
    const result = await run("basicLessonMove", { state: first.state, move: exercise.solution[0],
      ...moveOptions(exercise, exercise.mate), follow: exercise.follow });
    assert.ok(result, lesson.id + "/" + exercise.id);
    if (exercise.follow) {
      assert.ok(result.verifiedFollow, lesson.id + "/" + exercise.id);
      const finish = await run("basicLessonMove", { state: result.reply.state, move: exercise.follow });
      assert.ok(finish.move.captured, lesson.id);
    } else {
      assert.notEqual(lessonResult(exercise, first.state, result), "retry", lesson.id + "/" + exercise.id);
    }
    if (exercise.mate) {
      const { board, turn, analysis } = first.state;
      const proof = await run("lessonMateProof", { board, turn, ...analysis, mate: exercise.mate });
      assert.equal(proof.mate, exercise.mate, lesson.id + "/" + exercise.id);
    }
  }
}
const sacrifice = groups.flatMap(group => group.lessons).find(lesson => lesson.id === "practice-back-rank").exercises.find(item => item.id === "queen-clearance");
const sacStart = (await load(sacrifice.setup)).at(-1);
const sacResult = await run("basicLessonMove", { state: sacStart.state, move: sacrifice.solution[0], mate: 2 });
assert.equal(sacResult.reply.move.san, "Rxd8");
const sacMate = await run("basicLessonMove", { state: sacResult.reply.state, move: data("d1","d8"), mate: 1 });
assert.equal(sacMate.san, "Rxd8#");

for (const [groupId, from, to] of [["minor-endings","a8","a7"], ["conversion","d4","f5"]]) {
  const ending = groups.find(group => group.id === groupId).lessons[0].exercises[0];
  const start = (await load(ending.setup)).at(-1);
  const result = await run("basicLessonMove", {state:start.state,move:data(from,to),playout:"draw"});
  assert.equal(result.state.status,"draw");
}
const passer = (await load({ board:{ c6:"wK",a7:"wP",h8:"bK" } })).at(-1);
for (const p of ["R","Q"]) {
  const result = await run("basicLessonMove", { state: passer.state, move: data("a7","a8",p) });
  assert.equal(result.state.board.a8,"w"+p);
  assert.notEqual(result.state.status,"draw");
  assert.notEqual(result.state.status,"stalemate");
  assert.ok(!Object.values(result.legal).some(move => move.to==="a8"));
}
assert.equal(exercises, 1412);
console.log(`Replayed ${exercises} Practice setups, verified exact mate lengths, tactics, the Protection trade, and both safe promotions.`);
