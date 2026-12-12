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
  mate: options.mate
});
const lines = dialogue => [moveDialogue(dialogue.instruction), moveDialogue(dialogue.reason)];
// The partially covered white piece on f7 is reconstructed as the rook that guards g7.
const screenshot = { b8:"bR", d8:"bR", h8:"bK", a7:"bP", b7:"bP", c7:"bP", f7:"wR", h7:"bP",
  d6:"bB", b4:"bQ", e4:"bP", g4:"wQ", e3:"wP", g3:"wP", h2:"wP", e1:"wR", g1:"wK" };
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
assert.equal(lines(await reason({a1:"wK",h8:"bK",e8:"bR"},"e8","e1",{state:{turn:"b"}}))[1],"Puts the opposing king in check.");
const threat = { a1:"wK",d1:"wQ",d3:"wB",g8:"bK",f8:"bR",h7:"bP",g7:"bP",f7:"bP" };
assert.equal(lines(await reason(threat,"d1","h5"))[1],"Threatens mate on h7.");
const refutedFork = { a1:"wK",f5:"wN",g8:"bK",c8:"bQ",f8:"bB" };
assert.equal((await reason(refutedFork,"f5","e7")).reason.key,"check.attack");
assert.equal((await reason({a1:"wK",h8:"bK",e4:"wP",h7:"bP"},"a1","a2")).reason.key,"fallback.engine");
assert.ok(!(await reason(screenshot,"g4","h6")), "An illegal move has no dialogue");
assert.equal(moveDialogue({ key:"mate.threat",values:{square:"j9"} }),"");
assert.equal(moveDialogue({ key:"develop.defend",values:{} }),"");
assert.equal(moveDialogue({ key:"constructor",values:{} }),"");

const tree = await buildOpeningTree({ run });
let moves=0, fallbacks=0;
for (const line of tree.lines.values()) for (const edge of line.edges) {
  const [title, text] = lines(edge.dialogue);
  assert.ok(title && text, line.id + " " + edge.san);
  assert.doesNotMatch(title + " " + text, /\b(opening|gambit|variation|sicilian|indian|philidor|book)\b/i);
  moves++;
  if (edge.dialogue.reason.key === "fallback.line") fallbacks++;
}
console.log(`Verified Qg7#, legal move wording, draw proof, placeholders, and ${moves} opening cues (${fallbacks} general fallbacks).`);
