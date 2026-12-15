import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { pickModeEntries, topicGroups } from "../game/puzzle-modes.js";
import { createRuntime } from "../game/luau-runtime.js";
import { puzzleTags } from "../game/puzzle-tags.js";

const root = new URL("../assets/puzzles/", import.meta.url);
const load = async path => JSON.parse(await readFile(new URL(path, root), "utf8"));
const manifest = await load("index.json");
const regular = ["checkmate", "material"].flatMap(category =>
  manifest[category].map(row => ({ ...row, category })));
const challenge = Object.values(manifest.challenge).flat();
assert.equal(challenge.length, 50);
assert.equal(new Set([...regular, ...challenge].map(row => row.id)).size, regular.length + challenge.length);
const known = new Set(Object.values(topicGroups).flatMap(group => Object.keys(group)));
for (const row of regular) {
  assert.ok(row.primaryTheme);
  assert.ok(row.stage);
  for (const tag of puzzleTags[row.id]) assert.ok(known.has(tag), tag);
  if (row.category === "material") {
    assert.ok(!puzzleTags[row.id].some(tag => known.has(tag) &&
      ["Checkmate", "Checkmate Patterns"].some(group => tag in topicGroups[group])));
  }
}

const recent = [
  { id: "latest", difficulty: 100 },
  { id: "oldest", difficulty: 130 },
  { id: "fresh", difficulty: 140 },
];
const practice = { seen: { oldest: 10, latest: 100 }, libraryProgress: {} };
assert.deepEqual(pickModeEntries(recent, practice, "adaptive").map(row => row.id), [
  "fresh", "oldest", "latest"
]);

const target = regular.find(row => puzzleTags[row.id].includes("pin") && row.difficulty >= 1000);
assert.ok(target);
const options = { custom: { min: target.difficulty, max: target.difficulty, topics: ["pin"] }, libraryProgress: {} };
for (const row of pickModeEntries(regular, options, "custom")) {
  assert.equal(row.difficulty, target.difficulty);
  assert.ok(puzzleTags[row.id].includes("pin"));
}
for (const category of ["checkmate", "material"]) {
  const sampled = regular.filter(row => row.category === category).slice(-12);
  for (const row of sampled) {
    const puzzle = await load(`${category}/${row.id}.json`);
    assert.equal(puzzle.id, row.id);
    assert.equal(puzzle.category, category);
    assert.equal(puzzle.verification.status, "passes");
    assert.equal(puzzle.exactSolutions, true);
    if (category === "material") assert.ok(puzzle.verification.crosscheck);
    assert.ok(puzzle.steps.every(step => step.legal.some(move =>
      move.from === step.move.from && move.to === step.move.to && move.promotion === step.move.promotion)));
  }
}
console.log("Shared regular bank, category-specific themes, Elo filters, freshness, and stored solution payloads passed.");

const runtime = await createRuntime(file => readFile(new URL("../game/" + file, import.meta.url), "utf8"), { puzzleOnly: true });
const origin = {
  board: { g1: "wK", g2: "wP", a1: "wR", h8: "bK", h7: "bP", a7: "bN" },
  turn: "w", castling: {}, halfmove: 0, fullmove: 25
};
const review = move => runtime("puzzleAlternative", 0, 0, { origin, prefix: [], category: "material", gain: 175, move });
assert.equal((await review({ from: "a1", to: "a7" })).status, "verified");
assert.equal((await review({ from: "a1", to: "a2" })).status, "wrong");
console.log("The Material alternate verifier uses the archived starting position and distinguishes a verified gain from a refuted move.");
const mateOrigin = { board: { f6: "wK", f7: "wQ", h8: "bK" }, turn: "w", castling: {}, halfmove: 0, fullmove: 50 };
const terminalMate = await runtime("puzzleAlternative", 0, 0, {
  origin: mateOrigin, prefix: [], category: "material", gain: 175,
  move: { from: "f7", to: "g7" }
});
assert.equal(terminalMate.status, "wrong", "Mate alone does not secure the additional material");
const slowMate = remaining => runtime("puzzleAlternative", 0, 0, {
  origin: mateOrigin, prefix: [], category: "checkmate", exactMate: true, remaining, move: { from: "f7", to: "e7" }
});
assert.equal((await slowMate(1)).status, "wrong");
const longerLine = await slowMate(2);
assert.equal(longerLine.status, "verified");
assert.equal(longerLine.branch.steps.length, 2);
const compareMate = move => runtime("puzzleAlternative", 0, 0, {
  origin: { ...mateOrigin, board: { f7: "wK", e7: "wQ", h8: "bK", h7: "bP" } }, prefix: [],
  category: "checkmate", remaining: 3, move
});
for (const to of ["e8", "f8"]) assert.equal((await compareMate({ from: "e7", to })).status, "verified");
assert.equal((await runtime("puzzleAlternative", 0, 0, {
  origin: mateOrigin, prefix: [], category: "checkmate", remaining: 2, move: { from: "f7", to: "e7" }
})).status, "wrong", "A longer forced mate fails when mate in one already exists");
assert.equal((await runtime("puzzleAlternative", 0, 0, {
  origin, prefix: [], category: "material", gain: 500, move: { from: "a1", to: "a7" }
})).status, "wrong", "A clean knight is insufficient for a rook-sized objective");
assert.equal((await runtime("puzzleAlternative", 0, 0, {
  origin, prefix: [], category: "material", gain: 175, move: { from: "a1", to: "a7" }, auditNodes: 1
})).status, "unavailable", "A cutoff is never a confirmed miss");



const { createPuzzleBattles } = await import("../server/puzzle-battles.mjs");
const battleEntries = manifest.material.slice(-30).sort((a, b) => a.difficulty - b.difficulty);
const battleDeck = new Map();
for (const entry of battleEntries) battleDeck.set(entry.id, await load(`material/${entry.id}.json`));
const battle = createPuzzleBattles({
  readIndex: async () => ({ checkmate: [], material: battleEntries, challenge: manifest.challenge }),
  readPuzzle: async entry => battleDeck.get(entry.id),
  verifyAlternative: data => runtime("puzzleAlternative", 0, 0, data)
});
const host = { id: 11, name: "Host" };
const peer = { id: 12, name: "Peer" };
const { code } = await battle(host, { command: "create", settings: { seats: 2, fails: 3, seconds: 60, group: false } });
const start = await battle(peer, { command: "join", code });
const sameRound = await battle(host, { command: "poll", code });
assert.equal(start.state, "playing");
assert.deepEqual(sameRound.board, start.board);
const puzzle = [...battleDeck.values()].find(entry => JSON.stringify(entry.origin.board) === JSON.stringify(sameRound.board.board));
assert.ok(puzzle);
let next;
for (const [step, frame] of puzzle.steps.entries()) {
  next = await battle(host, { command: "move", code, step, round: 0, move: frame.move });
}
assert.equal(next.round, 1);
assert.notDeepEqual(next.board.board, sameRound.board.board);
console.log("Two Battle players received the same round and a verified Material solve advanced to a different stored puzzle.");
