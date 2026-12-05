import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRuntime } from "../game/luau-runtime.js";

const run = await createRuntime(path => readFile(new URL("../game/" + path, import.meta.url), "utf8"));
const call = async (operation, ...args) => Object.values(await run(operation, 1000, ...args));
const action = (id, name, data) => call("action", id, name, data);
const code = "01234567-89ab-cdef-0123-456789abcdef";
await call("join", 1, "Host");
await call("join", 2, "Guest");

const failed = await action(1, "createInvite", { code, custom: true, hostSide: "b", setup: { board: { e1: "wK" }, turn: "b" } });
assert.match(failed.find(event => event.kind === "reject").data.reason, /exactly one king/);
const duplicate = await action(1, "createInvite", { code, custom: true, hostSide: "w",
  setup: { board: { e1: "wK", d1: "wK", e8: "bK" }, turn: "w" } });
assert.match(duplicate.find(event => event.kind === "reject").data.reason, /exactly one king/);
const board = { e1: "wK", e8: "bK", a7: "bQ", b7: "bQ" };
const setup = { board, turn: "b" };
const waiting = await action(1, "createInvite", { code, custom: true, hostSide: "b", setup });
assert.deepEqual(waiting.find(event => event.kind === "inviteRoom").data.setup, setup);
const clients = (await action(2, "joinInvite", { code })).filter(event => event.kind === "state");
assert.equal(clients.length, 2);
for (const client of clients) {
  assert.deepEqual(client.data.state.board, board);
  assert.equal(client.data.state.turn, "b");
  assert.equal(client.data.side, client.user === 1 ? "b" : "w");
  assert.equal(client.data.clocks, undefined);
}
const { matchId, revision } = clients[0].data;
const outOfTurn = await action(2, "move", { matchId, revision, from: "e1", to: "d1" });
assert.match(outOfTurn.find(event => event.kind === "reject").data.reason, /not your turn/);
const moved = await action(1, "move", { matchId, revision, from: "b7", to: "b6" });
assert.equal(moved.find(event => event.kind === "state").data.state.history[0].san, "Qbb6");
const ended = await action(2, "resign");
const saved = ended.find(event => event.kind === "save" && event.user === 1).data;
assert.equal(saved.chessElo, 400);
const record = Object.values(saved.history)[0];
assert.deepEqual(record.setup, setup);
const replay = Object.values(await run("review", 1000, 1, { variant: "chess", setup: record.setup, moves: Object.values(record.moves) }));
assert.equal(replay[1].board.b6, "bQ");
await action(1, "rematch");
const rematch = (await action(2, "rematchRespond", { accept: true })).filter(event => event.kind === "state");
assert.equal(rematch.length, 2);
assert.equal(rematch.find(event => event.user === 1).data.side, "b");
assert.deepEqual(rematch[0].data.state.board, board);
console.log("Custom position validation, color, turn, SAN, unrated result, saved replay, and rematch passed.");

await call("join", 3, "Feature host");
await call("join", 4, "Feature guest");
const optionsCode = "01234567-89ab-cdef-0123-456789abcdea";
await action(3, "createInvite", {
  code: optionsCode, custom: true, hostSide: "b", setup,
  features: { eval: true, grades: true, undo: true, reset: true, hide: true, hideGrades: true }
});
const stateFor = (events, user) => events.find(event => event.kind === "state" && event.user === user).data;
let live = stateFor(await action(4, "joinInvite", { code: optionsCode }), 3);
assert.equal(live.guidedChallenge.hidden, false);
assert.equal(live.guidedChallenge.gradesHidden, false);
assert.ok(live.state.analysis);
const play = (id, from, to) => action(id, "move", { matchId: live.matchId, revision: live.revision, from, to });
async function agree(sender, recipient, request) {
  const pending = await action(sender, "guidedRequest", { matchId: live.matchId, revision: live.revision, request });
  const { id: requestId } = stateFor(pending, recipient).guidedChallenge.request;
  const response = { matchId: live.matchId, requestId, accept: true };
  assert.equal((await action(sender, "guidedResponse", response)).length, 0);
  const accepted = await action(recipient, "guidedResponse", response);
  live = stateFor(accepted, 3);
  assert.deepEqual(live.state.board, stateFor(accepted, 4).state.board);
  return accepted;
}
live = stateFor(await play(3, "b7", "b6"), 3);
await agree(3, 4, "undo");
assert.deepEqual(live.state.board, board);
live = stateFor(await play(3, "b7", "b6"), 3);
await agree(4, 3, "reset");
assert.deepEqual(live.state.board, board);
assert.equal(live.state.turn, "b");
const hidden = await agree(3, 4, "hide");
assert.equal(stateFor(hidden, 4).guidedChallenge.hidden, true);
const gradesHidden = await agree(4, 3, "hideGrades");
assert.equal(stateFor(gradesHidden, 4).guidedChallenge.gradesHidden, true);
const rejected = await action(1, "guidedRequest", {
  matchId: rematch[0].data.matchId, revision: rematch[0].data.revision, request: "hide"
});
assert.equal(rejected.length, 0);

await call("join", 5, "Kings host");
await call("join", 6, "Kings guest");
const kingsCode = "01234567-89ab-cdef-0123-456789abcdeb";
const kings = { board: { a1: "wK", h8: "bK" }, turn: "w" };
const kingsRoom = await action(5, "createInvite", { code: kingsCode, custom: true, hostSide: "w", setup: kings });
assert.deepEqual(kingsRoom.find(event => event.kind === "inviteRoom").data.setup, kings);
const kingsGame = await action(6, "joinInvite", { code: kingsCode });
assert.equal(kingsGame.find(event => event.kind === "result").data.result, "draw");
console.log("Feature switches, mutual consent, custom reset, and kings-only start passed.");
