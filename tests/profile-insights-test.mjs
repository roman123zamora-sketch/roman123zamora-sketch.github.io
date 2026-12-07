import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRuntime } from "../game/luau-runtime.js";
import { categoryShares, mistakeRecords, profileInsights, strongDecision } from "../game/profile-insights.js";
import { practiceRecommendations, practiceTopics } from "../tabs/practice-recommendations.js";

const call = await createRuntime(path => readFile(new URL("../game/" + path, import.meta.url), "utf8"));
const review = async (board, move) => {
  const state = { board, turn: "w", fullmove: 1, halfmove: 0, analysis: { castling: {}, positions: {} } };
  const report = await call("reviewMove", 0, 0, { state, move, classification: true, practice: true, deep: true, refine: true });
  return { state, report, move };
};

const fork = await review({ a1:"wK", d4:"wN", h6:"bK", d6:"bQ", a7:"bP" }, { from:"d4", to:"f5" });
const foundFork = strongDecision(fork.report, fork.state, fork.move, false);
assert.equal(foundFork?.motif, "Knight fork");
assert.equal(strongDecision(fork.report, fork.state, fork.move, true), undefined);
assert.equal(strongDecision({ ...fork.report, materialError: {points: 320} }, fork.state, fork.move, false), undefined);
const draw = await review({ d4:"wK", d5:"bQ", h8:"bK" }, { from:"d4", to:"d5" });
assert.equal(strongDecision(draw.report, draw.state, draw.move, false)?.skill, "endgames");
const mistake = (id, skill, extra = {}) => ({ id, ply: 4, verified: true, skill, severity: .16, ...extra });
const reviews = {
  bot: { status:"ready", date:2, game:{side:"w",startedAt:1}, exercises:[mistake("one", "safety")], strengths:[{...foundFork,ply:2}] },
  alias: { status:"ready", date:1, game:{side:"w",startedAt:1}, exercises:[mistake("old","pawn")] },
  human: { status:"ready", date:3, game:{side:"b",startedAt:2}, exercises:[mistake("two","tactics",{labels:["Knight fork"]})] }
};
const summary = profileInsights(reviews);
assert.equal(summary.games, 2);
assert.equal(summary.strengths.length, 1);
assert.equal(mistakeRecords(reviews, {one:true}).length, 1);
assert.deepEqual(summary.weaknesses.slice(0,2).map(row=>[row.key,row.percent]), [["safety",50],["tactics",50]]);
assert.deepEqual(categoryShares(["safety","tactics","king"].map(skill=>({skill}))).slice(0,3).map(row=>row.percent), [34,33,33]);
assert.equal(profileInsights({}).games, 0);
assert.deepEqual(profileInsights({ only: { status:"empty" } }).weaknesses, []);
assert.ok(practiceTopics.size >= 50);
const recs = practiceRecommendations([
  ...summary.mistakes,
  mistake("mate","king",{game:"another",labels:["Back-rank mate allowed"]}),
  mistake("trade","trades",{game:"trade",state:{board:{d4:"wQ",d5:"bQ",a2:"wP",h8:"bK",a1:"wK",h7:"bP"}},original:{from:"d4",to:"d5"}})
], summary.strengths);
const specific = lesson => practiceRecommendations([lesson], []);
assert.match(specific(summary.mistakes[1])[0].href,/practice-forks\/knight-fork$/);
assert.match(specific(mistake("trade","trades",{state:{board:{d4:"wQ",d5:"bQ",a2:"wP",h8:"bK",a1:"wK",h7:"bP"}},original:{from:"d4",to:"d5"}}))[0].href,/practice-queen-endings\/queen-trade$/);
assert.match(specific(mistake("mate","king",{labels:["Back-rank mate allowed"]}))[0].href,/give-the-king-room$/);
assert.equal(recs.length,3);
const advanced = practiceRecommendations([summary.mistakes[1]], [{...foundFork,game:"1"},{...foundFork,game:"2"}],
  {"practice-forks":["knight-fork"]});
assert.doesNotMatch(advanced[0].href,/\/knight-fork$/);
console.log("Engine-evidenced fork and draw, excluded book and material errors, deduplication, exact rounding, and stable Learn links passed.");

const defensive = practiceTopics.get("practice-back-rank").lesson.exercises.find(item => item.id === "give-the-king-room");
const replay = async line => Object.values((await call("review", 0, 0, { variant:"chess", setup:defensive.setup,
  moves:line.map(([f,t])=>({f,t})) }))).at(-1);
assert.equal((await replay([["g1","h1"],["a8","a1"]])).status, "checkmate");
for (const [from,to] of [["g2","g3"],["g2","g4"],["h2","h3"],["h2","h4"]]) {
  assert.equal((await replay([[from,to],["a8","a1"]])).status, "check");
}
console.log("Back-rank defense fixture verified with four escape-square alternatives.");
