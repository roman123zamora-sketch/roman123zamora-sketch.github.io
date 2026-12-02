import { accountStorageKey, readSetting, requestPractice, session, writeSetting } from "./session.js";
import { createPositionTools } from "./position-tools.js";
import { classifyMove, gradeLoss, winningOdds } from "./winning-odds.js";

export const skills = {
  mate: ["Mate in one", "Find a move that ends the game with checkmate."],
  opportunity: ["Capitalize on mistakes", "Take advantage of the opponent’s last move."],
  tactics: ["Tactics", "Find a short sequence that wins material."],
  safety: ["Piece safety", "Find a move that avoids losing material."],
  loose: ["Loose pieces", "Find a move that wins material against the best reply."],
  defense: ["Getting out of check", "Find a legal response to check that avoids losing material."]
};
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
const equality = { kind: "cp", value: 0 };
export function reviewOdds(report, context) {
  const best = winningOdds(report.bestScore, context);
  const played = winningOdds(report.playedScore, context);
  const second = winningOdds(report.secondScore, context);
  return { best, played, second, loss: best && played ? Math.max(0, best.win - played.win) : 0 };
}
export function reviewClassification(report, context, previous) {
  if (report.avoidableMate) return "Blunder";
  if (report.forced) return "Forced Move";
  const { best, played, second } = reviewOdds(report, context);
  if (!best || !played) return null;
  const ideal = report.bestScore;
  const actual = report.playedScore;
  const exactTie = ideal.kind === actual.kind && (
    ideal.kind === "cp" ? ideal.value === actual.value :
      ideal.kind === "mate" ? ideal.side === actual.side && ideal.moves === actual.moves : ideal.kind === "draw");
  const same = report.best.from === report.move.from && report.best.to === report.move.to &&
    report.best.promotion === report.move.promotion;
  const baseline = winningOdds(equality, context).expected;
  const great = Boolean(ideal.depth !== 0 && same && second && best.expected >= baseline - .035 &&
    (second.expected < baseline - .1 || (best.expected >= .8 && second.expected < .7)) &&
    gradeLoss(best, second) >= .12);
  const lostMate = report.missedMate && !(actual.kind === "mate" && actual.side === context.side);
  if (lostMate) return "Miss";
  return classifyMove(ideal, actual, context, {
    best: (same || exactTie) && ideal.depth !== 0, great, miss: previous,
    brilliant: ideal.depth !== 0 && report.brilliant && played.expected >= .6
  });
}

