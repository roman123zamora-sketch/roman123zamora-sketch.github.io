import assert from "node:assert/strict";
import { bestHearts, highestUnlocked, levelEntries, levelLock, levelProgress, levelOf, levels, practiceQueue,
  puzzleCategories, puzzleElo } from "../game/puzzle-library.js";
import { attemptHearts, loadPractice, migrateLibraryProgress, preserveLadderUnlocks, puzzleProgressKey, resolvePuzzle, spendPuzzleHints } from "../game/puzzle-progress.js";

const storage = new Map();
globalThis.localStorage = { getItem: key => storage.get(key) ?? null, setItem: (key, value) => storage.set(key, value) };
const deck = levels.flatMap(([minimum], level) => puzzleCategories.flatMap(category =>
  Array.from({ length: 25 }, (_, index) => ({ id: `${level}-${category}-${index}`, category, difficulty: minimum + index }))));
const band = (level, category = "checkmate") => levelEntries(deck, level, category);

for (const [hearts, expected] of [[3, [3, 2, 1, 1]], [2, [2, 1, 1, 1]], [1, [1, 1, 1, 1]], [0, [0, 0, 0, 0]]]) {
  const active = { hearts };
  for (const remaining of expected) {
    spendPuzzleHints(active);
    assert.equal(active.hearts, remaining);
    assert.equal(attemptHearts(active, "solved"), remaining);
    assert.equal(attemptHearts(active, "abandoned"), 0);
  }
}
const revealed = { hearts: 3 };
spendPuzzleHints(revealed, 2);
assert.equal(revealed.hearts, 2);
const practice = loadPractice();
function play(puzzle, hearts = 3, hintsUsed = 0, outcome = "solved") {
  const active = { puzzle, hearts, hintsUsed };
  practice.active = active;
  return resolvePuzzle(practice, active, outcome);
}

assert.equal(puzzleElo(deck, practice), "Unrated");
for (const item of band(0).slice(0, 9)) play(item);
const next = band(0)[9];
assert.equal(play(next, 0, 4, "failed"), 0);
assert.equal(bestHearts(practice.libraryProgress, next.id), 0);
assert.equal(levelLock(deck, practice, 1, "checkmate"), true);
assert.equal(play(next, 2), 2);
assert.equal(highestUnlocked(deck, practice, "checkmate"), 1);
assert.equal(highestUnlocked(deck, practice, "material"), 0);
assert.equal(puzzleElo(deck, practice), "200–400");
assert.equal(play(next, 1), 1);
play(next, 3, 0, "abandoned");
assert.equal(bestHearts(loadPractice().libraryProgress, next.id), 2);
assert.equal(levelProgress(deck, practice.libraryProgress, 0, "checkmate").count, 10);
play(next);
assert.equal(bestHearts(loadPractice().libraryProgress, next.id), 3);
play(band(1)[0], 1);
assert.equal(puzzleElo(deck, practice), "400–600");

const tried = band(1)[1];
play(tried, 0);
assert.equal(practiceQueue(deck, practice, "checkmate", 1)[0].id, tried.id);
practice.seen = Object.fromEntries(band(1).map(entry => [entry.id, 1]));
for (const item of band(1).slice(2)) play(item);
assert.deepEqual(practiceQueue(deck, practice, "checkmate", 1, tried.id).map(entry => entry.id), [tried.id]);
play(tried);
assert.deepEqual(practiceQueue(deck, practice, "checkmate", 1), [band(1)[0]]);

const legacy = {
  ratings: { checkmate: 100, material: 100 }, rated: [], earnedLevel: 0, tacticalLibraryMigrated: true,
  libraryProgress: Object.fromEntries(band(0).slice(0, 10).map(entry => [entry.id, "solved"])),
  previouslyUnlocked: { material: 4 }
};
legacy.libraryProgress[band(0)[10].id] = "failed";
legacy.libraryProgress[band(0)[11].id] = 2;
storage.set(puzzleProgressKey, JSON.stringify(legacy));
const upgraded = loadPractice();
migrateLibraryProgress(deck, upgraded);
assert.equal(highestUnlocked(deck, upgraded, "checkmate"), 1);
assert.equal(highestUnlocked(deck, upgraded, "material"), 4);
assert.equal(bestHearts(loadPractice().libraryProgress, band(0)[0].id), 1);
assert.equal(bestHearts(loadPractice().libraryProgress, band(0)[10].id), 0);
assert.equal(bestHearts(loadPractice().libraryProgress, band(0)[11].id), 2);
console.log("Distinct unlocks, hint costs, replay bests, unfinished selection, migration and Puzzle Elo passed.");


assert.equal(levels.length, 13);
for (let i = 0; i < levels.length; i++) {
  const [low, high] = levels[i];
  const entries = [{ difficulty: low, category: "checkmate" }, { difficulty: high, category: "checkmate" }];
  assert.equal(levelOf(low), i);
  assert.equal(levelOf(high), Math.min(i + 1, levels.length - 1));
  assert.equal(levelEntries(entries, i, "checkmate").length, i === levels.length - 1 ? 2 : 1);
}
const oldLadder = Object.fromEntries(puzzleCategories.map(category => [category, [
  Array.from({length: 10}, (_, i) => "migration-" + category + "-" + i), []
]]));
const migrated = { libraryProgress: Object.fromEntries(oldLadder.checkmate[0].map(id => [id, 3])) };
preserveLadderUnlocks(oldLadder, migrated);
assert.equal(migrated.previouslyUnlocked.checkmate, 1);
assert.equal(migrated.previouslyUnlocked.material, 0);
assert.equal(migrated.libraryProgress[oldLadder.checkmate[0][0]], 3);


// The menu order is authoritative, including after wrapping and during star replays.
for (const category of puzzleCategories) {
  const [first, ...others] = band(0, category);
  const tier = [first, ...others];
  const progress = { libraryProgress: { [tier[15].id]: 1, [tier[16].id]: 2, [tier[18].id]: 0 } };
  const queue = after => practiceQueue(deck, progress, category, 0, after).map(item => item.id);
  assert.deepEqual(queue(tier[15].id).slice(0, 2), [tier[17].id, tier[18].id]);
  assert.equal(queue(tier[24].id)[0], first.id);
  for (const item of tier) progress.libraryProgress[item.id] = 1;
  assert.equal(queue(tier[15].id)[0], tier[16].id);
  progress.libraryProgress[tier[16].id] = 3;
  progress.libraryProgress[tier[17].id] = 2;
  assert.deepEqual(queue(tier[15].id).slice(0, 2), [tier[17].id, tier[18].id]);
  for (const item of tier) progress.libraryProgress[item.id] = 3;
  assert.deepEqual(queue(tier[15].id), []);
}
