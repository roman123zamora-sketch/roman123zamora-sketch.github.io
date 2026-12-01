import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRuntime } from "../game/luau-runtime.js";

const dispatch = await createRuntime(path => readFile(new URL("../game/" + path, import.meta.url), "utf8"));
const events = async (op, time, user, kind, data) => Object.values(await dispatch(op, time, user, kind, data));
const moves = response => response.filter(event => event.kind === "state")
  .flatMap(event => Object.values(event.data.state.history));

await events("join", 100, 1, "Tester");
await events("action", 100, 1, "bot", { rating: 200 });
await events("action", 100, 1, "move", { from: "e2", to: "e4" });
assert.equal(moves(await events("tick", 100.99)).length, 0);
assert.equal(moves(await events("tick", 101)).at(-1).color, "b");

await events("action", 101, 1, "leave");
await events("action", 102, 1, "fourBot", { ratings: { B: 200, Y: 200, G: 200 } });
await events("action", 102, 1, "move", { from: "h2", to: "h4" });
for (const [index, color] of ["B", "Y", "G"].entries()) {
  assert.equal(moves(await events("tick", 102.99 + index)).length, 0);
  assert.equal(moves(await events("tick", 103 + index)).at(-1).color, color);
}
await events("action", 106, 1, "move", { from: "g2", to: "g4" });
await events("action", 106.1, 1, "reset");
assert.equal(moves(await events("tick", 107)).length, 0);
console.log("Standard and all four-player bot turns wait one second, and reset cancels a waiting reply.");

await events("action", 108, 1, "leave");
await events("action", 110, 1, "bot", { rating: 200, botMode: "guided" });
const first = moves(await events("action", 110, 1, "move", { from: "e2", to: "e4" })).at(-1);
assert.deepEqual([first.from, first.to, first.color], ["e2", "e4", "w"]);
assert(first.gradeAnalysis.bestScore && first.gradeAnalysis.playedScore);
assert.equal(moves(await events("tick", 111.99)).length, 0);
const guidedReply = (await events("tick", 112)).find(event => event.kind === "state").data;
assert.equal(guidedReply.state.turn, "w");
const reply = Object.values(guidedReply.state.history).at(-1);
assert.equal(reply.color, "b");
assert(reply.gradeAnalysis.bestScore && reply.gradeAnalysis.playedScore);
assert.equal(guidedReply.guidedReadyAt, 114);
const early = await events("action", 113.99, 1, "move", { from: "d2", to: "d4" });
assert(early.some(event => event.kind === "reject"));
assert.equal(moves(await events("action", 114, 1, "move", { from: "d2", to: "d4" })).at(-1).color, "w");
await events("action", 114.1, 1, "undo");
assert.equal(moves(await events("tick", 116)).length, 0);
console.log("Guided Practice holds both moves for two seconds and Undo cancels the waiting reply.");
