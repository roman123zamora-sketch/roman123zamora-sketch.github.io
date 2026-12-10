import assert from "node:assert/strict";
import { annotationRoute, arrowOutline } from "../ui/board-annotations.js";

assert.deepEqual(annotationRoute("a1", "a8"), ["a1", "a8"]);
assert.deepEqual(annotationRoute("a1", "h8"), ["a1", "h8"]);
assert.deepEqual(annotationRoute("a1", "b3"), ["a1", "a3", "b3"]);
assert.deepEqual(annotationRoute("a1", "b3", undefined, ["b1", "b2"]), ["a1", "b1", "b3"]);
assert.deepEqual(annotationRoute("d4", "b3", undefined, ["d3", "c3"]), ["d4", "d3", "b3"]);
assert.deepEqual(annotationRoute("d4", "b3"), ["d4", "b4", "b3"]);
const crossedKnightBend = ["a2", "a3", "b3"];
assert.deepEqual(annotationRoute("a1", "b3", undefined, crossedKnightBend), ["a1", "a3", "b3"]);
assert.deepEqual(annotationRoute("a1", "c3", undefined, crossedKnightBend), ["a1", "c3"]);
assert.equal(annotationRoute("a1", "b8"), undefined);
assert.equal(annotationRoute("a1", "b6"), undefined);
assert.equal(annotationRoute("a1", "b4"), undefined);
assert.equal(annotationRoute("a1", "a1"), undefined);
assert.equal(annotationRoute("a4", "d1", square => square === "a4" || square === "d1"), undefined);
console.log("Straight and diagonal rays, knight elbows, illegal angles and board bounds passed.");

const distance = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);
const close = (actual, expected) => assert.ok(Math.abs(actual - expected) < 1e-9);
for (const route of [
  [{ x: 0, y: 0 }, { x: 0, y: 100 }],
  [{ x: 0, y: 0 }, { x: 100, y: 0 }],
  [{ x: 0, y: 0 }, { x: 100, y: 100 }],
  [{ x: 100, y: 0 }, { x: 0, y: 100 }],
  [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 50 }],
  [{ x: 0, y: 0 }, { x: 0, y: 50 }, { x: 100, y: 50 }]
]) {
  const outline = arrowOutline(route, 50);
  const index = route.length;
  const left = outline[index], tip = outline[index + 1], right = outline[index + 2];
  const center = { x: (left.x + right.x) / 2, y: (left.y + right.y) / 2 };
  close(distance(tip, center), 15);
  close(distance(left, right), 20);
  close(distance(outline[0], outline.at(-1)), 10);
  close(distance(outline[index - 1], outline[index + 3]), 10);
  assert.deepEqual(tip, route.at(-1));
}
console.log("Arrowhead length, head width, shaft width and center alignment agree across arrow directions.");
