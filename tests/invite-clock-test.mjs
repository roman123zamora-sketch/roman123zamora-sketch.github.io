import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRuntime } from "../game/luau-runtime.js";

const dispatch = await createRuntime(path => readFile(new URL("../game/" + path, import.meta.url), "utf8"));
let time = 1000;
const call = async (op, ...args) => Object.values(await dispatch(op, time, ...args));
const action = (user, kind, data) => call("action", user, kind, data);
const code = number => String(number).padStart(36, "0");
for (let user = 1; user <= 13; user++) await call("join", user, "Player " + user);
const states = events => events.filter(event => event.kind === "state");

assert.equal(states(await action(1, "createInvite", { code: code(1), baseSeconds: 60, increment: 2 })).length, 0);
time += 45;
await call("tick");
const waiting = (await action(1, "resume")).find(event => event.kind === "inviteRoom");
assert.equal(waiting.data.count, 1);
assert.equal(waiting.data.baseSeconds, 60);
assert.equal(states(await action(1, "joinInvite", { code: code(1) })).length, 0);
const started = states(await action(2, "joinInvite", { code: code(1) }));
assert.equal(started.length, 2);
const white = started.find(event => event.data.side === "w");
const black = started.find(event => event.data.side === "b");
assert.deepEqual(white.data.clocks, { w: 60, b: 60 });
assert.equal(white.data.turnStarted, time);
assert.equal((await action(3, "joinInvite", { code: code(1) }))[0].kind, "reject");

time += 6;
const moved = states(await action(white.user, "move", { from: "e2", to: "e4" }));
assert.equal(moved.length, 2);
assert.deepEqual(moved[0].data.clocks, { w: 56, b: 60 });
assert.equal(moved[0].data.turnStarted, time);
const fast = states(await action(black.user, "move", { from: "e7", to: "e5", premove: true }));
assert.equal(fast[0].data.clocks.b, 61.9);
const slow = states(await (async () => {
  time += 1;
  return action(white.user, "move", { from: "g1", to: "f3", premove: true });
})());
assert.equal(slow[0].data.clocks.w, 57);
time += 62;
const flagged = (await call("tick")).filter(event => event.kind === "result");
assert.equal(flagged.find(event => event.user === black.user).data.reason, "Timeout");
assert.equal(flagged[0].data.clocks.b, 0);

assert.deepEqual(await action(4, "fourBot", {}), []);
assert.deepEqual(await action(4, "queueFour", {}), []);
await assert.rejects(dispatch("review", time, 0, { variant: "four", moves: [] }), /Unsupported chess variant/);

await action(9, "createInvite", { code: code(9) });
assert.equal((await action(9, "leaveInvite")).filter(event => event.kind === "inviteClosed").length, 1);
assert.equal((await action(11, "joinInvite", { code: code(9) }))[0].kind, "reject");
assert.equal(states(await action(11, "queue", { baseSeconds: 60 })).length, 0);
assert.equal(states(await action(12, "queue", { baseSeconds: 300 })).length, 0);
const queuedMatch = states(await action(13, "queue", { baseSeconds: 60 }));
assert.deepEqual(queuedMatch.map(event => event.user), [11, 13]);
assert.deepEqual(queuedMatch[0].data.clocks, { w: 60, b: 60 });
console.log("Invite admission, duplicate joins, closure, clock start, increment, timeout and queue controls passed.");
