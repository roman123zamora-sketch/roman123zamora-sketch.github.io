import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRuntime } from "../game/luau-runtime.js";
import { basicLevels, lessonResult, moveOptions } from "../tabs/basic-lessons.js";
import { movementTargets } from "../game/piece-movement.js";

const runtime = await createRuntime(path => readFile(new URL("../game/" + path, import.meta.url), "utf8"));
const run = (op, input) => runtime(op, 0, 0, input);
for (const level of basicLevels) for (const lesson of level.lessons) for (const exercise of lesson.exercises) {
  assert.equal(exercise.question, undefined, exercise.instruction);
  if (exercise.placement) {
    const { board, targets } = exercise.placement;
    for (const { from, to } of exercise.solution) {
      assert.equal(board[from], targets[to], lesson.id);
      assert(movementTargets(from, board[from][1], "w", Object.keys(board)).some(move => move.to === to));
    }
    continue;
  }
  const { frames } = await run("courseLesson", { ...exercise.setup, workbench: true });
  let frame = Object.values(frames).at(-1);
  if (exercise.deny) {
    assert(!Object.values(frame.legal).some(move => move.from === "e1" && move.to === exercise.deny), exercise.instruction);
    continue;
  }
  if (exercise.deniedMove) {
    const { from, to } = exercise.deniedMove;
    assert(!Object.values(frame.legal).some(move => move.from === from && move.to === to));
    continue;
  }
  if (exercise.mate > 1) {
    for (const candidate of Object.values(frame.legal)) {
      const short = await run("basicLessonMove", { state: frame.state, move: candidate, mate: exercise.mate - 1 });
      assert.equal(short?.forcesMate, false, "Advertised mate should be shortest: " + exercise.instruction);
    }
  }
  let outcome;
  const captures = new Set(exercise.captures ?? []);
  let mate = exercise.mate;
  const pending = [...exercise.solution];
  while (pending.length || (mate && outcome === "continue")) {
    let move = pending.shift();
    if (!move) {
      for (const candidate of Object.values(frame.legal)) {
        const proof = await run("basicLessonMove", { state: frame.state, move: candidate, mate });
        if (proof?.forcesMate) { move = candidate; break; }
      }
    }
    assert(move, exercise.instruction);
    const result = await run("basicLessonMove", { state: frame.state, move, ...moveOptions(exercise, mate) });
    assert(result, exercise.instruction + " · " + JSON.stringify(move));
    if (exercise.goal === "combat") {
      assert(!result.reply, exercise.instruction + " hangs a piece after " + result.san);
      captures.delete(move.to);
      outcome = captures.size ? "continue" : "complete";
    } else {
      outcome = lessonResult(exercise, frame.state, result);
      assert.notEqual(outcome, "retry", exercise.instruction + " · " + result.san);
    }
    if (outcome === "complete") break;
    if (mate) mate--;
    frame = result.reply ?? result.continue;
    assert(frame, exercise.instruction);
  }
  assert.equal(outcome, "complete", exercise.instruction);
}
console.log("All Basics examples solved with legal moves, verified defenses, and forced mate replies.");
