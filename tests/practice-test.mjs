import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRuntime } from "../game/luau-runtime.js";
import { classifyMove, hasLiveCoaching, winningOdds } from "../game/winning-odds.js";

const cp = value => ({ kind: "cp", value });
const white = { side: "w" };
const black = { side: "b" };
assert(winningOdds(cp(80), white).win > winningOdds(cp(0), white).win);
assert(winningOdds(cp(80), black).win < winningOdds(cp(0), black).win);
assert.equal(winningOdds({ kind: "draw" }).expected, .5);
const probability = winningOdds(cp(0), { rating: 1700, opponent: 1500 });
assert(Math.abs(probability.expected - .76) < .02);
assert(Math.abs(probability.win + probability.draw + probability.loss - 1) < 1e-12);
assert.equal(classifyMove(cp(2400), cp(1400), white), "Excellent");
assert.equal(classifyMove(cp(0), cp(-300), white), "Blunder");
assert.equal(classifyMove(cp(0), cp(0), white, { best: true }), "Best Move");
assert(!hasLiveCoaching({ variant: "chess", mode: "bot" }));
assert(!hasLiveCoaching({ variant: "four", mode: "fourBot", botMode: "guided" }));
assert(hasLiveCoaching({ variant: "chess", mode: "bot", botMode: "guided" }));

const run = await createRuntime(path => readFile(new URL("../game/" + path, import.meta.url), "utf8"), { cooperativeSearch: true });
const cmd = (op, payload) => run(op, 1, 1, payload);
const state = (board, turn = "w") => ({ board, turn, fullmove: 4, halfmove: 0, analysis: { castling: {}, positions: {} } });
const pin = state({ a1: "wK", c4: "wB", f7: "bN", g8: "bK" }, "b");
const pinnedMoves = Object.values(await cmd("practicePosition", { state: pin }));
assert(pinnedMoves.length > 0 && pinnedMoves.every(move => move.from !== "f7"));
const mate = state({ f6: "wK", f7: "wQ", h8: "bK" });
const wrong = { from: "f7", to: "e7" };
const reviewed = await cmd("reviewMove", { state: mate, move: wrong, deep: true });
assert.equal(reviewed.skill, "mate");
const solution = await cmd("practiceMove", { state: mate, move: reviewed.best, skill: "mate" });
assert.equal(solution.state.status, "checkmate");
const promotion = state({ a1: "wK", h8: "bK", a7: "wP" });
const options = Object.values(await cmd("practicePosition", { state: promotion }));
assert.equal(options.filter(move => move.from === "a7" && move.to === "a8").length, 4);
assert((await cmd("practiceKey", { state: mate, skill: "mate" })));
await run("join", 1, 1, "Test");
let events = await run("action", 2, 1, "resumeBot", {
  startedAt: 0, rating: 200, botMode: "guided", moves: [{ from: "e2", to: "e4" }]
});
const match = Object.values(events).find(event => event.kind === "state").data;
assert.equal(match.botMode, "guided");
assert.equal(match.state.board.e4, "wP");
assert.equal(match.state.turn, "b");
console.log("Winning odds, analysis gates, pinned practice moves, mate grading, promotion, and guided restoration passed.");

await run("action", 3, 1, "leave");
const line = ["e2e4", "e7e5", "f1c4", "b8c6", "d1h5", "g8f6"]
  .map(code => ({ from: code.slice(0, 2), to: code.slice(2) }));
events = await run("action", 4, 1, "resumeBot", { rating: 200, botMode: "guided", offerRetries: true, moves: line });
const live = Object.values(events).find(event => event.kind === "state").data;
events = await run("action", 5, 1, "move", { from: "a2", to: "a3", matchId: live.matchId, revision: live.revision });
const offer = Object.values(events).filter(event => event.kind === "state").at(-1).data;
assert.equal(offer.retry.skill, "mate");
events = await run("tick", 10, 1);
assert(!Object.values(events).some(event => event.kind === "state"));
events = await run("action", 11, 1, "retryDecision", { matchId: live.matchId, revision: offer.revision, retry: true });
const restored = Object.values(events).filter(event => event.kind === "state").at(-1).data;
assert.equal(restored.state.board.a2, "wP");
assert.equal(restored.state.turn, "w");
assert.equal(Object.values(restored.state.history).length, line.length);
events = await run("action", 12, 1, "retryDecision", { matchId: live.matchId, revision: offer.revision, retry: false });
assert(!Object.values(events).some(event => event.kind === "state"));
console.log("Guided retry holds the bot, restores and versions the previous position, and discards duplicate decisions.");

