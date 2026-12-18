export function winningOdds(score, { side = "w", rating = 1500, opponent = 1500, pace = "classical", colorBonus = true } = {}) {
  const odds = (win, draw) => ({ win, draw, loss: Math.max(0, 1 - win - draw), expected: win + draw / 2 });
  if (score?.kind === "mate") return odds(score.side === side ? 1 : 0, 0);
  if (score?.kind === "draw") return odds(0, 1);
  if (score?.kind !== "cp" || !Number.isFinite(score.value)) return null;
  const clamp = value => Math.max(-1e6, Math.min(1e6, value));
  const numericRating = value => typeof value === "string" && value.trim() ? Number(value) : value;
  const safeRating = value => Number.isFinite(numericRating(value)) ? clamp(numericRating(value)) : 1500;
  const advantage = clamp(score.value) * (side === "w" ? 1 : -1);
  const gap = safeRating(rating) - safeRating(opponent);
  const clockFactor = pace === "bullet" ? .8 : pace === "blitz" ? .9 : pace === "rapid" ? .97 : 1;
  const adjusted = gap + (colorBonus ? side === "w" ? 12 : -12 : 0) + advantage * 1.65 * clockFactor;
  const expected = 1 / (1 + 10 ** (-adjusted / 400));
  const modeledDraw = .5 * Math.exp(-Math.abs(gap) / 200 - Math.abs(advantage) / 210) * clockFactor;
  const draw = Math.min(modeledDraw, 2 * expected, 2 * (1 - expected));
  return odds(Math.max(0, expected - draw / 2), draw);
}

export const hasLiveCoaching = match => match?.variant === "chess" && match.mode === "bot" && match.botMode === "guided";

export const moveBadges = {
  "Book Move": ["", "tan"], "Forced Move": ["↦", "tan"], Blunder: ["??", "red"], Bad: ["?", "red"], Inaccuracy: ["?!", "yellow"], Good: ["✓", "green"],
  Excellent: ["👍︎", "green"], "Best Move": ["🏆︎₁", "green"], Brilliant: ["!!", "blue"],
  Great: ["!", "blue"], Tricky: ["⑂", "violet"], Miss: ["✕", "red"]
};

// A draw is worth half a point, so a saved draw and a lost draw are distinct.
export function gradeLoss(best, played) {
  return Math.max(0, best.expected - played.expected);
}
