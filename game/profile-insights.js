import { practiceCategories, practiceCategory } from "./practice-categories.js";
import { reviewOdds, sameMove } from "./move-review.js";

export const insightsVersion = 2;
const categories = Object.keys(practiceCategories);
const identity = (id, game) => game?.startedAt != null ? `${game.side}:${game.startedAt}` : game?.matchRef ?? id;

export function completedReviews(reviews = {}) {
  const games = new Map();
  for (const [id, entry] of Object.entries(reviews)) {
    if (!["ready", "empty"].includes(entry.status)) continue;
    const game = identity(id, entry.game);
    if (!games.has(game) || (entry.date ?? 0) >= (games.get(game).date ?? 0)) games.set(game, entry);
  }
  return [...games.entries()];
}

export function mistakeRecords(reviews, dismissed = {}) {
  return completedReviews(reviews).flatMap(([game, entry]) => {
    const plies = new Set();
    return (entry.exercises ?? []).filter(item => item.verified && !dismissed[item.id] &&
      Object.hasOwn(practiceCategories, practiceCategory(item.skill)) &&
      !plies.has(item.ply) && plies.add(item.ply)).map(item => ({ ...item, game }));
  });
}

export function categoryShares(findings) {
  const counts = Object.fromEntries(categories.map(key => [key, 0]));
  for (const { skill } of findings) {
    const key = practiceCategory(skill);
    if (Object.hasOwn(counts, key)) counts[key]++;
  }
  const total = Object.values(counts).reduce((sum, count) => sum + count, 0);
  if (!total) return [];
  const rows = categories.map((key, index) => ({
    key, index, name: practiceCategories[key][0], count: counts[key],
    percent: Math.floor(100 * counts[key] / total), remainder: 100 * counts[key] % total
  }));
  const missing = 100 - rows.reduce((sum, row) => sum + row.percent, 0);
  rows.sort((a, b) => b.remainder - a.remainder || a.index - b.index);
  for (const row of rows.slice(0, missing)) row.percent++;
  return rows.sort((a, b) => b.percent - a.percent || a.index - b.index);
}

export function strongDecision(report, state, move, book) {
  if (!report?.best || book || report.onlyLegal || report.forced || report.provisional || report.materialError ||
      report.avoidableMate || report.missedMate || report.unavoidableMate) return;
  const side = state.turn;
  const { best, played, loss } = reviewOdds(report, { side });
  if (!best || !played || loss > .02 || report.scoreBound && report.scoreBound !== "exact") return;
  const actual = report.playedScore;
  const mate = actual.kind === "mate" && actual.side === side;
  // The rules engine explicitly checked every legal move before returning mate in one.
  if (mate && actual.moves === 1 && !report.depth) return { skill: "king", motif: "Mate in one", forcing: true };
  if (report.depth < 3) return;
  const alternatives = Object.values(report.ranked ?? {}).filter(line => line.bound === "exact" &&
    !sameMove(line.move, move) && line.score);
  const inferior = alternatives.some(line => {
    const { played: odds } = reviewOdds({ bestScore: actual, playedScore: line.score }, { side });
    return odds && played.expected - odds.expected >= (report.strongEvidence ? .06 : .10);
  });
  if (mate && inferior) return report.strongEvidence ?? { skill: "king", motif: "Forced mate", forcing: true };
  const opponent = side === "w" ? "b" : "w";
  const losesMate = alternatives.some(({ score }) => score.kind === "mate" && score.side === opponent);
  if (losesMate && played.expected >= .42) return { skill: "king", motif: "Stops forced mate" };
  const endgame = Object.values(state.board).length <= 12;
  if (actual.kind === "draw" && alternatives.some(({ score }) => {
    const { played: odds } = reviewOdds({ bestScore: actual, playedScore: score }, { side });
    return odds && odds.expected < .34;
  })) return { skill: endgame ? "endgames" : "practical", motif: "Secures a draw" };
  if (inferior && report.strongEvidence && played.expected >= .35) return report.strongEvidence;
  if (!endgame || !inferior) return;
  const yieldsWin = played.expected >= .80 && alternatives.every(({ score }) =>
    reviewOdds({ playedScore: score }, { side }).played.expected < .75);
  const holds = played.expected >= .45 && played.expected <= .58 && alternatives.every(({ score }) =>
    reviewOdds({ playedScore: score }, { side }).played.expected < .38);
  if (yieldsWin || holds) return { skill: "endgames", motif: yieldsWin ? "Keeps the winning ending" : "Holds a difficult ending" };
}

export function profileInsights(reviews) {
  const games = completedReviews(reviews);
  const strengths = games.flatMap(([game, entry]) => {
    const plies = new Set();
    return (entry.strengths ?? []).filter(item => !plies.has(item.ply) && plies.add(item.ply))
      .map(item => ({ ...item, game }));
  });
  const mistakes = mistakeRecords(reviews);
  return { games: games.length, mistakes, strengths, weaknesses: categoryShares(mistakes), strong: categoryShares(strengths) };
}
