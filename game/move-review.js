import { gradeLoss, winningOdds } from "./winning-odds.js";

export const reviewVersion = 7;
export const sameMove = (a, b) => Boolean(a && b && a.from === b.from && a.to === b.to &&
  (a.promotion || null) === (b.promotion || null));

// Chess grades use a position-only estimate. The WDL model below also
// tracks expected score for draw-saving decisions and Profile analysis.
export function estimatedWinChance(score, side) {
  if (score?.kind === "mate") return Number(score.side === side);
  if (score?.kind === "draw") return 0;
  if (score?.kind !== "cp" || !Number.isFinite(score.value)) return null;
  return 1 / (1 + Math.exp(-.0056 * score.value * (side === "b" ? -1 : 1)));
}

export function reviewOdds(report, context) {
  const best = winningOdds(report.bestScore, context);
  const played = winningOdds(report.playedScore, context);
  const second = winningOdds(report.secondScore, context);
  const exactDraw = report.bestScore?.kind === "draw" || report.playedScore?.kind === "draw";
  const bestWin = estimatedWinChance(report.bestScore, context.side);
  const playedWin = estimatedWinChance(report.playedScore, context.side);
  const winLoss = bestWin == null || playedWin == null ? 0 : Math.max(0, bestWin - playedWin);
  // Draw-sensitive grades should not change when ratings, time controls or
  // board color are changed in the UI. Use neutral expected points there.
  const neutral = { side: context.side, colorBonus: false };
  const bestPosition = exactDraw && winningOdds(report.bestScore, neutral);
  const playedPosition = exactDraw && winningOdds(report.playedScore, neutral);
  const expectedLoss = bestPosition && playedPosition ? gradeLoss(bestPosition, playedPosition) :
    best && played ? gradeLoss(best, played) : 0;
  return { best, played, second, bestWin, playedWin, winLoss, exactDraw, expectedLoss,
    loss: exactDraw ? expectedLoss : winLoss };
}

export function lossGrade(points) {
  if (points >= 20) return "Blunder";
  if (points >= 10) return "Bad";
  if (points >= 5) return "Inaccuracy";
  if (points >= 2) return "Good";
  return "Excellent";
}

function sameScore(a, b) {
  return a.kind === b.kind && (a.kind === "cp" ? a.value === b.value :
    a.kind === "mate" ? a.side === b.side && a.moves === b.moves : a.kind === "draw");
}

export async function analyzeReviewMove(tools, payload, cached) {
  const report = cached ?? await tools.run("reviewMove", { ...payload, classification: true, deep: true });
  if (!report || report.avoidableMate || report.unavoidableMate ||
      report.forced || report.depth == null) return report;
  const { loss } = reviewOdds(report, { side: payload.state.turn });
  const nearCutoff = [2, 5, 10, 20].some(points => Math.abs(loss * 100 - points) < .75);
  const stable = report.depth >= 3 && !nearCutoff && !report.brilliant && !report.materialError && !report.castled && loss < .10;
  if (report.depth >= 5 || stable ||
      (report.depth >= 4 && !nearCutoff && loss < .10 && !report.materialError && !report.castled)) return report;
  // Live play should not delay the next turn for an uncertain grade; full
  // review can retry with a larger budget. Exact tactical proofs are above.
  if (payload.live) return report.depth < 2 || nearCutoff || (report.depth < 3 && loss >= .10)
    ? { ...report, provisional: true } : report;
  const refined = await tools.run("reviewMove", { ...payload, classification: true, deep: true, refine: true });
  const strongest = refined && (refined.depth ?? 0) >= report.depth ? refined : report;
  const strongestLoss = reviewOdds(strongest, { side: payload.state.turn }).loss;
  // Never publish a severe label based on an unfinished tactical horizon.
  const shallowTactical = strongest.depth < 3 &&
    (strongestLoss >= .10 || strongest.materialError || strongest.brilliant ||
      [2, 5, 10, 20].some(points => Math.abs(strongestLoss * 100 - points) < .75));
  return strongest.depth < 2 || shallowTactical ? { ...strongest, provisional: true } : strongest;
}

