import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { bots } from "../game/bot-roster.js";
import { createRuntime } from "../game/luau-runtime.js";

const dispatch = await createRuntime(path => readFile(new URL("../game/" + path, import.meta.url), "utf8"));
const events = async (...args) => Object.values(await dispatch(...args));
assert.equal(bots.length, 15);
assert.equal(new Set(bots.map(bot => bot.id)).size, 15);
for (const [index, bot] of bots.entries()) {
  const user = index + 1;
  const time = 100 + index * 3;
  await events("join", time, user, "Tester");
  const side = index % 2 ? "w" : "b";
  const started = (await events("action", time, user, "bot", { botId: bot.id, side }))
    .find(event => event.user === user && event.kind === "state").data;
  assert.equal(started.side, side);
  assert.equal(started.players[side === "w" ? "b" : "w"], bot.name);
  assert.equal(started.level, bot.rating);
  assert.equal(started.botId, bot.id);
  if (side === "w") await events("action", time, user, "move", { from: "e2", to: "e4" });
  const reply = (await events("tick", time + 1)).find(event => event.user === user && event.kind === "state");
  assert.equal(reply.data.state.turn, side);
  await events("action", time + 1, user, "resign");
  const profile = (await events("action", time + 1, user, "profile")).find(event => event.kind === "profile").data;
  assert.equal(Object.values(profile.history)[0].opp, bot.name);
  const rematch = (await events("action", time + 1, user, "rematch")).find(event => event.kind === "state").data;
  assert.equal(rematch.botId, bot.id);
  assert.equal(rematch.side, side);
  assert.equal(Object.values(rematch.state.history).length, 0);
  await events("action", time + 1, user, "leave");
}
const [opening, afterE4] = Object.values(await dispatch("review", 150, 0, {
  variant: "chess", moves: [{ f: "e2", t: "e4", c: "w" }]
}));
const probe = (botId, state, seed = 2) => dispatch("botPreview", 150, 0, { botId, state, seed, nodes: 3800 });
const english = await probe("mateo", opening);
assert.deepEqual([english.move.from, english.move.to], ["c2", "c4"]);
const french = await probe("joshua", afterE4);
assert.deepEqual([french.move.from, french.move.to], ["e7", "e6"]);
const sicilian = await probe("jaquan", afterE4);
assert.deepEqual([sicilian.move.from, sicilian.move.to], ["c7", "c5"]);
const fixture = { board: { a1: "wK", h8: "bK", h3: "wQ", f3: "wN", f8: "bN", e7: "bB", g7: "bP", d6: "wP" },
  castling: {}, positions: {}, turn: "b", halfmove: 0, fullmove: 12, history: [{ from:"h4",to:"h3",color:"w",captured:"bP" }] };
const hunting = await probe("timmy", fixture);
assert.equal(hunting.details.hunt, true);
assert.deepEqual(await probe("timmy", fixture), hunting);
const withoutQueen = { ...fixture, board: { ...fixture.board, h3: "wR" } };
assert.equal((await probe("timmy", withoutQueen)).details.hunt, false);
console.log("All 15 bots start, move, finish, record their name, and rematch with the same color. Opening and seeded queen-hunt checks passed.");
assert.equal(hunting.details.strength, 200);
assert.equal(hunting.details.reason, "plays by first impression");

const { LuauState } = await import("../game/vendor/luau-web.js");
const vm = await LuauState.createAsync();
try {
  const source = await Promise.all(["rules/standard-chess.luau", "engine/bot-personality.luau"]
    .map(path => readFile(new URL("../game/" + path, import.meta.url), "utf8")));
  await vm.loadstring(`local Chess=(function() ${source[0]} end)()
local Personality=(function() ${source[1]} end)()
local state={board={e1="wK",h1="wR",d2="wQ",h8="bK",a7="bP",h7="bP"},turn="w",
 castling={wK=true},positions={},history={},halfmove=0,fullmove=10}
local profile={id="toxic-bot",rating="Max",white={},black={}}
local settings={book={},families={},random=function() return .5 end}
local proofCalls=0
local best={from="d2",to="d4"}
local function fakeEngine(accept)
 return {choose=function(_,position)
   if position.turn=="w" then return best,{depth=5,score=99995} end
   proofCalls+=1
   return nil,{depth=4,score=accept and -99995 or 80}
  end}
end
local safe,details=Personality.choose(Chess,fakeEngine(true),state,profile,settings)
assert(details.reason=="verified forced-win stunt" and safe.from=="e1")
local refuted,rejected=Personality.choose(Chess,fakeEngine(false),state,profile,settings)
assert(refuted.from==best.from and refuted.to==best.to and rejected.reason=="engine choice" and proofCalls>=2)
`, "Toxic Bot proof gate", true)();
} finally { vm.destroy(); }
console.log("Toxic Bot accepts a forced-win proof and rejects a refutation in a controlled search fixture.");

