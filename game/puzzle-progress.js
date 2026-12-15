import { previousLevels, previousMixedLevels } from "./puzzle-legacy-levels.js";
import { bestHearts, levelOf, levelProgress, levels, puzzleCategories, solvesToUnlock } from "./puzzle-library.js";
import { countAdaptiveResult } from "./puzzle-modes.js";
import { accountStorageKey, readSetting, writeSetting } from "./session.js";

// This key is also the reset marker. Never replace an existing season record
// with legacy ratings or completion data.
export const puzzleProgressKey = "exalted-chess-puzzle-progression-v2";
export const startingPuzzleRating = 400;

function validActive(active) {
  return active && typeof active.id === "string" && active.puzzle?.steps?.[active.step]?.legal &&
    Number.isInteger(active.hearts) && active.hearts >= 0 && active.hearts <= 3;
}

export const puzzleAttemptMode = active => active?.puzzle?.challenge ? "challenge" : active?.mode ?? "adaptive";

export function loadPractice() {
  try {
    const saved = JSON.parse(readSetting(accountStorageKey(puzzleProgressKey)));
    const hasSplitRatings = Number.isFinite(saved?.ratings?.checkmate) && Number.isFinite(saved?.ratings?.material);
    if ((hasSplitRatings || Number.isFinite(saved?.rating)) && Array.isArray(saved.rated) && saved.libraryProgress) {
      if (!validActive(saved.active)) saved.active = null;
      if (saved.active && !saved.active.mode) saved.active.mode = puzzleAttemptMode(saved.active);
      if (saved.active && !saved.active.heartHints) {
        const active = saved.active;
        const hints = active.hintsUsed ?? 0;
        active.hintsUsed = 0;
        spendPuzzleHints(active, hints);
        if (active.mode === "custom") (saved.customSeen ??= {})[active.puzzle.id] = true;
        savePractice(saved);
      }
      if (!Number.isInteger(saved.earnedLevel)) {
        let earned = 0;
        while (previousLevels[earned]?.every(id => saved.libraryProgress[id] === "solved")) earned++;
        saved.earnedLevel = earned;
        savePractice(saved);
      }
      if (!saved.tacticalLibraryMigrated) {
        let earned = 0;
        while (previousMixedLevels[earned]?.every(id => saved.libraryProgress[id] === "solved")) earned++;
        saved.earnedLevel = Math.max(earned, saved.earnedLevel);
        if (saved.active?.puzzle.category === "positional") saved.active = null;
        saved.tacticalLibraryMigrated = true;
        savePractice(saved);
      }
      if (!hasSplitRatings) {
        saved.ratings = { checkmate: saved.rating, material: saved.rating };
        delete saved.rating;
        savePractice(saved);
      }
      return saved;
    }
  } catch {
    // Begin with a fresh record if the saved record cannot be read.
  }
  const practice = { ratings: { checkmate: startingPuzzleRating, material: startingPuzzleRating }, rated: [], libraryProgress: {}, active: null, earnedLevel: 0, tacticalLibraryMigrated: true };
  savePractice(practice);
  return practice;
}

export function savePractice(practice) {
  writeSetting(accountStorageKey(puzzleProgressKey), JSON.stringify(practice));
}