const demonstration = await cmd("practiceMove", {
  state: state({ a1: "wK", h8: "bK", e2: "wP", d7: "bP" }),
  move: { from: "e2", to: "e4" },
  reply: { from: "d7", to: "d5" },
  demonstrate: true
});
assert.equal(demonstration.state.turn, "b");
assert.equal(demonstration.state.board.d7, "bP");
assert.equal(demonstration.replyState.turn, "w");
assert.equal(demonstration.replyState.board.d5, "bP");
const terminal = state({ a1: "wK", h8: "bK" });
assert.equal(await cmd("practiceMove", { state: terminal, move: { from: "a1", to: "a2" }, demonstrate: true }), null);
console.log("Solution playback shows the two legal plies and blocks moves in a drawn exercise.");

const fork = state({ a1: "wK", d4: "wN", h6: "bK", d6: "bQ", a7: "bP" });
const tactic = await cmd("reviewMove", { state: fork, move: { from: "d4", to: "b3" }, deep: true });
assert.equal(tactic.skill, "tactics");
assert(tactic.tacticGain >= 250);
const sequence = await cmd("practiceMove", {
  state: fork, move: tactic.best, reply: tactic.bestReply, follow: tactic.bestFollow, demonstrate: true
});
assert.equal(sequence.followState.board.d6, "wN");
const scored = await cmd("practiceMove", { state: fork, move: tactic.best, skill: "tactics" });
assert(scored.report.playedTacticGain >= 250);
assert.equal(scored.report.playedTacticFollow.to, "d6");
assert.equal(scored.followState.board.d6, "wN");

const check = state({ e1: "wK", e8: "bR", h8: "bK", c2: "wQ", d2: "wB" });
const defense = await cmd("reviewMove", { state: check, move: { from: "d2", to: "e3" }, deep: true });
assert.equal(defense.skill, "defense");
assert(defense.playedGain <= -300);
console.log("A quiet opportunity is demonstrated through its tactical follow-up, and material-losing answers to check are classified separately.");

const multipleMates = state({ f6: "wK", f7: "wQ", g1: "wR", h8: "bK" });
const guidedMate = await cmd("reviewMove", {
  state: multipleMates, move: { from: "f6", to: "g6" }, deep: true, practice: true
});
assert.equal(guidedMate.skill, "mate");
assert(guidedMate.alternatives.length > 1);
for (const move of guidedMate.alternatives) {
  const answer = await cmd("practiceMove", { state: multipleMates, move, skill: "mate" });
  assert.equal(answer.state.status, "checkmate");
}

const hanging = state({ a1: "wK", h8: "bK", h5: "wQ", g6: "bP", a2: "wP", b7: "bP" });
const lapse = await cmd("reviewMove", {
  state: hanging, move: { from: "a2", to: "a3" }, deep: true, practice: true
});
assert.equal(lapse.skill, "safety");
assert.equal(lapse.threat, "h5");
assert(lapse.alternatives.length > 0);

const harmless = state({ a1: "wK", h8: "bK", b3: "wB", a2: "wP", h7: "bP" });
const quiet = await cmd("reviewMove", {
  state: harmless, move: { from: "a2", to: "a3" }, deep: true, practice: true
});
assert.equal(quiet?.skill, undefined);
const auditedDefense = await cmd("reviewMove", {
  state: check, move: { from: "d2", to: "e3" }, deep: true, practice: true
});
assert.equal(auditedDefense.skill, "defense");
assert(auditedDefense.alternatives.length > 0);
console.log("Every mating alternative, a hanging queen, a harmless loose bishop, and an avoidable loss in check passed.");

const looseBishop = state({ a1: "wK", h8: "bK", e6: "bN", g2: "wR", h5: "wB", a2: "wP", b7: "bP", g7: "bP" });
const loose = await cmd("reviewMove", {
  state: looseBishop, move: { from: "a2", to: "a3" }, deep: true, practice: true
});
assert.equal(loose.skill, "loose");
assert.equal(loose.threat, "h5");
assert.equal(loose.avoid, true);
const verifiedFork = await cmd("reviewMove", {
  state: fork, move: { from: "d4", to: "b3" }, deep: true, practice: true
});
assert.equal(verifiedFork.skill, "tactics");
assert.equal(verifiedFork.motif, "Knight fork");
assert(verifiedFork.alternatives.length > 0);
console.log("Delayed material loss and a demonstrated knight fork passed.");

const forcedReply = state({ a1: "wK", a8: "bR", c3: "bK" });
const forcedMoves = Object.values(await cmd("practicePosition", { state: forcedReply }));
assert.equal(forcedMoves.length, 1);
const forced = await cmd("reviewMove", { state: forcedReply, move: forcedMoves[0], deep: true, practice: true });
assert.equal(forced.forced, true);
assert.equal(forced.skill, undefined);
const stalemate = state({ h8: "bK", f7: "wQ", f6: "wK" }, "b");
assert.equal(await cmd("reviewMove", { state: stalemate, move: { from: "h8", to: "g8" }, practice: true }), null);
console.log("Forced replies and stalemate do not generate retries.");
