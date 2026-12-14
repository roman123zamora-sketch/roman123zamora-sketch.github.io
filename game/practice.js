import { insightsVersion, strongDecision } from "./profile-insights.js";
import { normalizeRecordedMoves } from "./game-notation.js";
import { accountStorageKey, readSetting, requestPractice, session, writeSetting } from "./session.js";
import { createPositionTools } from "./position-tools.js";
import { analyzeReviewMove, assessMove, reviewOdds, reviewVersion, sameMove } from "./move-review.js";
import { openingBook } from "./opening-book.js";


export { practiceCategory, practiceCategories as skills } from "./practice-categories.js";
export { reviewOdds } from "./move-review.js";

const updates = new EventTarget();
const jobs = new Map();
let reviewQueue = Promise.resolve();
const version = "1";
const owner = () => accountStorageKey("exalted-practice-v" + version);
const read = key => {
  try { return JSON.parse(readSetting(key)) ?? {}; } catch { return {}; }
};
export const practiceData = () => read(owner());
export const reviewPending = status => status === "queued" || status === "running";
export function onPracticeChange(callback) {
  updates.addEventListener("change", callback);
  window.addEventListener("storage", callback);
  return () => {
    updates.removeEventListener("change", callback);
    window.removeEventListener("storage", callback);
  };
}
function write(key, changes) {
  writeSetting(key, JSON.stringify({ ...read(key), ...changes }));
  updates.dispatchEvent(new Event("change"));
}
const inFlightSync = new Map();
export function syncPractice({ pull = false } = {}) {
  if (!session.account) return Promise.resolve();
  const key = owner();
  if (inFlightSync.has(key)) return inFlightSync.get(key);
  const sync = (async () => {
    if (pull) {
      const remote = await requestPractice();
      if (key !== owner()) return;
      const local = read(key);
      const reviews = { ...remote.reviews, ...local.reviews };
      for (const [id, record] of Object.entries(remote.reviews ?? {})) {
        const existing = local.reviews?.[id];
        if (!existing || (record.status !== "running" && existing.status === "running") || record.date > existing.date) reviews[id] = record;
      }
      const activity = new Map([...Object.values(remote.activity ?? {}), ...(local.activity ?? [])]
        .map(entry => [activityId(entry), entry]));
      write(key, { reviews, dismissed: { ...remote.dismissed, ...local.dismissed }, activity: [...activity.values()] });
      for (const record of Object.values(remote.attempts ?? {})) await storeAttempt(key, record.goal, record, true);
    }
    while (key === owner()) {
      const batch = read(key).pending ?? [];
      const event = batch[0];
      if (!event) break;
      const saved = await requestPractice(event);
      if (key !== owner()) break;
      if (event.kind === "attempt") await storeAttempt(key, event.id, saved, true);
      write(key, { pending: (read(key).pending ?? []).filter(item => (item.kind !== event.kind || item.id !== event.id || item.record.date !== event.record.date)) });
    }
  })().catch(() => {}).finally(() => inFlightSync.delete(key));
  inFlightSync.set(key, sync);
  return sync;
}
const activityId = entry => entry.id + ":" + entry.kind + (entry.kind === "retry" ? ":" + entry.date : "");
function enqueue(key, kind, id, record) {
  if (key !== owner() || !session.account || kind === "review" && reviewPending(record.status)) return;
  const pending = (read(key).pending ?? []).filter(item => item.kind !== kind || item.id !== id);
  write(key, { pending: [...pending, { kind, id, record }] });
  syncPractice();
}

