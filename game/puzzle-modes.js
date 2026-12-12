import { bestStars } from "./puzzle-library.js";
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

export const adaptiveBands = [
  [100, 400], [400, 600], [600, 800], [800, 1000], [1000, 1250], [1250, 1500],
  [1500, 1750], [1750, 2000], [2000, 2200], [2200, 2400], [2400, 2500]
];

export function adaptiveProgress(practice) {
  return practice.adaptive ?? { band: 0, streak: 0 };
}

export function countAdaptiveResult(practice, stars) {
  const previous = adaptiveProgress(practice);
  const streak = stars >= 2 ? previous.streak + stars - 1 : 0;
  const up = streak >= 6 && previous.band < adaptiveBands.length - 1;
  practice.adaptive = { band: previous.band + Number(up), streak: up ? 0 : Math.min(6, streak) };
  return up;
}

export function pickModeEntries(entries, practice, mode, afterId, random = Math.random) {
  const filters = practice.custom ?? { min: 100, max: 3000, topics: [], category: "" };
  const progress = adaptiveProgress(practice);
  const [low, high] = adaptiveBands[progress.band];
  const eligible = entries.filter(entry => {
    if (entry.challenge) return false;
    if (mode === "adaptive") return entry.difficulty >= low &&
      (entry.difficulty < high || high === 2500 && entry.difficulty === high);
    return entry.difficulty >= filters.min && entry.difficulty <= filters.max &&
      (!filters.category || filters.category === entry.category) &&
      (!filters.topics.length || filters.topics.some(topic => puzzleTags[entry.id]?.includes(topic)));
  }).map(entry => ({
    entry, tie: random(),
    familiar: Number(Boolean(practice.seen?.[entry.id] || bestStars(practice.libraryProgress, entry.id) !== undefined))
  }));
  return eligible.sort((a, b) =>
    Number(a.entry.id === afterId) - Number(b.entry.id === afterId) ||
    a.familiar - b.familiar || a.tie - b.tie).map(item => item.entry);
}
