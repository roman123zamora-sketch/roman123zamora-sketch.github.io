import { openingBook } from "../game/opening-book.js";
import { playSound } from "../game/session.js";
import { createPositionTools } from "../game/position-tools.js";
import { reviewClassification, reviewOdds } from "../game/practice.js";

function orderedKeys(_key, value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return value;
  return Object.fromEntries(Object.keys(value).sort().map(key => [key, value[key]]));
}

export function createMoveClassification(onGrade, onUnavailable = () => {}) {
  const cache = new Map();
  let worker;
  let request = 0;

  function close() {
    request++;
    worker?.close();
    worker = undefined;
  }

  function update(positions, moves, ply, match, { sound = false, onPending = () => {} } = {}) {
    close();
    if (match?.variant !== "chess" || !ply) return;
    const move = moves[ply - 1];
    if (!move) return;
    const position = positions[ply - 1];
    const opponentMove = moves[ply - 2];
    const priorPosition = positions[ply - 2];
    const context = side => {
      const other = side === "w" ? "b" : "w";
      return { side, rating: Number(match.ratings?.[side]) || 1500, opponent: Number(match.ratings?.[other]) || 1500,
        pace: match.baseSeconds < 180 ? "bullet" : match.baseSeconds < 600 ? "blitz" : match.baseSeconds ? "rapid" : "classical" };
    };
    function resultFor(report, prior) {
      if (!report) return;
      const odds = reviewOdds(report, context(move.color));
      const priorOdds = prior && reviewOdds(prior, context(opponentMove.color));
      const missed = priorOdds?.loss >= .05 && odds.played?.expected <= 1 - priorOdds.best.expected + .035;
      const name = reviewClassification({ ...report, move }, context(move.color), missed);
      if (name) return { grade: { name, square: move.to, color: move.color }, odds };
    }
    function present({ grade, odds }) {
      onGrade(grade, odds);
      if (sound) playSound("grade-" + grade.name.toLowerCase().replaceAll(" ", "-"));
    }
    if (openingBook.get(position?.openingKey)?.includes(move.from + move.to + (move.promotion ?? ""))) {
      present({ grade: { name: "Book Move", square: move.to, color: move.color } });
      return;
    }
    const recorded = resultFor(move.gradeAnalysis, opponentMove?.gradeAnalysis);
    if (recorded) { present(recorded); return; }
    if (!position?.analysis) return;
    const key = JSON.stringify([position.board, position.turn, position.halfmove, position.analysis, move.from, move.to, move.promotion, move.color,
      priorPosition?.board, priorPosition?.halfmove, priorPosition?.analysis, opponentMove?.from, opponentMove?.to, opponentMove?.promotion,
      match.ratings?.w, match.ratings?.b, match.baseSeconds], orderedKeys);
    const cached = cache.get(key);
    if (cached) { present(cached); return; }
    onPending();
    const current = request;
    let tools;
    try { tools = worker = createPositionTools(); }
    catch { onUnavailable(); return; }
    (async () => {
      const report = await tools.run("reviewMove", { state: position, move, deep: true, classification: true });
      if (current !== request) return;
      if (!report) { onUnavailable(); return; }
      let prior = opponentMove?.gradeAnalysis;
      if (!prior && opponentMove && priorPosition?.analysis && reviewOdds(report, context(move.color)).loss >= .05) {
        prior = await tools.run("reviewMove", { state: priorPosition, move: opponentMove, deep: true, classification: true });
      }
      if (current !== request) return;
      const result = resultFor(report, prior);
      if (!result) { onUnavailable(); return; }
      if (cache.size >= 256) cache.delete(cache.keys().next().value);
      cache.set(key, result);
      present(result);
    })().catch(() => {
      if (current === request) onUnavailable();
    }).finally(() => {
      tools.close();
      if (worker === tools) worker = undefined;
    });
  }

  return { update, close };
}

export function describeGrade(name, odds) {
  if (name === "Book Move") return "Book Move · This move follows an opening line in Learn.";
  const { best, played } = odds;
  return `${name} · ${Math.round(played.win * 100)}% estimated win chance (${Math.round(best.win * 100)}% with the best move).`;
}