export function recordPracticeActivity(id, kind, goal) {
  const key = owner();
  const data = read(key);
  const activity = data.activity ?? [];
  if (kind !== "retry" && activity.some(entry => entry.id === id && entry.kind === kind)) return;
  const entry = { id, kind, goal, date: Date.now() };
  write(key, { activity: [...activity.slice(-299), entry] });
  enqueue(key, "activity", activityId(entry), entry);
}
export function dismissExercise(id) {
  const key = owner();
  const data = read(key);
  write(key, { dismissed: { ...data.dismissed, [id]: true } });
  enqueue(key, "dismiss", id, { date: Date.now() });
}
const intent = ({ from, to, promotion }) => ({ from, to, promotion });
export function retryCategory(report, frame, move, ply, assessment) {
  if (report.missedMate || report.avoidableMate || report.skill === "mate" || report.skill === "defense" ||
      report.bestScore?.kind === "mate" || report.playedScore?.kind === "mate") return "king";
  if (report.skill === "tactics" || report.motif) return "tactics";
  if (report.materialError || report.skill === "safety") return "safety";
  if (assessment.badge === "Miss") return "practical";
  const pieces = Object.values(frame.board);
  if (pieces.filter(piece => !piece.endsWith("P")).length <= 6) return "endgames";
  if (ply < 20 && openingBook.has(frame.openingKey)) return "opening";
  if (frame.board[move.to] && report.reply) return "trades";
  if (frame.board[report.best.from]?.endsWith("P") || frame.board[move.from]?.endsWith("P")) return "pawn";
  return "planning";
}