// A practical label must never change the underlying objective grade.
export function eligibleForTricky(report, move, context, book = false) {
  if (!report || book || report.provisional || report.depth < 3 || !Number.isFinite(report.depth) ||
      report.bestScore?.kind !== "cp" || report.playedScore?.kind !== "cp" ||
      report.bestScore.depth === 0 || report.playedScore.depth === 0 || !report.best ||
      sameMove(report.best, move) || report.forced || report.unavoidableMate ||
      report.avoidableMate || report.missedMate || report.materialError) return false;
  const side = context.side === "b" ? -1 : 1;
  // Exclude already-decided positions and shallow grades near an eligibility cutoff.
  const value = report.playedScore.value * side;
  if (!Number.isFinite(value) || value < -230 || value > 330) return false;
  const { loss } = reviewOdds(report, context);
  return loss >= .023 && loss < .095;
}

export function assessMove(report, context, { book = false, prior } = {}) {
  const odds = reviewOdds(report, context);
  const { best, played, second, loss } = odds;
  const ideal = report.bestScore;
  const actual = report.playedScore;
  const immediate = actual?.kind === "mate" && actual.side === context.side && actual.moves === 1;
  const verified = !report.provisional && ideal?.depth !== 0 && actual?.depth !== 0 &&
    (report.depth == null || report.depth >= 2);
  const isBest = Boolean(verified && best && played && !report.unavoidableMate &&
    (sameMove(report.best, report.move) || sameScore(ideal, actual)));
  const materialError = verified && report.materialError;
  const ordinaryGrade = lossGrade(loss * 100);
  const quality = report.avoidableMate ? "Blunder" : report.unavoidableMate ? null :
    immediate || isBest ? "Best Move" : best && played && verified ? ordinaryGrade : null;
  const tags = [
    report.unavoidableMate && "Unavoidable Mate",
    report.missedMate && "Missed Mate in One",
    report.avoidableMate && "Avoidable Mate in One",
    materialError && "Material loss",
    report.motif
  ].filter(Boolean);
  const before = prior?.best && 1 - prior.best.expected;
  const miss = verified && before != null && prior.played && best && played &&
    best.expected >= .65 && best.expected - before >= .10 &&
    1 - prior.played.expected - before >= .10 && loss >= .10 &&
    played.expected <= before + .05;
  const outcome = score => score >= .80 ? 2 : score >= .46 ? 1 : 0;
  const important = (report.depth == null || report.depth >= 3) && best && second && outcome(best.expected) > outcome(second.expected) &&
    (gradeLoss(best, second) >= .12 || ideal.kind === "mate" || ideal.kind === "draw" ||
      best.expected >= .48 && second.expected < .40);
  const brilliant = verified && (report.depth == null || report.depth >= 3) && !materialError && played && loss <= .02 && report.brilliant &&
    played.expected >= .46 && !report.simpleWin;
  const tricky = ["Good", "Inaccuracy"].includes(quality) &&
    eligibleForTricky(report, report.move, context, book) &&
    ["mate", "fork", "sacrifice"].includes(report.tricky?.kind);
  const badge = immediate ? "Best Move" : report.avoidableMate ? "Blunder" :
    report.forced || report.unavoidableMate ? "Forced Move" : quality === "Blunder" ? "Blunder" : miss ? "Miss" :
      book && verified && !materialError && loss < .05 && !report.missedMate ? "Book Move" :
        brilliant ? "Brilliant" : isBest && important && !report.missedMate ? "Great" : tricky ? "Tricky" : quality;
  return { badge, baseGrade: quality === "Bad" ? "Mistake" : quality, tags, odds, verified, tricky: tricky ? report.tricky : undefined };
}

export function reviewClassification(report, context, previous) {
  return assessMove(report, context, { prior: previous }).badge;
}
