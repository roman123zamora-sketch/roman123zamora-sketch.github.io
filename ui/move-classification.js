import { openingBook } from "../game/opening-book.js";
import { playSound } from "../game/session.js";
import { createPositionTools } from "../game/position-tools.js";
import { analyzeReviewMove, assessMove, eligibleForTricky, reviewOdds, reviewVersion } from "../game/move-review.js";

function orderedKeys(_key, value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return value;
  return Object.fromEntries(Object.keys(value).sort().map(key => [key, value[key]]));
}

const moveKey = move => move.from + move.to + (move.promotion ?? "");
const isBook = (position, move) => position?.openingKey ? openingBook.get(position.openingKey)?.includes(moveKey(move)) : move.bookMove;

// Move quality is an assessment of the position, independent of player ratings and clocks.
const context = side => ({ side });

function gradeReport(move, report, previous, prior, book, practical = false) {
  if (!report) return;
  const priorOdds = prior && !prior.provisional && (prior.depth == null || prior.depth >= 2) && previous && reviewOdds(prior, context(previous.color));
  const { badge, baseGrade, tags, odds, tricky } = assessMove({ ...report, move, tricky: practical ? report.tricky : undefined }, context(move.color), { book, prior: priorOdds });
  if (badge) return { grade: { name: badge, square: move.to, color: move.color }, baseGrade, tags, confidence: report.confidence ?? (report.provisional ? "provisional" : undefined), best: report.best, played: move, bestEval: report.bestScore, playedEval: report.playedScore,
    odds: { ...odds, tricky, baseGrade, enabledPin: badge === "Brilliant" ? report.enabledPin : undefined, mateReply: report.mateReply, avoidableMate: report.avoidableMate, materialError: report.materialError,
      unavoidableMate: report.unavoidableMate, missedMate: report.missedMate, provisional: report.provisional } };
}

const verifiedReport = move => move?.gradeAnalysis?.version === reviewVersion ? move.gradeAnalysis : undefined;

const reports = new Map();
const positionKeys = new WeakMap();
function analysisKey(position, move) {
  let key = positionKeys.get(position);
  if (!key) {
    key = JSON.stringify([position.board, position.turn, position.halfmove, position.fullmove, position.lastMove, position.analysis], orderedKeys);
    positionKeys.set(position, key);
  }
  return key + "/" + moveKey(move);
}

function remember(key, report, reviewed = false) {
  if (!report || report.provisional || (report.depth != null && report.depth < 2)) return;
  const previous = reports.get(key);
  reports.delete(key);
  reports.set(key, {
    live: reviewed ? previous?.live : report,
    review: reviewed ? report : previous?.review
  });
  if (reports.size > 512) reports.delete(reports.keys().next().value);
}

async function practicalReview(worker, frame, move, report, isCurrent) {
  if (!isCurrent() || report?.trickyChecked ||
      !eligibleForTricky(report, move, context(move.color), isBook(frame, move))) return report;
  try {
    const tricky = await worker.run("trickyMove", { state: frame, move, best: report.best });
    return { ...report, tricky, trickyChecked: true };
  } catch {
    // A failed optional proof must not discard the objective grade.
    return report;
  }
}