export function reviewGame(match, result, retry = false, reviewId) {
  if (match?.variant !== "chess" || !match.state || !["w", "b"].includes(match.side) ||
      !result || result.result === "aborted" || result.matchId && result.matchId !== match.matchId) return;
  const moves = Object.values(match.state.history ?? {}).map((move, index) => ({ ...move,
    color: move.color ?? (index % 2 ? (match.setup?.turn === "b" ? "w" : "b") : (match.setup?.turn ?? "w"))
  }));
  const lastPlayerMove = moves.findLastIndex(move => move.color === match.side);
  const key = owner();
  const id = reviewId ?? `game:${match.startedAt ?? match.matchId}:${match.side}`;
  const keyId = key + "/" + id;
  const saved = read(key).reviews?.[id];
  if (lastPlayerMove < 0 && !saved) return;
  const game = {
    level: match.level, side: match.side, ratings: match.ratings,
    setup: match.setup, mode: match.mode, botMode: match.botMode, matchRef: match.matchId,
    startedAt: match.startedAt, players: match.players,
    moves: moves.map(move => ({ f: move.from, t: move.to, p: move.promotion, c: move.color, captured: move.captured }))
  };
  const signature = game.moves.map(move => move.f + move.t + (move.p ?? "")).join("|");
  const running = jobs.get(keyId);
  if (running?.signature === signature) return id;
  if (!running && !retry && saved?.analysisVersion === reviewVersion && saved.insightsVersion === insightsVersion && saved.signature === signature &&
      ["ready", "empty", "failed"].includes(saved.status)) return id;

  const previous = saved?.cursor == null ? 0 : saved.game.moves.findIndex((move, index) =>
    move.f !== game.moves[index]?.f || move.t !== game.moves[index]?.t || move.p !== game.moves[index]?.p);
  const cursor = saved?.analysisVersion !== reviewVersion || saved?.insightsVersion !== insightsVersion ? 0 : Math.min(game.moves.length, saved?.cursor ?? 0, previous < 0 ? game.moves.length : previous);
  const exercises = (saved?.exercises ?? []).filter(exercise => exercise.ply < cursor);
  const strengths = (saved?.strengths ?? []).filter(item => item.ply < cursor);
  const job = { signature, cursor, exercises, strengths };
  jobs.set(keyId, job);
  const current = () => key === owner() && jobs.get(keyId) === job;
  const update = status => {
    const record = { analysisVersion: reviewVersion, game, signature, finished: true, cursor: job.cursor,
      exercises: job.exercises.slice(), strengths: job.strengths.slice(), insightsVersion, date: Date.now(), status };
    const entries = { ...read(key).reviews, [id]: record };
    const reviews = Object.fromEntries(Object.entries(entries).sort((a, b) => b[1].date - a[1].date).slice(0, 40));
    write(key, { reviews });
    if (!reviewPending(status)) enqueue(key, "review", id, record);
  };
  update("queued");
  reviewQueue = reviewQueue.then(async () => {
    if (!current()) return;
    update("running");
    let tools;
    try {
      if (!moves.length) {
        update("empty");
        return;
      }
      tools = createPositionTools();
      const frames = Object.values(await tools.run("review", { variant: "chess", setup: game.setup, moves: game.moves }));
      const context = { side: game.side };
      for (let ply = job.cursor; ply < moves.length && current(); ply++) {
        const move = moves[ply];
        if (move.color === game.side) {
          const state = frames[ply];
          const payload = { state, move: intent(move), practice: true, classification: true };
          const quick = await tools.run("reviewMove", payload);
          const first = quick && assessMove({ ...quick, move }, context);
          const book = openingBook.get(state.openingKey)?.includes(move.from + move.to + (move.promotion ?? ""));
          const strongest = quick && first.odds.played && first.odds.loss <= .035 && !book &&
            (quick.strongEvidence || quick.playedScore?.kind === "cp" && Object.keys(state.board).length <= 12 ||
             state.board[move.from]?.endsWith("N") || quick.playedScore?.kind === "mate" || quick.playedScore?.kind === "draw" ||
             first.odds.second && first.odds.played.expected - first.odds.second.expected >= .07);
          const deepen = quick && !quick.avoidableMate && !quick.missedMate && !quick.forced &&
            (strongest && quick.depth != null || first.odds.expectedLoss >= .075 || quick.materialError || quick.skill || quick.uncertain || quick.brilliant ||
              (state.board[move.to] && Object.values(state.board).length <= 12));
          const report = deepen ? await analyzeReviewMove(tools, payload) : quick;
          if (!current()) return;
          const strength = strongDecision(report, state, move, book);
          const lastStrength = job.strengths.at(-1);
          if (strength && !(lastStrength?.skill === "king" && lastStrength.forcing && strength.skill === "king" && strength.forcing && ply - lastStrength.ply === 2)) {
            job.strengths.push({ ...strength, ply });
          }
          if (report?.best && !report.forced && !report.unavoidableMate) {
            const exact = report.missedMate || report.avoidableMate;
            const assessment = assessMove({ ...report, move }, context);
            const decisive = assessment.odds.best && assessment.odds.played &&
              ((report.playedScore?.kind === "mate" && report.playedScore.side !== game.side &&
                !(report.bestScore?.kind === "mate" && report.bestScore.side !== game.side)) ||
              (report.playedScore?.kind === "draw" && report.bestScore?.kind === "mate" && report.bestScore.side === game.side));
            if (exact || (deepen && assessment.verified && report.depth >= 2 &&
                (assessment.odds.expectedLoss >= .10 || report.materialError || decisive))) {
              let prior;
              if (ply > 0 && assessment.odds.expectedLoss >= .10 && !exact) {
                const previous = moves[ply - 1];
                const before = await analyzeReviewMove(tools, { state: frames[ply - 1], move: intent(previous) });
                if (before && !before.provisional) prior = reviewOdds(before, { side: previous.color });
              }
              const graded = assessMove({ ...report, move }, context, { prior,
                book: openingBook.get(state.openingKey)?.includes(move.from + move.to + (move.promotion ?? "")) });
              const skill = retryCategory(report, state, move, ply, graded);
              const goalSkill = report.missedMate ? "mate" : "review";
              const goal = JSON.stringify(await tools.run("practiceKey", { state, skill }));
              const signature = [skill, report.best.from, report.best.to, report.threat ?? ""].join(":");
              const missedChance = report.missedMate || graded.badge === "Miss" || report.bestGain > 0 && report.playedGain >= 0;
              const duplicate = job.exercises.some(item =>
                item.goal === goal && sameMove(item.original, move) ||
                missedChance && item.opportunity === signature && ply - item.ply === 2);
              if (!duplicate) {
                const alternatives = Object.values(report.alternatives ?? {}).filter(option => !sameMove(option, move));
                if (!alternatives.some(option => sameMove(option, report.best))) alternatives.unshift(report.best);
                const threat = report.mateReply;
                const homeRank = game.side === "w" ? "1" : "8";
                const kingSquare = state.board[move.from] === game.side + "K" ? move.to :
                  Object.keys(state.board).find(square => state.board[square] === game.side + "K");
                const backRankThreat = report.avoidableMate && threat?.to?.[1] === homeRank &&
                  kingSquare?.[1] === homeRank && /[RQ]$/.test(state.board[threat.from] ?? "");
                job.exercises.push({ id: id + ":" + ply, source: id, goal, state, skill, goalSkill, ply,
                  labels: backRankThreat ? [...graded.tags, "Back-rank mate allowed"] : graded.tags, badge: graded.badge, baseGrade: graded.baseGrade, severity: graded.odds.loss,
                  scores: { best: report.bestScore, played: report.playedScore },
                  line: report.playedLine ?? [payload.move, report.mateReply ?? report.materialError?.reply ?? report.reply].filter(Boolean), avoidableMate: report.avoidableMate,
                  opportunity: missedChance ? signature : undefined, verified: true,
                  original: payload.move, best: report.best, alternatives,
                  reply: report.mateReply ?? report.materialError?.reply ?? report.reply, bestReply: report.bestReply, bestFollow: report.bestFollow,
                  threat: report.threat, explanation: report.explanation ?? (report.avoidableMate
                    ? "The played move allowed checkmate on the next turn." : "The suggested move keeps a better position against the engine’s strongest reply."),
                  match: { id: game.matchRef, mode: game.mode, startedAt: game.startedAt,
                    players: game.players, captures: frames.slice(1, ply + 1).map((frame, index) => frame.lastCapture ?? game.moves[index].captured).filter(Boolean) },
                  context, date: Date.now() });
              }
            }
          }
        }
        if (!current()) return;
        job.cursor = ply + 1;
        if (move.color === game.side) update("running");
      }
      if (current()) update(job.exercises.length ? "ready" : "empty");
    } catch {
      if (current()) update("failed");
    } finally {
      tools?.close();
      if (jobs.get(keyId) === job) jobs.delete(keyId);
    }
  });
  return id;
}

