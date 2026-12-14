import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRuntime } from "../game/luau-runtime.js";
import { buildOpeningTree } from "../tabs/opening-tree.js";
import { moveDialogue } from "../ui/move-dialogue.js";

const read = path => readFile(new URL("../game/" + path, import.meta.url), "utf8");
const runtime = await createRuntime(read);
const run = (op, data) => runtime(op, 0, 0, data);
const reason = (board, from, to, options = {}) => run("moveReason", {
  state: { board, turn: "w", halfmove: 0, fullmove: 1, ...options.state },
  move: { from, to, promotion: options.promotion }, deep: true, recommended: true,
  mate: options.mate, debug: true
});
const lines = dialogue => [moveDialogue(dialogue.instruction), moveDialogue(dialogue.reason)];
// The partially covered white piece on f7 is reconstructed as the rook that guards g7.
const screenshot = { b8:"bR", d8:"bR", h8:"bK", a7:"bP", b7:"bP", c7:"bP", f7:"wR", h7:"bP",
  d6:"bB", b4:"bQ", e4:"bP", g4:"wQ", e3:"wP", g3:"wP", h2:"wP", e1:"wR", g1:"wK" };
const savedFrameFallback = await run("moveReason", {
  history: [{ from:"e2", to:"e4" }],
  state: { board: screenshot, turn:"w" },
  move: { from:"g4", to:"g7" },
  deep: true
});
assert.deepEqual(lines(savedFrameFallback), ["Move the queen to g7","Delivers checkmate."]);
const invalidHistoryFallback = await run("moveReason", {
  history: [{ from:"a2", to:"h7" }],
  state: { board: screenshot, turn:"w" },
  move: { from:"g4", to:"g7" }
});
assert.deepEqual(lines(invalidHistoryFallback), lines(savedFrameFallback));
const reconstructed = await run("courseLesson", { board: screenshot, line: [{from:"g4",to:"g7"}], opening: true, guidance: [[]] });
assert.equal(reconstructed.frames[1].san, "Qg7#");
assert.equal(reconstructed.frames[1].state.status, "checkmate");
assert.deepEqual(lines(await reason(screenshot,"g4","g7")), ["Move the queen to g7","Delivers checkmate."]);
assert.deepEqual(lines(await reason({a1:"wK",h8:"bK",b1:"wN",f3:"wN"},"b1","d2")),
  ["Move the b1 knight to d2","Develops and controls e4."]);
assert.equal(lines(await reason({e1:"wK",e8:"bK",a1:"wR",h1:"wR"},"e1","g1",{state:{castling:{wK:true,wQ:true}}}))[0],"Castle kingside");
assert.equal(lines(await reason({e1:"wK",e8:"bK",a1:"wR",h1:"wR"},"e1","c1",{state:{castling:{wK:true,wQ:true}}}))[0],"Castle queenside");
assert.equal(lines(await reason({a1:"wK",h8:"bK",e5:"wP",d5:"bP"},"e5","d6",{state:{ep:"d6"}}))[0],"Capture en passant on d6");
assert.equal(lines(await reason({a1:"wK",h8:"bK",e7:"wP"},"e7","e8",{promotion:"N"}))[0],"Move the pawn to e8 and promote to a knight");
assert.equal(lines(await reason({a2:"wK",c1:"bK",b3:"bQ"},"a2","b3"))[1],"Only move that holds the draw.");
assert.equal(lines(await reason({a1:"wK",h8:"bK",e8:"bR"},"e8","e1",{state:{turn:"b"}}))[0],"Move the rook to e1");
assert.equal(lines(await reason({a1:"wK",h8:"bK",e8:"bR"},"e8","e1",{state:{turn:"b"}}))[1],"");
const threat = { a1:"wK",d1:"wQ",d3:"wB",g8:"bK",f8:"bR",h7:"bP",g7:"bP",f7:"bP" };
assert.equal(lines(await reason(threat,"d1","h5"))[1],"Threatens mate on h7.");
const refutedFork = { a1:"wK",f5:"wN",g8:"bK",c8:"bQ",f8:"bB" };
assert.notEqual((await reason(refutedFork,"f5","e7")).reason?.key,"tactic.kingFork");
assert.equal((await reason({a1:"wK",h8:"bK",e4:"wP",h7:"bP"},"a1","a2")).reason,undefined);
assert.ok(!(await reason(screenshot,"g4","h6")), "An illegal move has no dialogue");
assert.equal(moveDialogue({ key:"mate.threat",values:{square:"j9"} }),"");
assert.equal(moveDialogue({ key:"develop.defend",values:{} }),"");
assert.equal(moveDialogue({ key:"constructor",values:{} }),"");

