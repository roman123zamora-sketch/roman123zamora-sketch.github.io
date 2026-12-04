import { loadPublishedPuzzle, readPublishedIndex } from "./puzzle-pool.js";

export const puzzleCategories = ["checkmate", "material"];
export const puzzlesPerCategory = 25;
export const puzzlesPerLevel = puzzleCategories.length * puzzlesPerCategory;
export const levels = [
  [200, 399], [400, 599], [600, 799], [800, 999],
  [1000, 1249], [1250, 1499], [1500, 1749], [1750, 1999],
  [2000, 2249], [2250, 2500]
];

export const levelLabel = ([low, high]) => `${low}–${high}`;
export function levelOf(rating) {
  const index = levels.findIndex(([, high]) => rating <= high);
  return index < 0 ? levels.length - 1 : index;
}

export async function libraryEntries() {
  const index = await readPublishedIndex();
  return puzzleCategories.flatMap(category => (index[category] ?? []).map(entry => ({ ...entry, category })));
}

export function levelEntries(entries, level, category) {
  const [low, high] = levels[level];
  return entries.filter(entry => entry.difficulty >= low && entry.difficulty <= high && (!category || entry.category === category));
}

export const solvesToUnlock = 10;

export function bestStars(progress, id) {
  const value = progress?.[id];
  if (value === "solved") return 1;
  if (value === "failed" || value === "skipped") return 0;
  return Number.isInteger(value) && value >= 0 && value <= 3 ? value : undefined;
}

export function levelProgress(entries, progress, level, category) {
  const puzzles = levelEntries(entries, level, category);
  const count = puzzles.filter(entry => bestStars(progress, entry.id) > 0).length;
  return { count, available: puzzles.length, complete: puzzles.length > 0 && count === puzzles.length };
}

export function highestUnlocked(entries, practice, category) {
  let level = Math.min(levels.length - 1, Math.max(0, practice.previouslyUnlocked?.[category] ?? 0));
  while (level < levels.length - 1 &&
         levelProgress(entries, practice.libraryProgress, level, category).count >= solvesToUnlock) level++;
  return level;
}

export function levelLock(entries, practice, level, category) {
  return level > highestUnlocked(entries, practice, category);
}

export function puzzleElo(entries, practice, category) {
  const highest = entries.reduce((level, entry) => (!category || entry.category === category) &&
    bestStars(practice.libraryProgress, entry.id) > 0 ? Math.max(level, levelOf(entry.difficulty)) : level, -1);
  return highest < 0 ? "Unrated" : levelLabel(levels[highest]);
}

export function practiceQueue(entries, practice, category, level, recentId) {
  const seen = practice.seen ?? {};
  const group = entry => {
    const best = bestStars(practice.libraryProgress, entry.id);
    return best > 0 ? 2 : best === undefined && !seen[entry.id] ? 0 : 1;
  };
  const puzzles = levelEntries(entries, level, category);
  const unfinished = puzzles.filter(entry => group(entry) < 2);
  return (unfinished.length ? unfinished : puzzles).sort((a, b) =>
    group(a) - group(b) || Number(a.id === recentId) - Number(b.id === recentId) ||
    (seen[a.id] ?? 0) - (seen[b.id] ?? 0));
}

export async function openLibraryPuzzle(entry) {
  const puzzle = await loadPublishedPuzzle(entry.category, entry);
  if (puzzle?.id === entry.id && puzzle.category === entry.category && puzzle.difficulty === entry.difficulty && puzzle.revision === entry.revision) return puzzle;
}

const samePuzzleMove = (answer, move) => answer.from === move.from && answer.to === move.to &&
  (answer.promotion ?? null) === (move.promotion ?? null);

export function isLegalPuzzleMove(step, move) {
  return Object.values(step?.legal ?? {}).some(legal => samePuzzleMove(legal, move));
}

export function puzzleChoice(step, move) {
  if (samePuzzleMove(step.move, move)) return step;
  return step.alternatives?.find(branch => samePuzzleMove(branch.steps[0].move, move));
}
