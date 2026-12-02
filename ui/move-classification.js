import { gradeLoss } from "../game/winning-odds.js";
import { openingBook } from "../game/opening-book.js";
import { playSound } from "../game/session.js";
import { createPositionTools } from "../game/position-tools.js";
import { reviewClassification, reviewOdds } from "../game/practice.js";

function orderedKeys(_key, value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return value;
  return Object.fromEntries(Object.keys(value).sort().map(key => [key, value[key]]));
}

const moveKey = move => move.from + move.to + (move.promotion ?? "");
const isBook = (position, move) => move.bookMove || openingBook.get(position?.openingKey)?.includes(moveKey(move));

// Move quality is an assessment of the position, independent of player ratings and clocks.
const context = side => ({ side });

function gradeReport(move, report, previous, prior) {
  if (!report) return;
  const odds = reviewOdds(report, context(move.color));
  const priorOdds = prior && previous && reviewOdds(prior, context(previous.color));
  const missed = priorOdds?.best && priorOdds.played && odds.best && odds.played &&
    gradeLoss(priorOdds.best, priorOdds.played) >= .05 &&
    odds.best.expected >= 1 - priorOdds.played.expected - .05 &&
    odds.played.expected <= 1 - priorOdds.best.expected + .035;
  const name = reviewClassification({ ...report, move }, context(move.color), missed);
  if (name) return { grade: { name, square: move.to, color: move.color },
    odds: { ...odds, mateReply: report.mateReply, avoidableMate: report.avoidableMate, missedMate: report.missedMate } };
}

const verifiedReport = move => move?.gradeAnalysis?.version === 2 ? move.gradeAnalysis : undefined;
const bookGrade = move => ({ grade: { name: "Book Move", square: move.to, color: move.color } });

export async function prepareReviewGrades(tools, positions, moves, match, onProgress = () => {}) {
  const grades = [];
  if (match.variant !== "chess") return grades;
  let prior;
  for (const [index, move] of moves.entries()) {
    const frame = positions[index];
    const book = isBook(frame, move);
    const report = book ? undefined : verifiedReport(move) ??
      (frame?.analysis && await tools.run("reviewMove", { state: frame, move, deep: true, classification: true }));
    grades[index + 1] = book ? bookGrade(move) : gradeReport(move, report, moves[index - 1], prior);
    prior = report;
    onProgress(index + 1, moves.length);
  }
  return grades;
}

export function createReviewLoader(container) {
  const dialog = document.createElement("dialog");
  dialog.className = "panel review-loader";
  dialog.setAttribute("aria-label", "Preparing game review");
  dialog.innerHTML = '<h2>Preparing game review</h2><progress aria-label="Moves analyzed"></progress><p role="status">Loading positions…</p><button type="button">Cancel</button>';
  container.append(dialog);
  const progress = dialog.querySelector("progress");
  const status = dialog.querySelector("p");
  return {
    open(cancel) {
      dialog.querySelector("button").onclick = cancel;
      dialog.oncancel = cancel;
      dialog.showModal();
    },
    progress(done, total) {
      progress.max = total || 1;
      progress.value = done;
      status.textContent = `${done} of ${total} moves analyzed`;
    },
    close() { dialog.close(); dialog.remove(); }
  };
}

export function createMoveClassification(onGrade, onUnavailable = () => {}) {
  const reports = new Map();
  let worker;
  let inFlight;
  let request = 0;

  function warm() {
    try { worker ??= createPositionTools(); } catch { /* A later request can retry. */ }
  }

  function close() {
    request++;
    worker?.close();
    worker = undefined;
    inFlight = undefined;
    reports.clear();
  }

  const analysisKey = (position, move) => JSON.stringify([
    position.board, position.turn, position.halfmove, position.analysis, moveKey(move)
  ], orderedKeys);

  async function analyze(position, move, current) {
    const recorded = verifiedReport(move);
    if (recorded) return recorded;
    const key = analysisKey(position, move);
    if (reports.has(key)) return reports.get(key);
    // Let the running search finish, and only queue the newest visible position.
    while (inFlight && current === request) await inFlight;
    if (current !== request) return;
    if (reports.has(key)) return reports.get(key);
    const tools = worker ??= createPositionTools();
    const job = tools.run("reviewMove", { state: position, move, deep: true, classification: true, live: true })
      .then(report => {
        if (report && worker === tools) {
          if (reports.size >= 256) reports.delete(reports.keys().next().value);
          reports.set(key, report);
        }
        return report;
      }).catch(error => {
        if (worker === tools) {
          tools.close();
          worker = undefined;
        }
        throw error;
      });
    const done = job.catch(() => {});
    inFlight = done;
    try { return await job; }
    finally { if (inFlight === done) inFlight = undefined; }
  }

  function update(positions, moves, ply, match, { sound = false, onPending = () => {}, prepared } = {}) {
    const current = ++request;
    if (match?.variant !== "chess" || !ply) return;
    const move = moves[ply - 1];
    if (!move) return;
    const position = positions[ply - 1];
    const opponentMove = moves[ply - 2];
    const priorPosition = positions[ply - 2];
    function present({ grade, odds }) {
      onGrade(grade, odds);
      if (sound) playSound("grade-" + grade.name.toLowerCase().replaceAll(" ", "-"));
    }
    if (prepared) {
      if (prepared[ply]) present(prepared[ply]);
      else onUnavailable();
      return;
    }
    if (isBook(position, move)) { present(bookGrade(move)); return; }
    const recorded = gradeReport(move, verifiedReport(move), opponentMove, verifiedReport(opponentMove));
    if (recorded) { present(recorded); return; }
    if (!position?.analysis) return;
    if (!reports.has(analysisKey(position, move))) onPending();
    (async () => {
      const report = await analyze(position, move, current);
      if (current !== request) return;
      if (!report) { onUnavailable(); return; }
      let prior = verifiedReport(opponentMove);
      const odds = reviewOdds(report, context(move.color));
      if (!prior && !report.avoidableMate && !report.forced && opponentMove && priorPosition?.analysis &&
          odds.best && odds.played && gradeLoss(odds.best, odds.played) >= .05) {
        prior = await analyze(priorPosition, opponentMove, current);
      }
      if (current !== request) return;
      const result = gradeReport(move, report, opponentMove, prior);
      if (result) present(result);
      else onUnavailable();
    })().catch(() => {
      if (current === request) onUnavailable();
    });
  }

  return { update, warm, close };
}

export function describeGrade(name, odds) {
  if (odds?.avoidableMate) return `Blunder · Allows immediate checkmate with ${odds.mateReply.from}–${odds.mateReply.to}. Another legal move avoids it.`;
  if (name === "Miss" && odds?.missedMate) return "Miss · A checkmate in one was available.";
  if (name === "Forced Move") return odds?.mateReply ?
    "Forced Move · Every legal move allows immediate checkmate." : "Forced Move · This was the only legal move.";
  if (name === "Book Move") return "Book Move · This move follows an opening line in Learn.";
  const { best, played } = odds;
  return `${name} · Estimated score ${Math.round(played.expected * 100)}% (${Math.round(best.expected * 100)}% with the best move). A draw counts as half a point.`;
}
