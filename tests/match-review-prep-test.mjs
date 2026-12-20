import assert from "node:assert/strict";
import { createMatchReviewPreparation } from "../ui/match-review-prep.js";
import { createReviewGradeCache, reviewGradeMatchKey } from "../game/review-grade-cache.js";

const data = new Map();
const storage = { getItem: key => data.get(key), setItem: (key, value) => data.set(key, value), removeItem: key => data.delete(key) };
const cache = createReviewGradeCache("test-scope", storage);
const moves = [
  { from: "e2", to: "e4", color: "w" }, { from: "e7", to: "e5", color: "b" },
  { from: "g1", to: "f3", color: "w" }, { from: "b8", to: "c6", color: "b" },
  { from: "f1", to: "b5", color: "w" }, { from: "a7", to: "a6", color: "b" }
];
const game = (mode, matchId, length, line = moves) => ({
  mode, matchId, startedAt: matchId * 1000, variant: "chess", side: "w",
  state: { history: line.slice(0, length) }
});
const result = matchId => ({ matchId, result: "win", final: true });
const scheduled = new Set();
const events = [], calls = [];
let visible = true, block;
const create = () => createMatchReviewPreparation({
  worker: () => ({ run: async (op, input) => {
    assert.equal(op, "reviewFrame");
    return { analysis: {}, offset: input.moves.length };
  }, close() {} }),
  grade: async (_worker, frames, history, match, _progress, { grades, indices }) => {
    const [index] = indices;
    assert.equal(frames[index].offset ?? index, index);
    calls.push([match.matchId, index]);
    if (block) await block;
    grades[index + 1] = { grade: { name: index === 5 ? "Blunder" : "Best Move", color: history[index].color, square: history[index].to } };
  },
  visible: () => visible,
  schedule: run => { scheduled.add(run); return () => scheduled.delete(run); },
  onChange: (stats, ply) => events.push({ stats, ply })
});
async function drain() {
  while (scheduled.size) {
    const [next] = scheduled;
    scheduled.delete(next);
    next();
    await new Promise(resolve => setImmediate(resolve));
  }
}
let prep = create();
prep.sync(game("bot", 1, 3), null, "a", cache);
await drain();
assert.deepEqual(calls, [[1, 0], [1, 1]]);
assert.equal(prep.forResult(1), undefined);
assert.equal(events.length, 0);
assert.equal(cache.load(game("bot", 1, 3), moves).filter(Boolean).length, 2);
prep.stop(); // full browser refresh
prep = create();
prep.sync(game("bot", 1, 4), null, "a", cache);
await drain();
assert.deepEqual(calls.at(-1), [1, 2]);
assert.equal(calls.length, 3, "resume queues only unprepared plies");
const revised = [...moves.slice(0, 2), { from: "d2", to: "d4", color: "w" }, moves[3]];
prep.sync(game("bot", 1, 4, revised), null, "a", cache);
await drain();
assert.equal(cache.load(game("bot", 1, 4, revised), revised)[3].grade.square, "d4", "Teacher undo must not reuse the wrong branch");

visible = false;
prep.sync(game("online", 2, 6), null, "a", cache);
await drain();
assert.equal(calls.length, 4, "no work in nonvisible tabs");
visible = true;
prep.wake();
await drain();
assert.deepEqual(calls.slice(-4), [[2, 0], [2, 1], [2, 2], [2, 3]]);
assert.equal(cache.load(game("online", 2, 6), moves).filter(Boolean).length, 0, "no live online grades in persistent storage");
assert.equal(prep.forResult(2), undefined);
prep.sync(game("online", 2, 6), { ...result(2), final: false }, "a", cache);
assert.equal(events.length, 0, "a provisional outcome cannot release grades");
prep.sync(game("online", 2, 6), result(2), "a", cache);
assert.equal(events.at(-1).stats.graded, 4);
prep.forResult(2).focus(6);
await drain();
assert.deepEqual(calls.slice(-2), [[2, 5], [2, 4]]);
assert.deepEqual(prep.forResult(2).summary(), { matchId: 2, startedAt: 2000, white: { "Best Move": 3 },
  black: { "Best Move": 2, Blunder: 1 }, graded: 6, settled: 6, total: 6 });
assert.equal(cache.load(game("online", 2, 6), moves).filter(Boolean).length, 6);
prep.deleted([{ startedAt: 2000, side: "w", mode: "online" }]);
assert.equal(prep.forResult(2), undefined);
assert.equal(cache.load(game("online", 2, 6), moves).filter(Boolean).length, 0);

let release;
block = new Promise(resolve => { release = resolve; });
const canceled = game("bot", 3, 3);
prep.sync(canceled, null, "a", cache);
const [next] = scheduled;
scheduled.delete(next);
next();
await new Promise(resolve => setImmediate(resolve));
prep.sync(game("bot", 4, 0), null, "a", cache);
release();
await drain();
assert.equal(cache.load(canceled, moves).filter(Boolean).length, 0, "stale search cannot write after a new match");
assert.ok(reviewGradeMatchKey(canceled));
prep.stop();
console.log("Hidden live jobs, lagged online positions, per-side counts, final release, cache reuse, undo, deletion, and stale work passed.");
