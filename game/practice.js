import { accountStorageKey, readSetting, requestPractice, session, writeSetting } from "./session.js";
import { createPositionTools } from "./position-tools.js";
import { classifyMove, winningOdds } from "./winning-odds.js";

export const skills = {
  mate: ["Mate in one", "Find a move that ends the game with checkmate."],
  opportunity: ["Capitalize on mistakes", "Take advantage of the opponent’s last move."],
  tactics: ["Tactics", "Find a short sequence that wins material."],
  safety: ["Piece safety", "Find a move that avoids losing material."],
  loose: ["Loose pieces", "Find a move that wins material against the best reply."],
  defense: ["Getting out of check", "Find a legal response to check that avoids losing material."]
};
const updates = new EventTarget();
const jobs = new Set();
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
  const { best, played, second } = reviewOdds(report, context);
  if (!best || !played) return null;
  const same = report.best.from === report.move.from && report.best.to === report.move.to &&
    report.best.promotion === report.move.promotion;
  const baseline = winningOdds(equality, context).expected;
  const great = Boolean(second && best.expected >= baseline - .035 &&
    (second.expected < baseline - .1 || (best.expected >= .8 && second.expected < .7)) &&
    best.win - second.win >= .12);
  const miss = Boolean(previous && best.win - played.win >= .05);
  return classifyMove(report.bestScore, report.playedScore, context, {
    best: same, great, miss, brilliant: report.brilliant && played.expected >= .6
  });
}

export function reviewBotGame(match, result, retry = false) {
  if (match?.variant !== "chess" || match.mode !== "bot" || result?.result === "aborted" || !result) return;
  const moves = Object.values(match.state.history ?? {});
  if (!moves.length) return;
  const key = owner();
  // Worker match IDs can restart when the browser worker is recreated.
  const code = moves.map(move => move.from + move.to + (move.promotion ?? "")).join("");
  let hash = 2166136261;
  for (let i = 0; i < code.length; i++) hash = Math.imul(hash ^ code.charCodeAt(i), 16777619);
  const id = `${match.startedAt ?? match.matchId}:${moves.length}:${(hash >>> 0).toString(36)}`;
  const keyId = key + "/" + id;
  const stored = read(key).reviews?.[id];
  if (jobs.has(keyId) || (!retry && ["ready", "empty", "failed"].includes(stored?.status))) return id;
  const game = {
    level: match.level, side: match.side, ratings: match.ratings,
    mode: match.botMode ?? "play", moves: moves.map(move => ({ f: move.from, t: move.to, p: move.promotion, c: move.color }))
  };
  const update = fields => {
    const record = { game, date: Date.now(), ...fields };
    const entries = { ...read(key).reviews, [id]: record };
    const reviews = Object.fromEntries(Object.entries(entries).sort((a, b) => b[1].date - a[1].date).slice(0, 40));
    write(key, { reviews });
    enqueue(key, "review", id, record);
  };
  jobs.add(keyId);
  update({ status: "queued" });
  reviewQueue = reviewQueue.then(async () => {
    if (key !== owner()) { jobs.delete(keyId); return; }
    update({ status: "running" });
    let tools;
    let timeout;
    const exerciseList = [];
    try {
      tools = createPositionTools();
      timeout = setTimeout(() => tools.close(), 25000);
      const frames = Object.values(await tools.run("review", { variant: "chess", moves: game.moves }));
      const context = { side: game.side, opponent: Number(game.level) || 1500, rating: match.ratings?.[game.side] ?? 1500 };
      const candidates = [];
      // Screen positions with a bounded pass, then re-evaluate only promising roots.
      for (let ply = 0; ply < moves.length; ply++) {
        if (moves[ply].color !== game.side) continue;
        const payload = { state: frames[ply], move: intent(moves[ply]) };
        const report = await tools.run("reviewMove", payload);
        if (!report) continue;
        const severity = reviewOdds(report, context).loss;
        if (severity >= .045 || report.skill) candidates.push({ ply, severity, payload });
      }
      candidates.sort((a, b) => b.severity - a.severity);
      const seen = new Set();
      for (const { ply, payload } of candidates.slice(0, 10)) {
        const report = await tools.run("reviewMove", { ...payload, deep: true });
        if (!report?.skill || report.forced || (report.skill !== "mate" && reviewOdds(report, context).loss < .05)) continue;
        let skill = report.skill;
        if (ply > 0 && (skill === "loose" || skill === "tactics")) {
          const previous = moves[ply - 1];
          const counter = { side: previous.color, rating: context.opponent, opponent: context.rating };
          const opponentReport = await tools.run("reviewMove", {
            state: frames[ply - 1], move: intent(previous), deep: true, classification: true
          });
          if (opponentReport && reviewOdds(opponentReport, counter).loss >= .08) skill = "opportunity";
        }
        if (seen.has(skill)) continue;
        seen.add(skill);
        const { state } = payload;
        const goal = JSON.stringify(await tools.run("practiceKey", { state, skill: report.skill }));
        exerciseList.push({ id: id + ":" + ply, source: id, goal, state, skill, goalSkill: report.skill, ply,
          level: game.level, gain: report.skill === "tactics" ? report.tacticGain : report.bestGain,
          original: payload.move, best: report.best, reply: report.reply, bestReply: report.bestReply,
          bestFollow: report.bestFollow, threat: report.threat, context, date: Date.now() });
        if (exerciseList.length === 3) break;
      }
      update({ status: exerciseList.length ? "ready" : "empty", exercises: exerciseList });
    } catch {
      update({ status: "failed" });
    } finally {
      clearTimeout(timeout);
      tools?.close();
      jobs.delete(keyId);
    }
  });
  return id;
}

export function restartPendingReview() {
  for (const [id, entry] of Object.entries(practiceData().reviews ?? {})) {
    if (!reviewPending(entry.status) || jobs.has(owner() + "/" + id)) continue;
    resumeReview(id);
  }
}

export function resumeReview(id) {
  const entry = practiceData().reviews?.[id];
  if (!entry?.game) return;
  const { game } = entry;
  reviewBotGame({
    startedAt: id.split(":")[0], mode: "bot", variant: "chess", side: game.side, level: game.level, ratings: game.ratings,
    botMode: game.mode, state: { history: game.moves.map(move => ({ from: move.f, to: move.t, promotion: move.p, color: move.c })) }
  }, { result: "review" }, true);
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