// The screenshot does not include a saved game ID. The covered pieces
// on e6 and f6 are reconstructed as a black pawn and a white pawn.
const rookEntry = { a8:"bR",g8:"bK",a7:"bP",b7:"bP",f7:"bP",g7:"bP",h7:"bP",
  e6:"bP",f6:"wP",c4:"wP",d4:"bP",e4:"wQ",f4:"wP",h3:"bQ",g2:"wR",f1:"wR",g1:"wK" };
const g6 = await reason(rookEntry,"g7","g6",{state:{turn:"b"}});
assert.deepEqual(lines(g6),["Move the pawn to g6","Keeps the rook out of g7."]);
assert.equal(g6.explanation.selected,"king.deniesRookEntry");
const [{ evidence }] = g6.explanation.candidates;
assert.deepEqual(evidence.alternative,{from:"a7",to:"a6"});
assert.deepEqual(evidence.threat,{from:"g2",to:"g7"});
const replay = line => run("courseLesson",{board:rookEntry,turn:"b",line,opening:true});
assert.equal((await replay(["a6","Rxg7+","Kh8"])).frames[2].state.status,"check");
assert.ok(!(await replay(["g6"])).frames[1].legal.some(move=>move.from==="g2"&&move.to==="g7"));
assert.equal((await replay(["b6","Qxa8#"])).frames[2].state.status,"checkmate");
assert.deepEqual(lines(await reason({a1:"wK",h8:"bK",g7:"bP",f4:"wP"},"g7","g6",{state:{turn:"b"}})),
  ["Move the pawn to g6",""]);

// A pawn advance does not get credit for its incidental passer while it stops mate.
const stopMate = await reason({a1:"wK",h5:"wQ",d3:"wB",g8:"bK",f8:"bR",h7:"bP",g7:"bP",f7:"bP"},"g7","g6",{state:{turn:"b"}});
assert.equal(stopMate.reason.key,"mate.stops");
assert.equal(lines(stopMate)[1],"Stops mate on h7.");
assert.ok(stopMate.explanation.candidates.some(candidate=>candidate.reason.key==="pawn.passed"));
const blockPuzzle = JSON.parse(await readFile(new URL("../assets/puzzles/checkmate/1507624953.json", import.meta.url), "utf8"));
const forcedBlock = await reason(blockPuzzle.origin.board, "c1", "g5", { state: blockPuzzle.origin });
assert.equal(lines(forcedBlock)[1], "Forces a block on g7.");

const forceKing = await reason({a1:"wK",h8:"bK",e8:"bR",b2:"bR"},"e8","e1",{state:{turn:"b"}});
assert.equal(lines(forceKing)[1],"Forces the king to b2.");
assert.equal(forceKing.reason.key,"check.drivesKing");
const recaptured = await reason({a1:"wK",h8:"bK",c4:"wB",g8:"bN",h7:"bR"},"c4","g8");
assert.equal(recaptured.instruction.key,"move.capture");
assert.equal(recaptured.reason.key,"capture.offersTrade");
assert.equal(lines(recaptured)[1],"Trades your bishop for their knight if they recapture.");
const development = await run("courseLesson",{line:["e4","e5","Nc3"],opening:true,guidance:[[],[],["e4"]]});
assert.equal(development.frames[3].dialogue.reason.key,"develop.defend");

// Screenshot: e5 attacks the f6 knight. On e4, Nxe4 can be met by dxe4.
const knightEscape = await run("courseLesson", {
  line:["e4","c6","d4","d5","Nc3","Nf6","e5","Ne4","Nxe4","dxe4"],
  opening:true, workbench:true, guidance:Array.from({length:10},()=>[])
});
const knightFrame=knightEscape.frames[7];
const knightReason=await reason(knightFrame.state.board,"f6","e4",{state:knightFrame.state});
for (const dialogue of [knightEscape.frames[8].dialogue,knightReason]) {
  assert.equal(dialogue.reason.key,"piece.evadesPawnWithSupport");
  assert.deepEqual(lines(dialogue),["Move the knight to e4","Dodges the pawn attack and lands under pawn protection."]);
}

const tree = await buildOpeningTree({ run });
let moves=0, instructionOnly=0;
for (const line of tree.lines.values()) for (const edge of line.edges) {
  const [title, text] = lines(edge.dialogue);
  assert.ok(title, line.id + " " + edge.san);
  assert.doesNotMatch(title + " " + text, /\b(opening|gambit|variation|sicilian|indian|philidor|book)\b/i);
  moves++;
  if (!text) instructionOnly++;
}
console.log(`Verified Qg7#, legal move wording, draw proof, placeholders, and ${moves} opening cues (${instructionOnly} instruction-only).`);
