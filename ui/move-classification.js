import { createPositionTools } from "../game/position-tools.js";
import { reviewClassification, reviewOdds } from "../game/practice.js";

export function createMoveClassification(onGrade) {
  let worker;
  let request = 0;

  function close() {
    request++;
    worker?.close();
    worker = undefined;
  }

  function update(positions, moves, ply, match) {
    close();
    if (match?.variant !== "chess" || !ply || !positions[ply - 1]?.analysis) return;
    const move = moves[ply - 1];
    if (!move) return;
    const current = request;
    const tools = worker = createPositionTools();
    const context = side => {
      const other = side === "w" ? "b" : "w";
      return { side, rating: Number(match.ratings?.[side]) || 1500, opponent: Number(match.ratings?.[other]) || 1500,
        pace: match.baseSeconds < 180 ? "bullet" : match.baseSeconds < 600 ? "blitz" : match.baseSeconds ? "rapid" : "classical" };
    };
    (async () => {
      const report = await tools.run("reviewMove", { state: positions[ply - 1], move, deep: true });
      if (current !== request || !report) return;
      const odds = reviewOdds(report, context(move.color));
      let missed = false;
      if (ply > 1 && odds.loss >= .05) {
        const opponentMove = moves[ply - 2];
        if (opponentMove && positions[ply - 2]?.analysis) {
          const prior = await tools.run("reviewMove", { state: positions[ply - 2], move: opponentMove, deep: true });
          if (prior) {
            const priorOdds = reviewOdds(prior, context(opponentMove.color));
            missed = priorOdds.loss >= .05 && odds.played.expected <= 1 - priorOdds.best.expected + .035;
          }
        }
      }
      if (current !== request) return;
      const name = reviewClassification({ ...report, move }, context(move.color), missed);
      if (name) onGrade({ name, square: move.to }, odds);
    })().catch(() => {
      // Game review remains usable when a search cannot finish.
    }).finally(() => {
      tools.close();
      if (worker === tools) worker = undefined;
    });
  }

  return { update, close };
}

export function describeGrade(name, { best, played }) {
  return `${name} · estimated win chance ${Math.round(best.win * 100)}% with best play, ${Math.round(played.win * 100)}% after this move.`;
}