export function migrateLibraryProgress(entries, practice) {
  if (practice.starProgressMigrated) return;
  const progress = practice.libraryProgress;
  const counts = (level, category) => levelProgress(entries, progress, level, category).count;
  let shared = Math.min(levels.length - 1, Math.max(0, practice.earnedLevel ?? 0));
  while (shared < levels.length - 1 && puzzleCategories.every(category => counts(shared, category) >= solvesToUnlock)) shared++;
  const legacyUnlocks = practice.previouslyUnlocked;
  practice.previouslyUnlocked = {};
  for (const category of puzzleCategories) {
    let legacy = legacyUnlocks?.[category] ?? 0;
    if (!legacyUnlocks) {
      while (legacy < levelOf(practice.ratings[category]) &&
        (legacy < (practice.earnedLevel ?? 0) || counts(legacy, category) >= 15)) legacy++;
    }
    const played = entries.reduce((highest, entry) => !entry.challenge && entry.category === category &&
      (bestHearts(progress, entry.id) !== undefined || practice.seen?.[entry.id])
      ? Math.max(highest, levelOf(entry.difficulty)) : highest, 0);
    const last = practice.lastCategory === category && practice.lastLevel < levels.length ? practice.lastLevel : 0;
    practice.previouslyUnlocked[category] = Math.max(shared, legacy, played, last);
  }
  for (const id of Object.keys(progress)) {
    const best = bestHearts(progress, id);
    if (best !== undefined) progress[id] = best;
  }
  // The old flow could continue in practice after the attempt had already failed.
  if (practice.active?.finishing || practice.active?.hearts === 0) {
    const id = practice.active.puzzle.id;
    progress[id] = bestHearts(progress, id) ?? 0;
    practice.active = null;
  }
  practice.starProgressMigrated = true;
  savePractice(practice);
}

export function preserveLadderUnlocks(legacy, practice) {
  if (practice.ladder13Migrated) return;
  practice.previouslyUnlocked ??= {};
  for (const category of puzzleCategories) {
    const tiers = legacy?.[category];
    if (!tiers?.length) return;
    let unlocked = 0;
    while (unlocked < tiers.length - 1 &&
      tiers[unlocked].filter(id => bestHearts(practice.libraryProgress, id) > 0).length >= solvesToUnlock) unlocked++;
    practice.previouslyUnlocked[category] = Math.max(practice.previouslyUnlocked[category] ?? 0, unlocked);
  }
  practice.ladder13Migrated = true;
  savePractice(practice);
}

export function spendPuzzleHints(active, count = 1) {
  const cost = hints => Math.min(2, Math.max(0, hints - 1));
  const previous = active.hintsUsed ?? 0;
  active.hintsUsed = previous + count;
  active.heartHints = true;
  const charge = Math.min(Math.max(0, active.hearts - 1), cost(active.hintsUsed) - cost(previous));
  active.hearts -= charge;
  return charge;
}

export function attemptHearts({ hearts }, outcome) {
  return outcome === "solved" ? hearts : 0;
}

function rateFirstResult(practice, active, outcome) {
  const { category, id, difficulty, challenge } = active.puzzle;
  if (challenge || !active.unfamiliar || active.hintsUsed || !["solved", "failed"].includes(outcome)) return;
  practice.ratingResults ??= {};
  if (practice.ratingResults[id]) return;
  practice.measuredRatings ??= {};
  const current = practice.measuredRatings[category] ?? startingPuzzleRating;
  const expected = 1 / (1 + 10 ** ((difficulty - current) / 400));
  const solved = outcome === "solved";
  const delta = Math.round(28 * (Number(solved) - expected));
  practice.measuredRatings[category] = Math.max(100, Math.min(3000, current + delta));
  practice.ratingResults[id] = { category, difficulty, before: current, solved, elapsedMs: active.elapsedMs ?? 0 };
}

export function resolvePuzzle(practice, active, outcome) {
  if (!active || active !== practice.active) return;
  const { id } = active.puzzle;
  const hearts = attemptHearts(active, outcome);
  rateFirstResult(practice, active, outcome);
  if (outcome === "solved" || outcome === "failed") {
    practice.attemptMetrics ??= {};
    const counters = practice.attemptMetrics[active.puzzle.category] ??= { total: 0, assisted: 0, repeats: 0 };
    counters.total++;
    counters.assisted += Number(Boolean(active.hintsUsed));
    counters.repeats += Number(active.unfamiliar === false);
  }
  if (puzzleAttemptMode(active) === "adaptive" && outcome !== "abandoned") countAdaptiveResult(practice, hearts);
  practice.libraryProgress[id] = Math.max(bestHearts(practice.libraryProgress, id) ?? 0, hearts);
  practice.active = null;
  savePractice(practice);
  return hearts;
}
