import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { teacherRatings } from "../game/teacher.js";
import { openingBook } from "../game/opening-book.js";
import { buildOpeningTree } from "../tabs/opening-tree.js";
import { createRuntime } from "../game/luau-runtime.js";

const dispatch = await createRuntime(path => readFile(new URL("../game/" + path, import.meta.url), "utf8"));
const events = async (...args) => Object.values(await dispatch(...args));
for (const [index, rating] of teacherRatings.entries()) {
  const user = index + 1;
  const time = 100 + index * 3;
  await events("join", time, user, "Tester");
  const side = index % 2 ? "w" : "b";
  const started = (await events("action", time, user, "bot", { rating, side }))
    .find(event => event.user === user && event.kind === "state").data;
  assert.equal(started.side, side);
  assert.equal(started.players[side === "w" ? "b" : "w"], "Teacher");
  assert.equal(started.level, rating);
  if (side === "w") await events("action", time, user, "move", { from: "e2", to: "e4" });
  const reply = (await events("tick", time + 1)).find(event => event.user === user && event.kind === "state");
  assert.equal(reply.data.state.turn, side);
  await events("action", time + 1, user, "resign");
  const profile = (await events("action", time + 1, user, "profile")).find(event => event.kind === "profile").data;
  assert.equal(Object.values(profile.history)[0].opp, "Teacher");
  const rematch = (await events("action", time + 1, user, "rematch")).find(event => event.kind === "state").data;
  assert.equal(rematch.level, rating);
  assert.equal(rematch.side, side);
  assert.equal(Object.values(rematch.state.history).length, 0);
  await events("action", time + 1, user, "leave");
}

const { positions } = await buildOpeningTree({ run: (op, data) => dispatch(op, 160, 0, data) });
for (const [key, node] of positions) {
  if (!node.edges.size) continue;
  assert.deepEqual(new Set(openingBook.get(key)), new Set(node.edges.keys()));
}
const mate = { board: { f6: "wK", f7: "wQ", h8: "bK" }, positions: {}, castling: {},
  turn: "w", halfmove: 0, fullmove: 20, history: [] };
const counts = [];
for (const rating of [200, 800, 1600, 3000]) {
  let hits = 0;
  for (let i = 0; i < 12; i++) {
    const reply = await dispatch("botPreview", 160, 0, { rating, state: mate, seed: 47 + i * 1379, useBook: false });
    if (reply.move.from === "f7" && reply.move.to === "g7") hits++;
  }
  counts.push(hits);
}
assert(counts[0] < counts.at(-1));
assert.equal(counts.at(-1), 12);
console.log("Teacher lifecycle at every rating, all Learn continuations, mate recognition by strength", counts);
