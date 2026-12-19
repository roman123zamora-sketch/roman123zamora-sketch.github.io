import { bestHearts } from "./puzzle-library.js";
import { puzzleTags } from "./puzzle-tags.js";

export const topicGroups = {
  Checkmate: {
    "mate-1": "Mate in 1", "mate-2": "Mate in 2", "mate-3": "Mate in 3+"
  },
  "Checkmate Patterns": {
    scholars: "Scholar’s Mate", "back-rank": "Back Rank Mate", smothered: "Smothered Mate", arabian: "Arabian Mate"
  },
  Tactics: {
    mixed: "Mixed", fork: "Fork", pin: "Pin", skewer: "Skewer", discovered: "Discovered Attack / Check",
    "double-check": "Double Check", sacrifice: "Sacrifice", desperado: "Desperado", "pawn-break": "Pawn Break",
    zwischenzug: "Zwischenzug", deflection: "Deflection", attraction: "Attraction", "remove-defender": "Removing the Defender",
    overload: "Overloaded Defender", undermining: "Undermining", interference: "Interference", clearance: "Clearance",
    "x-ray": "X-Ray", trap: "Trapped Piece", countercheck: "Countercheck", defense: "Defensive Tactic",
    counterattack: "Counterattack", promotion: "Promotion Tactic", underpromotion: "Underpromotion",
    zugzwang: "Zugzwang", perpetual: "Perpetual Check", stalemate: "Stalemate Resource"
  },
  Endgames: {
    "pawn-endgame": "Pawn Endgames", "knight-endgame": "Knight Endgames", "bishop-endgame": "Bishop Endgames",
    "bishop-knight": "Bishop vs. Knight", "rook-endgame": "Rook Endgames", "queen-endgame": "Queen Endgames",
    "mixed-endgame": "Mixed-Piece Endgames", "basic-mate": "Basic Mating Endgames", opposition: "Opposition & Key Squares",
    passer: "Passed Pawns", race: "Promotion Races", transition: "Endgame Transitions", "endgame-defense": "Endgame Defense"
  }
};

export const adaptiveBands = Array.from({ length: 25 }, (_, index) =>
  [100 + 100 * index, index === 24 ? 3001 : 200 + 100 * index]);
const previousStarts = [100, 400, 600, 800, 1000, 1250, 1500, 1750, 2000, 2200, 2400];

export const adaptiveTarget = 6;

export function adaptiveProgress(practice) {
  const previous = practice.adaptive;
  const oldStart = previousStarts[previous?.band] ?? 100;
  const savedBand = previous?.version === 2 ? previous.band : Math.floor((oldStart - 100) / 100);
  const band = Number.isInteger(savedBand) ? Math.max(0, Math.min(adaptiveBands.length - 1, savedBand)) : 0;
  const savedStreak = previous?.streak;
  const streak = Number.isInteger(savedStreak) ? Math.max(0, Math.min(adaptiveTarget, savedStreak)) : 0;
  return { band, streak };
}

export function adaptiveLabel([low, high]) {
  return low === 2500 ? "2500+" : `${low}–${high - 1}`;
}

export function advancePastEmptyBands(entries, practice) {
  const { band, streak } = adaptiveProgress(practice);
  const available = new Set(entries.filter(entry => !entry.challenge)
    .map(entry => Math.min(24, Math.max(0, Math.floor((entry.difficulty - 100) / 100)))));
  const closest = adaptiveBands.findIndex((_, index) => index >= band && available.has(index));
  const next = closest < 0 ? band : closest;
  const nextStreak = next === band ? streak : 0;
  const saved = practice.adaptive;
  if (saved?.version === 2 && saved.band === next && saved.streak === nextStreak) return false;
  practice.adaptive = { version: 2, band: next, streak: nextStreak };
  return true;
}

export function countAdaptiveResult(practice, hearts) {
  const previous = adaptiveProgress(practice);
  const streak = hearts >= 2 ? previous.streak + hearts - 1 : 0;
  const up = streak >= adaptiveTarget && previous.band < adaptiveBands.length - 1;
  practice.adaptive = { version: 2, band: previous.band + Number(up), streak: up ? 0 : Math.min(adaptiveTarget, streak) };
  return up;
}

export function normalizeCustomFilters({ min, max, topics } = {}) {
  return {
    min: Number.isFinite(min) ? min : 100,
    max: Number.isFinite(max) ? max : 3000,
    topics: [...new Set(Array.isArray(topics) ? topics : [])].sort()
  };
}

export function sameCustomFilters(first, second) {
  const a = normalizeCustomFilters(first);
  const b = normalizeCustomFilters(second);
  return a.min === b.min && a.max === b.max && a.topics.length === b.topics.length &&
    a.topics.every((topic, index) => topic === b.topics[index]);
}

function inCustomRange(entry, { min, max }) {
  return !entry.challenge && entry.difficulty >= min && entry.difficulty <= max;
}

function matchesCustomTopics(tags, topics) {
  return !topics.size || tags.some(tag => topics.has(tag));
}

export function customPuzzleAvailability(entries, filters, seen) {
  const selection = normalizeCustomFilters(filters);
  const selected = new Set(selection.topics);
  const byTopic = new Map();
  let matching = 0, fresh = 0;
  for (const entry of entries) {
    if (!inCustomRange(entry, selection)) continue;
    const tags = puzzleTags[entry.id] ?? [];
    for (const tag of tags) byTopic.set(tag, (byTopic.get(tag) ?? 0) + 1);
    if (!matchesCustomTopics(tags, selected)) continue;
    matching++;
    if (!seen?.[entry.id]) fresh++;
  }
  return { byTopic, matching, fresh };
}

export function pickModeEntries(entries, practice, mode, afterId, random = Math.random) {
  const filters = normalizeCustomFilters(practice.custom);
  const selected = new Set(filters.topics);
  const progress = adaptiveProgress(practice);
  const [low, high] = adaptiveBands[progress.band];
  const previous = mode === "adaptive" && entries.find(entry => entry.id === afterId);
  const eligible = entries.filter(entry => {
    if (entry.challenge) return false;
    if (mode === "adaptive") return entry.difficulty >= low && entry.difficulty < high;
    return !practice.customSeen?.[entry.id] && inCustomRange(entry, filters) &&
      matchesCustomTopics(puzzleTags[entry.id] ?? [], selected);
  }).map(entry => ({
    entry, tie: random(), lastSeen: practice.seen?.[entry.id] ?? 0,
    familiar: Number(Boolean(practice.seen?.[entry.id] || bestHearts(practice.libraryProgress, entry.id) !== undefined)),
    sameCategory: Number(Boolean(previous && entry.category === previous.category)),
    sameTheme: Number(Boolean(previous?.primaryTheme && entry.primaryTheme === previous.primaryTheme)),
    // Raise the challenge within the current band as the streak builds.
    distance: mode === "adaptive"
      ? Math.abs(entry.difficulty - (low + (high - low - 1) * (.55 + .4 * progress.streak / adaptiveTarget)))
      : 0
  }));
  return eligible.sort((a, b) =>
    Number(a.entry.id === afterId) - Number(b.entry.id === afterId) ||
    a.familiar - b.familiar || a.lastSeen - b.lastSeen ||
    a.sameCategory - b.sameCategory || a.sameTheme - b.sameTheme || a.distance - b.distance || a.tie - b.tie).map(item => item.entry);
}
