import assert from "node:assert/strict";
import { premoveIntent, projectPremoves } from "../game/premove-preview.js";

const position = Object.freeze({ g1: "wN", e1: "wK", h1: "wR", g5: "bB", a7: "wP", a8: "bR" });
const first = premoveIntent(position, "g1", "f3", "w");
const second = premoveIntent(projectPremoves(position, [first]).board, "f3", "g5", "w");
const chained = projectPremoves(position, [first, second]);
assert.equal(chained.board.g5, "wN");
assert.deepEqual([...chained.destinations], ["g5"]);
assert.deepEqual([...chained.trail], [["f3", [1]], ["g5", [2]]]);
const returned = premoveIntent(chained.board, "g5", "f3", "w");
assert.deepEqual([...projectPremoves(position, [first, second, returned]).trail], [["f3", [1, 3]], ["g5", [2]]]);
assert.deepEqual([...projectPremoves({ ...position, f3: "wN", g1: undefined }, [second]).trail], [["g5", [1]]]);
assert.equal(chained.board.f3, undefined);
assert.equal(position.g5, "bB");
assert.equal(projectPremoves({ ...position, g1: undefined }, [first, second]).board.g5, "bB");
assert.equal(projectPremoves({ ...position, g1: undefined, f3: "wN" }, [second]).board.g5, "wN");
assert.equal(projectPremoves(position, [first]).board.f3, "wN");

for (const [side, from, to, rookFrom, rookTo] of [
  ["w", "e1", "g1", "h1", "f1"], ["b", "e8", "c8", "a8", "d8"]
]) {
  const real = { [from]: side + "K", [rookFrom]: side + "R" };
  const castle = premoveIntent(real, from, to, side);
  const preview = projectPremoves(real, [castle]);
  assert.deepEqual(preview.board, { [to]: side + "K", [rookTo]: side + "R" });
  assert.deepEqual([...preview.trail], [[to, [1]], [rookTo, [1]]]);
  assert.equal(premoveIntent({ ...real, [rookTo]: side + "N" }, from, to, side), undefined);
}
for (const [side, from, to] of [
  ["w", "a7", "a8"], ["b", "a2", "a1"]
]) {
  const real = { [from]: side + "P" };
  const intent = premoveIntent(real, from, to, side);
  assert.equal(intent.needsPromotion, true);
  for (const promotion of ["Q", "R", "B", "N"]) {
    const first = { ...intent, promotion };
    const preview = projectPremoves(real, [first]);
    assert.equal(preview.board[to], side + promotion);
    const destination = [..."abcdefgh"].flatMap(file => Array.from({ length: 8 }, (_, index) => file + (index + 1)))
      .find(square => premoveIntent(preview.board, to, square, side));
    const next = premoveIntent(preview.board, to, destination, side);
    assert.equal(next.piece, side + promotion);
    assert.equal(next.needsPromotion, undefined);
    assert.equal(projectPremoves(real, [first, next]).board[destination], side + promotion);
  }
}
console.log("Chained moves, captures, queue replay, castling and promotion previews passed.");

const guard = { b1: "wN", c3: "wP", d2: "wP", e3: "wP", a1: "wR", a2: "wP" };
const recapture = premoveIntent(guard, "b1", "c3", "w");
assert.equal(recapture.requiresCapture, true);
assert.equal(projectPremoves(guard, [recapture]).board.c3, "wN");
assert.equal(premoveIntent(guard, "d2", "e3", "w").requiresCapture, true);
assert.equal(premoveIntent(guard, "d2", "d6", "w"), undefined);
assert.ok(premoveIntent(guard, "a1", "a4", "w"));
const blockedCapture = { h1: "wR", a8: "bR", a5: "bK" };
const toFile = premoveIntent(blockedCapture, "h1", "a1", "w");
assert.ok(premoveIntent(projectPremoves(blockedCapture, [toFile]).board, "a1", "a8", "w"));
assert.ok(premoveIntent({ c1: "wB", d2: "wP", f4: "bR" }, "c1", "f4", "w"));
assert.equal(premoveIntent({ h1: "wR" }, "h1", "n1", "w"), undefined);