export function reviewSavedGame(record, playerName) {
  if ((record.v && record.v !== "chess") || !record.moves || record.result === "aborted") return;
  let moves;
  try { moves = normalizeRecordedMoves(record.moves); } catch { return; }
  const existing = Object.entries(practiceData().reviews ?? {}).find(([, review]) =>
    review.game?.side === record.side && (record.startedAt != null
      ? review.game.startedAt === record.startedAt
      : review.game.moves.length === moves.length &&
        Math.abs((review.game.startedAt ?? 0) - record.ts) < 86400 &&
        moves.every((move, i) => move.f === review.game.moves[i].f && move.t === review.game.moves[i].t &&
          move.p === review.game.moves[i].p)));
  if (existing) {
    const [id, entry] = existing;
    if (entry.insightsVersion !== insightsVersion && !reviewPending(entry.status)) resumeReview(id);
    return id;
  }
  const other = record.side === "w" ? "b" : "w";
  return reviewGame({
    matchId: record.id, startedAt: record.startedAt ?? record.ts, mode: record.mode, setup: record.setup, variant: "chess",
    side: record.side, level: record.botRating, players: { [record.side]: playerName, [other]: record.mode === "bot" ? "Teacher" : record.opp },
    state: { history: moves.map(move => ({ from: move.f, to: move.t, promotion: move.p, color: move.c })) }
  }, { result: record.result }, false, "saved:" + record.id);
}

