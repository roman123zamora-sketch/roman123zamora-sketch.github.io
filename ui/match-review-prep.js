import { createPositionTools } from "../game/position-tools.js";
import { createReviewGradeCache } from "../game/review-grade-cache.js";
import { accountStorageKey, session, subscribe } from "../game/session.js";
import { prepareReviewGrades } from "./move-classification.js";

const sameMove = (a, b) => a?.from === b?.from && a?.to === b?.to &&
  a?.promotion === b?.promotion && a?.color === b?.color;

function replayMove(move) {
  return { f: move.from, t: move.to, c: move.color, p: move.promotion };
}

export const matchReviewCache = () => createReviewGradeCache(accountStorageKey("exalted-review-grades"));

export function createMatchReviewPreparation({
  worker = createPositionTools, grade = prepareReviewGrades,
  schedule = (run, delay) => {
    let idle;
    const timer = setTimeout(() => {
      if (globalThis.requestIdleCallback) idle = requestIdleCallback(run, { timeout: 800 });
      else run();
    }, delay);
    return () => {
      clearTimeout(timer);
      if (idle != null) cancelIdleCallback(idle);
    };
  },
  visible = () => typeof document === "undefined" || !document.hidden,
  onChange = () => {}
} = {}) {
  let job;

  function stop() {
    const active = job;
    job = undefined;
    active?.cancel?.();
    active?.tools?.close();
  }

  function summary(active) {
    const white = {}, black = {};
    let graded = 0, settled = 0;
    for (const [index, move] of active.moves.entries()) {
      if (index + 1 in active.grades) settled++;
      const name = active.grades[index + 1]?.grade?.name;
      if (!name) continue;
      const counts = move.color === "w" ? white : black;
      counts[name] = (counts[name] ?? 0) + 1;
      graded++;
    }
    return { matchId: active.match.matchId, startedAt: active.match.startedAt, white, black, graded, settled, total: active.moves.length };
  }

  function publish(active, ply) {
    if (active.final) onChange(summary(active), ply);
  }

  function nextIndex(active) {
    // For live online games only ever search historical positions: two later,
    // confirmed plies must already exist. Never analyze the live board or show
    // a grade/hint from this queue before the official final result.
    const margin = active.match.mode === "bot" ? 1 : 2;
    const limit = active.moves.length - (active.final ? 0 : margin);
    const focused = active.focus - 1;
    if (active.final && focused >= 0) {
      for (let index = focused; index < Math.min(focused + 4, limit); index++) {
        if (!(index + 1 in active.grades)) return index;
      }
    }
    for (let index = 0; index < limit; index++) if (!(index + 1 in active.grades)) return index;
    return -1;
  }

  function arm() {
    const active = job;
    if (!active || active.cancel || active.running || !visible()) return;
    if (nextIndex(active) < 0) {
      if (active.final) { active.tools?.close(); active.tools = undefined; }
      return;
    }
    active.cancel = schedule(() => {
      active.cancel = undefined;
      if (job === active && visible()) void work(active);
    }, active.final ? 0 : 180);
  }

  async function work(active) {
    const index = nextIndex(active);
    if (index < 0) return;
    active.running = true;
    const match = active.match, moves = active.moves;
    const current = () => job === active;
    const prepared = [];
    try {
      const tools = active.tools ??= worker();
      const indices = index ? [index, index - 1] : [index];
      for (const offset of indices) {
        if (!active.frames[offset]?.analysis) {
          active.frames[offset] = await tools.run("reviewFrame", {
            variant: match.variant, setup: match.setup, moves: moves.slice(0, offset).map(replayMove)
          });
          if (!current()) return;
        }
      }
      await grade(tools, active.frames, moves, match, () => {},
        { grades: prepared, focus: () => index + 1, indices: [index], parallel: false, isCurrent: current });
      if (!current()) return;
      if (index < active.moves.length - 32) delete active.frames[index - 1];
      // A shallow/unavailable analysis never becomes a fabricated badge.
      const result = prepared[index + 1];
      active.grades[index + 1] = result;
      if (result && (active.final || match.mode === "bot")) active.cache.save(match, active.moves, index + 1, result);
      else if (!result && !active.final) active.retry.add(index);
    } catch {
      if (!current()) return;
      active.tools?.close();
      active.tools = undefined;
      active.grades[index + 1] = undefined;
      if (!active.final) active.retry.add(index);
    } finally {
      if (current()) {
        active.running = false;
        publish(active, index + 1);
        arm();
      }
    }
  }

  function sync(match, outcome, owner, cache) {
    if (!match || match.variant !== "chess" || !["bot", "online", "guidedOnline"].includes(match.mode)) {
      stop();
      return;
    }
    const moves = Object.values(match.state.history ?? {});
    if (outcome?.matchId === match.matchId && outcome.result === "aborted") {
      if (job?.match.matchId === match.matchId) stop();
      cache.remove(match);
      return;
    }
    const previous = job;
    const replaced = !previous || previous.owner !== owner ||
      previous.match.matchId !== match.matchId || previous.match.startedAt !== match.startedAt ||
      previous.moves.length > moves.length || previous.moves.some((move, index) => !sameMove(move, moves[index]));
    if (replaced) {
      stop();
      job = { match, owner, cache, moves, frames: [], grades: cache.load(match, moves), retry: new Set(), focus: -1 };
    }
    const active = job;
    active.match = match;
    active.moves = moves;
    if (match.state.analysis) {
      active.frames[moves.length] = match.state;
      delete active.frames[moves.length - 32];
    }
    if (!active.final && outcome?.matchId === match.matchId && outcome.final !== false &&
        ["win", "loss", "draw"].includes(outcome.result)) {
      active.final = true;
      for (const index of active.retry) delete active.grades[index + 1];
      active.retry.clear();
      // Older online grades are held in memory only until the server confirms
      // game over. Persist them together now; do not expose live review data.
      if (match.mode !== "bot") {
        const entries = Object.entries(active.grades).map(([ply, grade]) => [Number(ply), grade]);
        if (entries.length) active.cache.saveMany(match, moves, entries);
      }
      active.cancel?.();
      active.cancel = undefined;
      publish(active);
    }
    arm();
  }

  return {
    stop, sync, wake: arm,
    forResult(matchId) {
      if (!job?.final || job.match.matchId !== matchId) return;
      const active = job;
      return {
        grades: active.grades,
        summary: () => summary(active),
        focus(ply) {
          if (active !== job) return;
          active.focus = ply;
          arm();
        }
      };
    },
    deleted(records) {
      for (const record of records) {
        if (job?.match.startedAt === record.startedAt && job.match.mode === record.mode &&
            job.match.side === record.side) {
          job.cache.remove(record);
          stop();
        }
      }
    }
  };
}

