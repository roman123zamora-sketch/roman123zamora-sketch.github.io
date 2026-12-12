import { loadPublishedPuzzle, readPublishedIndex } from "./puzzle-pool.js";

export const puzzleCategories = ["checkmate", "material"];
export const puzzlesPerCategory = 25;
export const puzzlesPerLevel = puzzleCategories.length * puzzlesPerCategory;
export const levels = [
  [200, 400], [400, 600], [600, 800], [800, 1000], [1000, 1250],
  [1250, 1500], [1500, 1750], [1750, 2000], [2000, 2200], [2200, 2400],
  [2400, 2600], [2600, 2800], [2800, 3000]
];

export const challengeLevel = levels.length;
export const puzzleLevel = puzzle => puzzle.challenge ? challengeLevel : levelOf(puzzle.difficulty);

export const levelLabel = ([low, high]) => `${low}–${high}`;
export function levelOf(rating) {
  const index = levels.findIndex(([, high]) => rating < high);
  return index < 0 ? levels.length - 1 : index;
}

export async function libraryEntries() {
  const index = await readPublishedIndex();
  return puzzleCategories.flatMap(category => [
    ...(index[category] ?? []).map(entry => ({ ...entry, category })),
    ...(index.challenge?.[category] ?? []).slice(0, puzzlesPerCategory).map(entry => ({ ...entry, category, challenge: true }))
  ]);
}

export function levelEntries(entries, level, category) {
  if (level === challengeLevel) return entries.filter(entry => entry.challenge && (!category || entry.category === category));
  const [low, high] = levels[level];
  return entries.filter(entry => !entry.challenge && entry.difficulty >= low &&
    (entry.difficulty < high || level === levels.length - 1 && entry.difficulty === high) &&
    (!category || entry.category === category));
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
  return level !== challengeLevel && level > highestUnlocked(entries, practice, category);
}

export function puzzleElo(entries, practice, category) {
  const highest = entries.reduce((level, entry) => !entry.challenge && (!category || entry.category === category) &&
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
  if (puzzle?.id === entry.id && puzzle.category === entry.category && puzzle.difficulty === entry.difficulty && puzzle.revision === entry.revision &&
      (!entry.challenge || puzzle.challenge === true && puzzle.verification?.status === "passes" &&
        puzzle.steps?.length >= 10 && (entry.category !== "checkmate" || puzzle.objective?.moves >= 10))) return puzzle;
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

export function puzzleTechnique(puzzle) {
  const values = { P: 100, N: 310, B: 330, R: 500, Q: 900, K: 0 };
  const balance = position => Object.values(position.board)
    .reduce((total, piece) => total + values[piece[1]] * (piece[0] === puzzle.side ? 1 : -1), 0);
  const initial = balance(puzzle.origin);
  if (puzzle.steps.some(step => step.response && balance(step.position) <= initial - 175)) {
    return "The line gives up material before the payoff.";
  }
  if (puzzle.steps.some((step, index) => {
    const before = index ? puzzle.steps[index - 1].position : puzzle.origin;
    const after = step.afterMove ?? step.position;
    return !before.board[step.move.to] && !step.move.promotion && step.move.special !== "enpassant" &&
      after.status !== "check" && after.status !== "checkmate";
  })) return "A quiet move is part of the solution.";
  return "";
}
