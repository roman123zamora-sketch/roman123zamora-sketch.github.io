import assert from "node:assert/strict";
import { adaptiveBands, adaptiveProgress, countAdaptiveResult, customPuzzleAvailability, pickModeEntries, sameCustomFilters } from "../game/puzzle-modes.js";
import { puzzleTags } from "../game/puzzle-tags.js";
import { resolvePuzzle } from "../game/puzzle-progress.js";
import { createPuzzleBattles } from "../server/puzzle-battles.mjs";

const practice = { libraryProgress: {} };
for (const stars of [3, 2, 2, 1, 3, 2, 2, 2]) assert.equal(countAdaptiveResult(practice, stars), false);
assert.equal(adaptiveProgress(practice).streak, 5);
assert.equal(countAdaptiveResult(practice, 2), true);
assert.equal(adaptiveProgress(practice).band, 1);
assert.equal(adaptiveBands.at(-1)[0], 2500);
assert.deepEqual(adaptiveProgress({ adaptive: { band: 5, streak: 2 } }), { band: 11, streak: 2 });
for (let index = 0; index < 80; index++) countAdaptiveResult(practice, 3);
assert.equal(adaptiveProgress(practice).band, adaptiveBands.length - 1);

const resumed = { libraryProgress: {}, adaptive: { version: 2, band: 1, streak: 4 } };
function resolveResumed(id, outcome, mode, hearts = 3) {
  const attempt = { puzzle: { id, category: "checkmate", difficulty: 250 }, mode, hearts };
  resumed.active = attempt;
  resolvePuzzle(resumed, attempt, outcome);
}
resolveResumed("legacy", "solved");
assert.deepEqual(adaptiveProgress(resumed), { band: 2, streak: 0 });
resolveResumed("clean", "solved", "adaptive");
resolveResumed("switch", "abandoned", "adaptive");
resolveResumed("custom", "solved", "custom");
assert.deepEqual(adaptiveProgress(resumed), { band: 2, streak: 2 });
resolveResumed("one-heart", "solved", "adaptive", 1);
assert.deepEqual(adaptiveProgress(resumed), { band: 2, streak: 0 });

const bandFixtures = [
  { id: "last", difficulty: 355, category: "checkmate", primaryTheme: "mateIn1" },
  { id: "similar", difficulty: 355, category: "checkmate", primaryTheme: "mateIn1" },
  { id: "varied", difficulty: 360, category: "material", primaryTheme: "fork" },
  { id: "harder", difficulty: 394, category: "material", primaryTheme: "pin" },
  { id: "outside", difficulty: 400 },
  { id: "challenge", difficulty: 355, challenge: true }
];
assert.deepEqual(pickModeEntries(bandFixtures, resumed, "adaptive", "last", () => 0)
  .map(entry => entry.id), ["varied", "harder", "similar", "last"]);
resumed.adaptive.streak = 5;
assert.equal(pickModeEntries(bandFixtures, resumed, "adaptive", "last", () => 0)[0].id, "harder");

const pin = Object.keys(puzzleTags).find(id => puzzleTags[id].includes("pin"));
const ratedEntries = [{ id: pin, category: "material", difficulty: 1000 }, { id: "other", category: "checkmate", difficulty: 1000 }];
practice.custom = { min: 999, max: 1000, topics: ["pin"], category: "material" };
assert.deepEqual(pickModeEntries(ratedEntries, practice, "custom").map(entry => entry.id), [pin]);
practice.customSeen = { [pin]: true };
assert.deepEqual(pickModeEntries(ratedEntries, practice, "custom"), []);
practice.customSeen = {};
practice.custom.min = 1001;
assert.deepEqual(pickModeEntries(ratedEntries, practice, "custom"), []);

// One canonical inclusion rule drives both the picker and its visible counts.
const fork = Object.keys(puzzleTags).find(id => puzzleTags[id].includes("fork") && !puzzleTags[id].includes("pin"));
const both = Object.keys(puzzleTags).find(id => puzzleTags[id].includes("pin") && puzzleTags[id].includes("fork"));
assert.ok(both);
const pinOnly = Object.keys(puzzleTags).find(id => puzzleTags[id].includes("pin") && !puzzleTags[id].includes("fork"));
const customEntries = [
  { id: pinOnly, difficulty: 990 },
  { id: fork, difficulty: 1000 },
  { id: both, difficulty: 999 },
  { id: "untagged", difficulty: 995 },
  { id: "outside", difficulty: 1001 },
  { id: "challenge", difficulty: 1000, challenge: true }
];
const filters = { min: 990, max: 1000, topics: ["pin", "fork"] };
const seen = { [pinOnly]: true };
const counts = customPuzzleAvailability(customEntries, filters, seen);
assert.equal(counts.matching, 3, "overlapping tags must not count a puzzle twice");
assert.equal(counts.fresh, 2);
assert.equal(counts.byTopic.get("pin"), 2);
assert.equal(counts.byTopic.get("fork"), 2);
assert.equal(pickModeEntries(customEntries, { custom: filters, customSeen: seen }, "custom").length, counts.fresh);
assert.equal(customPuzzleAvailability(customEntries, { ...filters, min: 1001 }, seen).matching, 0);
assert.equal(customPuzzleAvailability(customEntries, { ...filters, topics: ["not-a-tag"] }).matching, 0);
assert.equal(customPuzzleAvailability(customEntries, { ...filters, topics: [] }).matching, 4);
assert(sameCustomFilters(filters, { ...filters, topics: ["fork", "pin", "pin"] }));
assert(!sameCustomFilters(filters, { ...filters, max: 1001 }));
assert(!sameCustomFilters(filters, { ...filters, topics: ["pin"] }));