const listeners = new Set();
export const matchReviewPreparation = createMatchReviewPreparation({
  onChange: (stats, ply) => {
    for (const listen of listeners) listen(stats, ply);
  }
});
export function subscribeMatchReview(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

if (typeof window !== "undefined") {
  let owner, records = [];
  function sync() {
    const scope = accountStorageKey("exalted-review-grades");
    if (scope !== owner) {
      matchReviewPreparation.stop();
      owner = scope;
      records = [];
    }
    matchReviewPreparation.sync(session.match, session.result, scope, matchReviewCache());
  }
  subscribe(kind => {
    if (["state", "result", "leave", "network"].includes(kind)) sync();
    if (kind !== "profile") return;
    const scope = accountStorageKey("exalted-review-grades");
    if (scope !== owner) sync();
    const next = Object.values(session.profile.history ?? {});
    const identity = record => record.startedAt != null ?
      JSON.stringify([record.startedAt, record.mode, record.side]) : record.id;
    const ids = new Set(next.map(identity));
    // Compare confirmed profile snapshots, not a speculative delete click.
    const removed = records.filter(record => !ids.has(identity(record)));
    const cache = matchReviewCache();
    for (const record of removed) cache.remove(record);
    matchReviewPreparation.deleted(removed);
    records = next;
  });
  document.addEventListener("visibilitychange", matchReviewPreparation.wake);
  sync();
  records = Object.values(session.profile.history ?? {});
}