const knightRun = await dispatch("courseLesson", 190, 0, {
  line: ["Nf3","d5","Ne5","e6","Nd3","c5"], workbench: true
});
const knightFrames = Object.values(knightRun.frames);
const afterThreeKnightMoves = { ...knightFrames.at(-1).state, history: knightFrames.slice(1).map(({ move }, index) => ({
  ...move, color: index % 2 ? "b" : "w"
})) };
for (const seed of [2, 1700]) {
  const { move, details } = await probe("timmy", afterThreeKnightMoves, seed);
  assert.notEqual(move.from, "d3");
  assert.equal(details.depth === 0, seed === 2);
}

const hangingQueen = { board: { g1:"wK", h8:"bK", a1:"wR", a7:"bQ" },
  turn:"w", castling:{}, history:[], halfmove:0, fullmove:12 };
const takeQueen = async botId => {
  let hits = 0;
  for (let index = 0; index < 12; index++) {
    const { move } = await probe(botId, hangingQueen, 41 + index * 1139);
    if (move.from === "a1" && move.to === "a7") hits++;
  }
  return hits;
};
const beginnerHits = await takeQueen("timmy");
const intermediateHits = await takeQueen("diego");
assert.ok(beginnerHits < intermediateHits, `Expected the 200 bot to miss more chances: ${beginnerHits} vs ${intermediateHits}`);

const styleProbe = async (botId, board, expected) => {
  const state = { board, turn: "w", history: [], halfmove: 0, fullmove: 17, castling: {}, positions: {} };
  for (let seed = 21; seed < 11000; seed += 677) {
    const { move, details } = await dispatch("botPreview", 190, 0, { botId, nodes: 4000, seed, state });
    if (details.reason === "plays by first impression") continue;
    assert.equal(move.from + move.to, expected);
    const candidates = Object.values(details.styleCandidates ?? {});
    assert(candidates.every(candidate => candidate.loss >= 0), "Multi-line analysis retains the true best score");
    assert(candidates.some(candidate => candidate.move.from + candidate.move.to === expected && candidate.style > 0));
    return;
  }
  assert.fail(`${botId} never considered the tactical line`);
};
await styleProbe("samantha", {
  g1: "wK", h8: "bK", b5: "wN", f1: "wR", e8: "bQ", a8: "bR", h7: "bP", g2: "wP"
}, "b5c7");
await styleProbe("amara", {
  g1: "wK", g8: "bK", d1: "wQ", d8: "bQ", f8: "bR", f1: "wR", g2: "wP", g7: "bP", a2: "wP", a7: "bP"
}, "d1d8");
await styleProbe("mateo", {
  g1: "wK", g8: "bK", a1: "wR", f8: "bR", b2: "wP", b7: "bP", g2: "wP", g7: "bP", d4: "wP", d5: "bP"
}, "a1a7");
await styleProbe("thiago", {
  g1: "wK", b8: "bK", d1: "wQ", d8: "bQ", f1: "wR", h8: "bR", f3: "wN", f6: "bN",
  b2: "wP", a2: "wP", c3: "wP", f2: "wP", g2: "wP", h2: "wP", a7: "bP", b7: "bP", c7: "bP", g7: "bP", h7: "bP"
}, "a2a4");
const italianStart = [
  { f: "e2", t: "e4", c: "w" }, { f: "e7", t: "e5", c: "b" }, { f: "g1", t: "f3", c: "w" },
  { f: "b8", t: "c6", c: "b" }, { f: "f1", t: "c4", c: "w" }
];
for (const [reply, expected] of [
  [{ f: "g8", t: "f6", c: "b" }, ["f3g5"]],
  [{ f: "f8", t: "c5", c: "b" }, ["b2b4", "d2d3", "c2c3"]]
]) {
  const frames = Object.values(await dispatch("review", 190, 0, { variant: "chess", moves: [...italianStart, reply] }));
  const { move, details } = await probe("luna", frames.at(-1));
  assert(expected.includes(move.from + move.to));
  assert.equal(details.reason, "preferred opening");
}
console.log("Fork, queen trade, seventh-rank rook, opposite-wing pawn advance, and two distinct Italian branches passed.");