// Queue a bounded number of owned, replayable records after profile data arrives.
export function backfillProfileReviews(records, playerName) {
  const reviews = practiceData().reviews ?? {};
  const recent = Array.from(records ?? []).filter(record => (!record.v || record.v === "chess") && record.moves &&
    ["w", "b"].includes(record.side) && record.result !== "aborted")
    .sort((a, b) => (b.ts ?? 0) - (a.ts ?? 0)).slice(0, 40);
  for (const [id, item] of Object.entries(reviews).filter(([id, item]) =>
    reviewPending(item.status) && !jobs.has(owner() + "/" + id)).slice(0, 3)) resumeReview(id);
  const pending = Object.values(practiceData().reviews ?? {}).filter(item => reviewPending(item.status)).length;
  let remaining = Math.max(0, 3 - pending);
  for (const record of recent) {
    if (!remaining) break;
    const known = Object.entries(reviews).find(([id, item]) => id === "saved:" + record.id ||
      item.game?.side === record.side && record.startedAt != null && item.game.startedAt === record.startedAt)?.[1];
    if (known?.insightsVersion === insightsVersion || reviewPending(known?.status)) continue;
    const id = reviewSavedGame(record, playerName);
    if (id && jobs.has(owner() + "/" + id)) remaining--;
  }
}

export function restartPendingReview() {
  for (const [id, entry] of Object.entries(practiceData().reviews ?? {})) {
    if ((reviewPending(entry.status) || entry.finished && entry.analysisVersion !== reviewVersion) && !jobs.has(owner() + "/" + id)) resumeReview(id);
  }
}

export function resumeReview(id) {
  const entry = practiceData().reviews?.[id];
  if (!entry?.game) return;
  const { game } = entry;
  reviewGame({
    mode: game.mode ?? "bot", matchId: game.matchRef, startedAt: game.startedAt, players: game.players, variant: "chess", side: game.side, level: game.level, ratings: game.ratings,
    setup: game.setup, botMode: game.botMode, state: { history: game.moves.map(move => ({ from: move.f, to: move.t, promotion: move.p, color: move.c, captured: move.captured })) }
  }, { result: "review" }, true, id);
}

let database;
function attemptsDB() {
  return database ??= new Promise((resolve, reject) => {
    const request = indexedDB.open("exalted-practice", 1);
    request.onupgradeneeded = () => request.result.createObjectStore("attempts", { keyPath: ["owner", "goal"] });
    request.onerror = () => reject(request.error);
    request.onsuccess = () => resolve(request.result);
  });
}
export async function firstAttempts() {
  const key = owner();
  const db = await attemptsDB();
  return new Promise((resolve, reject) => {
    const request = db.transaction("attempts").objectStore("attempts").getAll(IDBKeyRange.bound([key], [key, []]));
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}
async function storeAttempt(key, goal, record, merge = false) {
  const db = await attemptsDB();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction("attempts", "readwrite");
    const attempts = transaction.objectStore("attempts");
    const existing = attempts.get([key, goal]);
    let created = false;
    existing.onsuccess = () => {
      if (existing.result && (!merge || existing.result.date <= record.date)) return;
      attempts.put({ ...record, owner: key, goal });
      created = true;
    };
    transaction.oncomplete = () => {
      if (created) updates.dispatchEvent(new Event("change"));
      resolve(created);
    };
    transaction.onabort = () => reject(transaction.error);
  });
}
export async function saveFirstAttempt(exercise, outcome, assisted) {
  const key = owner();
  const record = { goal: exercise.goal, exercise: exercise.id, skill: exercise.skill,
    outcome, assisted, date: Date.now() };
  const created = await storeAttempt(key, exercise.goal, record);
  if (created) enqueue(key, "attempt", exercise.goal, record);
  return created;
}
