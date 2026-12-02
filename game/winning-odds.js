export function winningOdds(score, { side = "w", rating = 1500, opponent = 1500, pace = "classical" } = {}) {
  const odds = (win, draw) => ({ win, draw, loss: 1 - win - draw, expected: win + draw / 2 });
  if (score?.kind === "mate") return odds(score.side === side ? 1 : 0, 0);
  if (score?.kind === "draw") return odds(0, 1);
  if (score?.kind !== "cp" || !Number.isFinite(score.value)) return null;
  const advantage = score.value * (side === "w" ? 1 : -1);
  const gap = rating - opponent;
  const clockFactor = { bullet: .8, blitz: .9, rapid: .97 }[pace] ?? 1;
  const adjusted = gap + (side === "w" ? 12 : -12) + advantage * 1.65 * clockFactor;
  const expected = 1 / (1 + 10 ** (-adjusted / 400));
  const modeledDraw = .5 * Math.exp(-Math.abs(gap) / 200 - Math.abs(advantage) / 210) * clockFactor;
  const draw = Math.min(modeledDraw, 2 * expected, 2 * (1 - expected));
  return odds(Math.max(0, expected - draw / 2), draw);
}

export const hasLiveCoaching = match => match?.variant === "chess" && match.mode === "bot" && match.botMode === "guided";

export const moveBadges = {
  "Book Move": ["", "tan"], Blunder: ["??", "red"], Bad: ["?", "red"], Inaccuracy: ["?!", "yellow"], Good: ["✓", "green"],
  Excellent: ["👍︎", "green"], "Best Move": ["🏆︎₁", "green"], Brilliant: ["!!", "blue"],
  Great: ["!", "blue"], Miss: ["✕", "red"]
};

export function classifyMove(best, played, context, flags = {}) {
  const ideal = winningOdds(best, context);
  const actual = winningOdds(played, context);
  if (!ideal || !actual) return null;
  const loss = Math.max(0, ideal.win - actual.win);
  if (flags.miss && loss >= .05) return "Miss";
  if (loss >= .2) return "Blunder";
  if (loss >= .1) return "Bad";
  if (loss >= .05) return "Inaccuracy";
  if (loss <= .02 && flags.brilliant) return "Brilliant";
  if (loss <= .02 && flags.great) return "Great";
  if (flags.best) return "Best Move";
  return loss <= .02 ? "Excellent" : "Good";
}
