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
export const minimumChallengeMoves = 5;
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
    ...(index.challenge?.[category] ?? []).map(entry => ({ ...entry, category, challenge: true }))
  ]);
}

export function levelEntries(entries, level, category) {
  if (level === challengeLevel) return entries.filter(entry => entry.challenge && (!category || entry.category === category))
    .sort((a, b) => (a.challengeOrder ?? 0) - (b.challengeOrder ?? 0));
  const [low, high] = levels[level];
  return entries.filter(entry => !entry.challenge && entry.difficulty >= low &&
    (entry.difficulty < high || level === levels.length - 1 && entry.difficulty === high) &&
    (!category || entry.category === category));
}

export const solvesToUnlock = 10;

export function bestHearts(progress, id) {
  const value = progress?.[id];
  if (value === "solved") return 1;
  if (value === "failed" || value === "skipped") return 0;
  return Number.isInteger(value) && value >= 0 && value <= 3 ? value : undefined;
}

export function levelProgress(entries, progress, level, category) {
  const puzzles = levelEntries(entries, level, category);
  const count = puzzles.filter(entry => bestHearts(progress, entry.id) > 0).length;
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
  const measured = Object.entries(practice.measuredRatings ?? {}).filter(([type]) => !category || type === category);
  if (measured.length) return String(Math.round(measured.reduce((sum, [, rating]) => sum + rating, 0) / measured.length));
  const highest = entries.reduce((level, entry) => !entry.challenge && (!category || entry.category === category) &&
    bestHearts(practice.libraryProgress, entry.id) > 0 ? Math.max(level, levelOf(entry.difficulty)) : level, -1);
  return highest < 0 ? "Unrated" : levelLabel(levels[highest]);
}

export function practiceQueue(entries, practice, category, level, afterId) {
  const puzzles = levelEntries(entries, level, category);
  const current = puzzles.findIndex(entry => entry.id === afterId);
  const ordered = [...puzzles.slice(current + 1), ...puzzles.slice(0, current + 1)];
  const hearts = entry => bestHearts(practice.libraryProgress, entry.id) ?? 0;
  const unsolved = ordered.filter(entry => hearts(entry) === 0);
  return unsolved.length ? unsolved : ordered.filter(entry => hearts(entry) < 3);
}

export async function openLibraryPuzzle(entry) {
  const puzzle = await loadPublishedPuzzle(entry.category, entry);
  if (puzzle?.id === entry.id && puzzle.category === entry.category && puzzle.difficulty === entry.difficulty && puzzle.revision === entry.revision &&
      (!entry.challenge || puzzle.challenge === true && puzzle.verification?.status === "passes" &&
        puzzle.steps?.length >= minimumChallengeMoves &&
        (entry.category !== "checkmate" || puzzle.objective?.type !== "mate" || puzzle.objective.moves >= minimumChallengeMoves))) return puzzle;
}

const samePuzzleMove = (answer, move) => answer.from === move.from && answer.to === move.to &&
  (answer.promotion ?? null) === (move.promotion ?? null);

export function isLegalPuzzleMove(step, move) {
  return Object.values(step?.legal ?? {}).some(legal => samePuzzleMove(legal, move));
}

export function puzzleChoice(step, move) {
  if (samePuzzleMove(step.move, move)) return step;
  return Object.values(step.alternatives ?? {}).find(branch => samePuzzleMove(branch.steps[0].move, move));
}

export function isRejectedPuzzleMove(step, move) {
  return Object.values(step.rejected ?? {}).some(answer => samePuzzleMove(answer, move));
}

const materialValues = { P: 100, N: 310, B: 330, R: 500, Q: 900, K: 0 };
const materialBalance = (position, side) => Object.values(position.board)
  .reduce((total, piece) => total + materialValues[piece[1]] * (piece[0] === side ? 1 : -1), 0);

export function puzzleMaterialTargetGain(puzzle) {
  if (puzzle.category !== "material") return;
  return puzzle.materialTargetGain ?? Math.max(puzzle.gain,
    materialBalance(puzzle.steps.at(-1).position, puzzle.side) - materialBalance(puzzle.origin, puzzle.side));
}

export function puzzleAlternativeRequest(puzzle, stepIndex, move) {
  return {
    category: puzzle.category,
    gain: puzzleMaterialTargetGain(puzzle),
    history: puzzle.origin.history ?? [],
    origin: puzzle.exactSolutions || !puzzle.origin.history?.length ? puzzle.origin : undefined,
    prefix: puzzle.line.slice(0, stepIndex * 2),
    remaining: Math.min(puzzle.objective?.moves ?? Infinity, puzzle.steps.length) - stepIndex,
    exactMate: puzzle.category === "checkmate" && puzzle.exactSolutions === true,
    move
  };
}

export function puzzleTechnique(puzzle) {
  const balance = position => materialBalance(position, puzzle.side);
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