const rate = (difficulty, outcome, { unfamiliar = true, hintsUsed = 0 } = {}) => {
  const record = { libraryProgress: {}, measuredRatings: { checkmate: 1000 } };
  const attempt = { puzzle: { id: "fixture", category: "checkmate", difficulty }, unfamiliar, hintsUsed, hearts: 3 };
  record.active = attempt;
  resolvePuzzle(record, attempt, outcome);
  resolvePuzzle(record, attempt, outcome);
  return record;
};
assert.ok(rate(1500, "solved").measuredRatings.checkmate > rate(500, "solved").measuredRatings.checkmate);
assert.ok(rate(1500, "failed").measuredRatings.checkmate > rate(500, "failed").measuredRatings.checkmate);
assert.equal(rate(1500, "solved", { hintsUsed: 1 }).measuredRatings.checkmate, 1000);
assert.equal(rate(1500, "solved", { unfamiliar: false }).measuredRatings.checkmate, 1000);

const right = { from: "a1", to: "a2" };
const wrong = { from: "a1", to: "a3" };
const puzzle = {
  category: "checkmate", difficulty: 200, origin: { board: { a1: "wR" }, turn: "w", history: [] }, line: [right],
  steps: [{ move: right, legal: [right, wrong], position: { board: { a2: "wR" }, status: "checkmate" } }]
};
let time = 100;
const games = createPuzzleBattles({
  readIndex: async () => ({ checkmate: Array.from({ length: 12 }, (_, index) => ({ id: String(index), difficulty: 200 + index })), material: [] }),
  readPuzzle: async () => puzzle, verifyAlternative: async () => ({ status: "wrong" }), now: () => time
});
const a = { id: 1, name: "A" }, b = { id: 2, name: "B" }, outsider = { id: 3, name: "C" };
const create = settings => games(a, { command: "create", settings: { seats: 3, fails: 2, seconds: 30, ...settings } });
const send = (user, code, command, data) => games(user, { code, command, ...data });
const group = await create({ group: true });
await send(b, group.code, "join");
assert.equal((await send(a, group.code, "vote")).state, "lobby");
assert.equal((await send(b, group.code, "vote")).state, "playing");
assert.match((await send(outsider, group.code, "join")).error, /started/);
assert.equal((await send(a, group.code, "move", { round: 0, step: 0, move: { from: "a1", to: "a9" } })).players[0].results.length, 0);
const wait = await send(a, group.code, "move", { round: 0, step: 0, move: right });
assert.equal(wait.players[0].waiting, true);
await send(b, group.code, "poll", { round: 0, step: 0, pointer: { x: .3, y: .4, pressed: true, from: "a1" } });
const watched = await send(a, group.code, "poll", { viewed: b.id });
assert.equal(watched.viewing, b.id);
assert.equal(watched.pointer.from, "a1");
assert.equal(watched.legal, undefined);
assert.equal((await send(b, group.code, "move", { round: 0, step: 0, move: wrong })).round, 1);
const back = await send(a, group.code, "poll", { viewed: b.id });
assert.equal(back.viewing, a.id);
assert.deepEqual(back.players.map(player => player.results), [[true], [false]]);
await send(a, group.code, "leave");
await send(b, group.code, "leave");

const timed = await create({ group: false });
await send(b, timed.code, "join");
await send(a, timed.code, "vote");
await send(b, timed.code, "vote");
await send(a, timed.code, "poll");
await send(a, timed.code, "move", { round: 0, step: 0, move: right });
time += 31000;
const done = await send(b, timed.code, "poll");
assert.equal(done.state, "finished");
assert.deepEqual(done.winner, [a.id]);

console.log("Adaptive streaks, Custom pins, first-attempt Elo, battle votes, legal moves, spectating, group advancement and timer passed.");