export function reviewBotGame(match, result, retry = false, reviewId) {
  if (match?.variant !== "chess" || match.mode !== "bot" || result?.result === "aborted") return;
  let moves = Object.values(match.state.history ?? {});
  const lastPlayerMove = moves.findLastIndex(move => move.color === match.side);
  if (!result) moves = moves.slice(0, lastPlayerMove + 1);
  const key = owner();
  const id = reviewId ?? `game:${match.startedAt ?? match.matchId}:${match.side}`;
  const keyId = key + "/" + id;
  const saved = read(key).reviews?.[id];
  if (lastPlayerMove < 0 && !saved) return;
  const game = {
    level: match.level, side: match.side, ratings: match.ratings,
    mode: match.botMode ?? "play", moves: moves.map(move => ({ f: move.from, t: move.to, p: move.promotion, c: move.color }))
  };
  const signature = game.moves.map(move => move.f + move.t + (move.p ?? "")).join("|");
  const running = jobs.get(keyId);
  if (running?.signature === signature && (!result || running.finished)) return id;
  if (!running && !retry && saved?.signature === signature &&
      ((!result && saved.status === "live") || ["ready", "empty", "failed"].includes(saved.status))) return id;

  const previous = saved?.cursor == null ? 0 : saved.game.moves.findIndex((move, index) =>
    move.f !== game.moves[index]?.f || move.t !== game.moves[index]?.t || move.p !== game.moves[index]?.p);
  const cursor = Math.min(game.moves.length, saved?.cursor ?? 0, previous < 0 ? game.moves.length : previous);
  const exercises = (saved?.exercises ?? []).filter(exercise => exercise.ply < cursor);
  const job = { signature, finished: Boolean(result), cursor, exercises };
  jobs.set(keyId, job);
  const current = () => key === owner() && jobs.get(keyId) === job;
  const update = status => {
    const record = { game, signature, finished: job.finished, cursor: job.cursor,
      exercises: job.exercises.slice(), date: Date.now(), status };
    const entries = { ...read(key).reviews, [id]: record };
    const reviews = Object.fromEntries(Object.entries(entries).sort((a, b) => b[1].date - a[1].date).slice(0, 40));
    write(key, { reviews });
    if (status === "live" || !reviewPending(status)) enqueue(key, "review", id, record);
  };
  update("queued");
  reviewQueue = reviewQueue.then(async () => {
    if (!current()) return;
    update("running");
    let tools;
    try {
      if (!moves.length) {
        update(job.finished ? "empty" : "live");
        return;
      }
      tools = createPositionTools();
      const frames = Object.values(await tools.run("review", { variant: "chess", moves: game.moves }));
      const context = { side: game.side, opponent: Number(game.level) || 1500, rating: match.ratings?.[game.side] ?? 1500 };
      for (let ply = job.cursor; ply < moves.length && current(); ply++) {
        const move = moves[ply];
        if (move.color === game.side) {
          const state = frames[ply];
          const payload = { state, move: intent(move), practice: true };
          const quick = await tools.run("reviewMove", payload);
          const report = quick?.skill || quick?.uncertain || (quick && reviewOdds(quick, context).loss >= .025)
            ? await tools.run("reviewMove", { ...payload, deep: true }) : quick;
          if (!current()) return;
          if (report?.skill && !report.forced && !report.brilliant) {
            let skill = report.skill;
            const labels = new Set(report.labels ?? []);
            const opportunity = report.bestGain >= 100 || report.tacticGain >= 150 || skill === "mate";
            if (ply > 0 && opportunity) {
              const previous = moves[ply - 1];
              const counter = { side: previous.color, rating: context.opponent, opponent: context.rating };
              const prior = await tools.run("reviewMove", {
                state: frames[ply - 1], move: intent(previous), deep: true, classification: true
              });
              if (prior && (reviewOdds(prior, counter).loss >= .04 ||
                  (prior.bestGain ?? 0) - (prior.playedGain ?? 0) >= 100 ||
                  (report.skill === "mate" && prior.playedScore?.kind === "mate" && prior.bestScore?.kind !== "mate"))) {
                labels.add("opportunity");
                if (skill !== "mate" && skill !== "defense") skill = "opportunity";
              }
            }
            labels.add(report.skill);
            const goal = JSON.stringify(await tools.run("practiceKey", { state, skill: report.skill }));
            const target = report.bestFollow?.to ?? report.best.to;
            const signature = [report.skill, report.best.from, target, state.board[target] ?? "", report.threat ?? ""].join(":");
            const missedChance = ["loose", "tactics", "mate"].includes(report.skill) && (report.playedGain ?? 0) >= 0;
            const duplicate = job.exercises.find(item => item.goal === goal &&
              item.original.from === move.from && item.original.to === move.to && item.original.promotion === move.promotion ||
              missedChance && item.opportunity === signature && ply - item.ply === 2);
            if (!duplicate) {
              const severity = reviewOdds(report, context).loss;
              job.exercises.push({ id: id + ":" + ply, source: id, goal, state, skill, goalSkill: report.avoid ? "safety" : report.skill, ply,
                labels: [...labels], severity, motif: report.motif, opportunity: missedChance ? signature : undefined,
                level: game.level, verified: true, avoid: report.avoid, gain: report.skill === "tactics" ? report.tacticGain ?? report.bestGain : report.bestGain,
                original: payload.move, best: report.best, alternatives: Object.values(report.alternatives ?? {}),
                reply: report.reply, bestReply: report.bestReply, bestFollow: report.bestFollow,
                threat: report.threat, explanation: report.explanation, context, date: Date.now() });
            }
          }
        }
        if (!current()) return;
        job.cursor = ply + 1;
        if (move.color === game.side) update("running");
      }
      if (current()) update(job.finished ? job.exercises.length ? "ready" : "empty" : "live");
    } catch {
      if (current()) update("failed");
    } finally {
      tools?.close();
      if (jobs.get(keyId) === job) jobs.delete(keyId);
    }
  });
  return id;
}

export function restartPendingReview() {
  for (const [id, entry] of Object.entries(practiceData().reviews ?? {})) {
    if (reviewPending(entry.status) && !jobs.has(owner() + "/" + id)) resumeReview(id);
  }
}

export function resumeReview(id) {
  const entry = practiceData().reviews?.[id];
  if (!entry?.game) return;
  const { game } = entry;
  reviewBotGame({
    mode: "bot", variant: "chess", side: game.side, level: game.level, ratings: game.ratings,
    botMode: game.mode, state: { history: game.moves.map(move => ({ from: move.f, to: move.t, promotion: move.p, color: move.c })) }
  }, entry.finished === false ? null : { result: "review" }, true, id);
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
