import assert from "node:assert/strict";
import { annotationRoute } from "../ui/board-annotations.js";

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
