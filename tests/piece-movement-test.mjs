import assert from "node:assert/strict";
import { movementLessons, movementTargets } from "../game/piece-movement.js";

const promotionTypes = ["Q", "R", "B", "N"];
for (const lesson of movementLessons) {
  for (const exercise of lesson.exercises) {
    const queue = [{ square: exercise.start, type: lesson.type, apples: exercise.apples, used: 0, promoted: "" }];
    const seen = new Set();
    const solved = new Set();
    for (let index = 0; index < queue.length; index++) {
      const { square, type, apples, used, promoted } = queue[index];
      if (!apples.length) { solved.add(promoted); continue; }
      if (exercise.limit != null && used >= exercise.limit) continue;
      const key = [square, type, apples.join(","), Number(used > 0), promoted].join("|");
      if (seen.has(key)) continue;
      seen.add(key);
      for (const move of movementTargets(square, type, exercise.color, apples, used === 0 ? exercise.passing : undefined)) {
        const remaining = apples.filter(apple => apple !== move.capture);
        for (const newType of move.promotion ? promotionTypes : [type]) {
          queue.push({ square: move.to, type: newType, apples: remaining, used: used + 1,
            promoted: move.promotion ? newType : promoted });
        }
      }
    }
    assert.ok(solved.size, exercise.title);
    if (exercise.title.toLowerCase().includes("promot")) {
      for (const promoted of promotionTypes) assert.ok(solved.has(promoted), exercise.title + " " + promoted);
    }
  }
}
assert.ok(!movementTargets("a1", "R", "w", ["a3"]).some(move => move.to === "a4"));
assert.ok(!movementTargets("e2", "P", "w", ["e3"]).some(move => move.to === "e4"));
assert.ok(!movementTargets("e2", "P", "w", []).some(move => move.to === "f3"));
assert.ok(movementTargets("e5", "P", "w", ["d5"], "d6").some(move => move.to === "d6" && move.capture === "d5"));
console.log("Every apple exercise is solvable, including both promotion routes with all four pieces.");
