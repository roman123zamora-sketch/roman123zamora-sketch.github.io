import assert from "node:assert/strict";
import { createReviewGradeCache, reviewGradeMatchKey } from "../game/review-grade-cache.js";

class Storage {
  data = new Map();
  getItem(key) { return this.data.get(key) ?? null; }
  setItem(key, value) { this.data.set(key, value); }
  removeItem(key) { this.data.delete(key); }
}
const storage = new Storage();
const cache = createReviewGradeCache("test:roman", storage);
const reload = () => createReviewGradeCache("test:roman", storage);
const match = { variant: "chess", mode: "bot", side: "w", startedAt: 123.45, matchId: "live" };
const record = { v: "chess", mode: "bot", side: "w", startedAt: "123.45", id: "saved" };
const moves = [{ from: "e2", to: "e4", color: "w" }, { from: "e7", to: "e5", color: "b" }, { from: "g1", to: "f3", color: "w" }];
const recorded = moves.map(({ from: f, to: t, color: c }) => ({ f, t, c }));
const g = (move, name = "Best Move") => ({
  grade: { name, square: move.to, color: move.color },
  played: move,
  best: move,
  bestEval: { kind: "cp", value: 13 },
  playedEval: { kind: "cp", value: 13 },
  odds: { best: { expected: .51 }, played: { expected: .51 } }
});
const [first, second, third] = moves.map(move => g(move));
assert.equal(reviewGradeMatchKey(match), reviewGradeMatchKey(record));
assert.notEqual(reviewGradeMatchKey(match), reviewGradeMatchKey({ ...match, side: "b" }));
assert.notEqual(reviewGradeMatchKey(match), reviewGradeMatchKey({ ...match, mode: "online" }));
assert.equal(reviewGradeMatchKey({ ...match, variant: "four" }), null);
assert.equal(reviewGradeMatchKey({ ...match, setup: { turn: "w", board: { a1: "wK", h8: "bK" } } }),
  reviewGradeMatchKey({ ...record, setup: { board: { h8: "bK", a1: "wK" }, turn: "w" } }));
assert.notEqual(reviewGradeMatchKey(match), reviewGradeMatchKey({ ...match, setup: { turn: "b" } }));
assert.equal(cache.save(match, moves, 0, first), false);
assert.equal(cache.save(match, moves, 1, { ...first, confidence: "provisional" }), false);
assert.equal(cache.save(match, moves, 1, { ...first, odds: { provisional: true } }), false);
assert.equal(cache.save(match, moves, 1, { ...first, grade: { ...first.grade, name: "Unknown" } }), false);
assert.equal(cache.save(match, moves, 1, { ...first, odds: { materialError: {} } }), false);
assert.equal(cache.save(match, moves, 1, second), false);
assert.equal(cache.save(match, moves, 3, third), true);
assert.equal(cache.save(match, moves, 1, first), true);
assert.deepEqual(reload().load(record, recorded)[1], first);
assert.deepEqual(reload().load(record, recorded)[3], third);
assert.equal(2 in reload().load(record, recorded), false);
assert.deepEqual(createReviewGradeCache("test:other-user", storage).load(record, recorded), []);
assert.deepEqual(cache.load({ ...match, startedAt: 123.46 }, recorded), []);
assert.equal(cache.save(match, moves.slice(0, 2), 2, second), true);
assert.deepEqual(reload().load(record, recorded)[3], third); // a shorter in-flight snapshot can't erase ply 3
const variation = [moves[0], { from: "c7", to: "c5", color: "b" }, moves[2]];
assert.deepEqual(cache.load(match, variation)[1], first);
assert.equal(cache.load(match, variation)[3], undefined); // same final move, different prefix
assert.equal(cache.save(match, variation, 2, g(variation[1], "Good")), true);
assert.equal(cache.load(match, moves)[2], undefined);
assert.equal(cache.load(match, variation)[3], undefined);
assert.equal(cache.load(match, variation)[2].grade.name, "Good");

const promoted = [{ from: "a7", to: "a8", promotion: "Q", color: "w" }];
const promoteMatch = { ...match, startedAt: 300 };
assert.equal(cache.save(promoteMatch, promoted, 1, g(promoted[0], "Brilliant")), true);
assert.equal(cache.load(promoteMatch, [{ f: "a7", t: "a8", p: "q", c: "w" }])[1].grade.name, "Brilliant");
assert.equal(cache.load(promoteMatch, [{ f: "a7", t: "a8", p: "N", c: "w" }])[1], undefined);

reload().remove(record);
assert.deepEqual(cache.load(match, variation), []);
assert.equal(cache.save(match, moves, 1, first), false); // pre-deletion worker in a different instance
assert.equal(reload().save(match, moves, 1, first), false); // refresh
const online = { ...match, mode: "online" };
assert.equal(cache.save(online, moves, 1, first), true);
cache.clear("bot");
assert.deepEqual(cache.load(promoteMatch, promoted), []);
assert.equal(cache.load(online, moves)[1].grade.name, "Best Move");
cache.prune([online]);
assert.ok(cache.load(online, moves)[1]);
cache.prune([]);
assert.equal(cache.save(online, moves, 1, first), false);

const bounded = new Storage();
const recent = createReviewGradeCache("test:bounded", bounded);
for (let startedAt = 1; startedAt <= 37; startedAt++)
  assert.equal(recent.save({ ...match, startedAt }, moves, 1, first), true);
assert.equal(bounded.data.size, 33); // 32 per-game records and one index
assert.deepEqual(recent.load({ ...match, startedAt: 1 }, moves), []);
assert.deepEqual(recent.load({ ...match, startedAt: 37 }, moves)[1], first);
const index = [...bounded.data.keys()].find(key => key.endsWith(":index"));
const previousVersion = JSON.parse(bounded.getItem(index));
previousVersion.version--;
bounded.setItem(index, JSON.stringify(previousVersion));
assert.deepEqual(recent.load({ ...match, startedAt: 37 }, moves), []);
assert.equal(bounded.data.size, 1);
bounded.setItem(index, "{invalid json");
assert.deepEqual(recent.load({ ...match, startedAt: 37 }, moves), []);

const denied = createReviewGradeCache("test:denied", {
  getItem() { throw new Error("disabled"); },
  setItem() { throw new Error("disabled"); },
  removeItem() { throw new Error("disabled"); }
});
assert.equal(denied.save(match, moves, 1, first), false);
assert.deepEqual(denied.load(match, moves), []);
denied.remove(match);
assert.equal(denied.save(match, moves, 1, first), false);
console.log("Review grade cache tests passed.");