export async function prepareReviewGrades(tools, positions, moves, match, onProgress = () => {},
  { grades = [], focus = () => 1, isCurrent = () => true, indices = moves.keys(), parallel = true } = {}) {
  if (match.variant !== "chess") return grades;
  const pending = new Set([...indices].filter(index => !(index + 1 in grades)));
  const byIndex = new Map();
  let completed = 0;

  async function getReport(worker, index) {
    const move = moves[index];
    const frame = positions[index];
    let report = verifiedReport(move);
    if (frame?.analysis) {
      const key = analysisKey(frame, move);
      const cached = reports.get(key);
      report ??= cached?.review ?? await analyzeReviewMove(worker, { state: frame, move }, cached?.live);
      report = await practicalReview(worker, frame, move, report, isCurrent);
      if (isCurrent()) remember(key, report, true);
    }
    return report;
  }

  function reportAt(worker, index) {
    if (!byIndex.has(index)) byIndex.set(index, getReport(worker, index).catch(error => {
      if (isCurrent()) console.warn("Move review could not analyze ply", index + 1, error);
      // Settle this ply as unavailable but continue the rest of the review.
      return undefined;
    }));
    return byIndex.get(index);
  }

  async function next(worker) {
    if (!pending.size || !isCurrent()) return;

    const selected = Math.max(0, focus() - 1);
    // Stay a few moves ahead of the visible position when the player jumps
    // into the middle of a review, then fill in the rest of the scorecard.
    let index = selected;
    while (index < selected + 4 && !pending.has(index)) index++;
    if (index === selected + 4) index = pending.values().next().value;
    pending.delete(index);
    const move = moves[index];
    const report = await reportAt(worker, index);
    if (!isCurrent()) return;
    const odds = report && reviewOdds(report, context(move.color));
    // Only Miss needs the preceding analysis. Other badges are independent.
    const needsPrior = index > 0 && report && !report.provisional && !report.avoidableMate && !report.forced &&
      odds.best?.expected >= .65 && odds.played && odds.loss >= .10;
    const prior = needsPrior ? await reportAt(worker, index - 1) : undefined;
    if (!isCurrent()) return;
    grades[index + 1] = gradeReport(move, report, moves[index - 1], prior, isBook(positions[index], move), true);
    onProgress(++completed, moves.length, index + 1);
  }

  async function drain(worker) {
    while (pending.size && isCurrent()) await next(worker);
  }

  // Give the selected move the first search. Use one additional worker for
  // longer reviews when the device reports enough room for concurrent work.
  await next(tools);
  const canParallelize = parallel && pending.size >= 15 && (globalThis.navigator?.hardwareConcurrency ?? 0) >= 4 &&
    typeof window !== "undefined" && isCurrent() &&
    [...pending].some(index => positions[index]?.analysis && !verifiedReport(moves[index]) &&
      !reports.get(analysisKey(positions[index], moves[index]))?.review);
  if (canParallelize) {
    const extra = createPositionTools();
    try { await Promise.all([drain(tools), drain(extra)]); }
    finally { extra.close(); }
  } else await drain(tools);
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
  }

  async function analyze(position, move, current, live = true) {
    const recorded = verifiedReport(move);
    const key = analysisKey(position, move);
    const shouldProve = report => !live && !report.trickyChecked &&
      eligibleForTricky(report, move, context(move.color), isBook(position, move));
    const reusable = () => {
      const cached = reports.get(key);
      if (live) return cached?.review ?? cached?.live ?? recorded;
      const saved = cached?.review ?? recorded;
      return saved && !shouldProve(saved) ? saved : undefined;
    };
    const cached = reusable();
    if (cached) return cached;
    // Let the running search finish, and only queue the newest visible position.
    while (inFlight && current === request) await inFlight;
    if (current !== request) return;
    const warm = reusable();
    if (warm) return warm;
    const tools = worker ??= createPositionTools();
    const previous = live ? undefined : reports.get(key)?.review ?? reports.get(key)?.live ?? recorded;
    const job = analyzeReviewMove(tools, { state: position, move, live }, previous)
      .then(async report => {
        if (!live) report = await practicalReview(tools, position, move, report, () => current === request);
        if (report && worker === tools) remember(key, report, !live);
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

  let lastAudibleGrade;
  function update(positions, moves, ply, match, { sound = false, onPending = () => {}, prepared, live = true } = {}) {
    const current = ++request;
    if (match?.variant !== "chess" || !ply) {
      lastAudibleGrade = undefined;
      return;
    }
    const move = moves[ply - 1];
    if (!move) return;
    const position = positions[ply - 1];
    const opponentMove = moves[ply - 2];
    const priorPosition = positions[ply - 2];
    function present({ grade, odds }) {
      onGrade(grade, odds);
      const key = `${match.matchId ?? match.startedAt ?? ""}:${ply}:${move.from}:${move.to}:${move.promotion ?? ""}`;
      if (lastAudibleGrade && key !== lastAudibleGrade) lastAudibleGrade = undefined;
      if (sound && key !== lastAudibleGrade) {
        lastAudibleGrade = key;
        playSound("grade-" + grade.name.toLowerCase().replaceAll(" ", "-"));
      }
    }
    if (prepared) {
      if (prepared[ply]) present(prepared[ply]);
      else if (ply in prepared) onUnavailable();
      else onPending();
      return;
    }
    const book = isBook(position, move);
    const recorded = gradeReport(move, verifiedReport(move), opponentMove, verifiedReport(opponentMove), book);
    if (live && recorded) { present(recorded); return; }
    if (!position?.analysis) return;
    const cached = reports.get(analysisKey(position, move));
    if (!cached?.review && !cached?.live) onPending();
    (async () => {
      const report = await analyze(position, move, current, live);
      if (current !== request) return;
      if (!report) { onUnavailable(); return; }
      let prior = verifiedReport(opponentMove);
      const odds = reviewOdds(report, context(move.color));
      if (!prior && !report.avoidableMate && !report.forced && opponentMove && priorPosition?.analysis &&
          odds.best?.expected >= .65 && odds.played && odds.loss >= .10 && !report.provisional) {
        prior = await analyze(priorPosition, opponentMove, current);
      }
      if (current !== request) return;
      const result = gradeReport(move, report, opponentMove, prior, book, !live);
      if (result) present(result);
      else onUnavailable();
    })().catch(() => {
      if (current === request) onUnavailable();
    });
  }

  return { update, warm, close };
}

export function describeGrade(name, odds) {
  if (name === "Brilliant" && odds?.enabledPin) {
    const { offer, pin } = odds.enabledPin;
    return `Brilliant · Offers a piece on ${offer.to}. If taken, ${pin.from}–${pin.to} pins the queen to the king.`;
  }
  if (name === "Tricky" && odds?.tricky) {
    const { kind, adequate, total } = odds.tricky;
    const danger = ({ mate: "Threatens checkmate", fork: "Sets up a fork", sacrifice: "Offers a tempting sacrifice" })[kind];
    const response = kind === "mate" ? (adequate === 1 ? "avoids immediate mate" : "avoid immediate mate") :
      (adequate === 1 ? "holds up in analysis" : "hold up in analysis");
    return `Tricky · ${odds.baseGrade}. ${danger}; ${adequate} of ${total} legal replies ${response}.`;
  }
  if (odds?.avoidableMate) return `Blunder · Allows immediate checkmate with ${odds.mateReply.from}–${odds.mateReply.to}. Another legal move avoids it.`;
  if (odds?.materialError) {
    const { reply } = odds.materialError;
    return `${name} · ${reply.from}–${reply.to} wins material after recaptures.`;
  }
  if (odds?.unavoidableMate) return `${name} · Every legal move allows immediate checkmate.`;
  if (name === "Forced Move") return odds?.mateReply ?
    "Forced Move · Every legal move allows immediate checkmate." : "Forced Move · This was the only legal move.";
  if (name === "Book Move") return "Book Move · This move follows an opening line in Learn.";
  const { best, played } = odds ?? {};
  if (!best || !played) return name;
  if (odds.missedMate) return `${name} · A checkmate in one was available.`;
  if (odds.exactDraw) return `${name} · Estimated score ${Math.round(played.expected * 100)}% (${Math.round(best.expected * 100)}% with the best move). A draw counts as half a point.`;
  return `${name} · Estimated win chance ${Math.round(odds.playedWin * 100)}% (${Math.round(odds.bestWin * 100)}% with the best move).`;
}
