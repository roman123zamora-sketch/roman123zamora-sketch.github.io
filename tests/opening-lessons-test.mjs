import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRuntime } from "../game/luau-runtime.js";
import { openingBook } from "../game/opening-book.js";
import { buildOpeningTree, moveKey } from "../tabs/opening-tree.js";
import { openingFamilies } from "../tabs/opening-lines.js";

const runtime = await createRuntime(path => readFile(new URL("../game/" + path, import.meta.url), "utf8"));
const tools = { run: (operation, data) => runtime(operation, 0, 1, data) };
const { lines, positions } = await buildOpeningTree(tools);
assert.equal(openingFamilies.length, 10);
assert.equal(lines.size, 50);
for (const line of lines.values()) {
  assert.equal(line.frames.length, line.edges.length + 1);
  assert(line.jump < line.edges.length);
  for (const [index, edge] of line.edges.entries()) {
    assert(edge.instruction && edge.reason && edge.san);
    const matching = Object.values(line.frames[index].legal).find(move => moveKey(edge.move) === moveKey(move));
    assert(matching);
    assert.equal(edge.san, line.frames[index + 1].san);
  }
  for (const [ply, label] of Object.entries(line.recognition)) {
    assert.equal(positions.get(line.frames[ply].key).recognition.label, label);
  }
}
assert.deepEqual(openingBook, new Map([...positions].filter(([, node]) => node.edges.size)
  .map(([key, node]) => [key, [...node.edges.keys()].sort()])));
for (const family of openingFamilies.slice(5)) {
  assert.equal(family.lines.length, 5);
  for (const lesson of family.lines) {
    assert.deepEqual(lines.get(lesson.id).edges.map(edge => edge.san), lesson.edges.map(edge => edge.san));
  }
}
const at = (id, ply) => positions.get(lines.get(id).frames[ply].key);
assert.deepEqual([...at("italian-main", 4).edges.values()].map(edge => edge.san).sort(), ["Bb5", "Bc4"]);
assert.equal(at("knight-attack", 6).recognition.label, "Italian Game → Two Knights Defense");
assert.equal(at("knight-attack", 7).recognition.label, "Two Knights Defense → Knight Attack");
assert.equal(at("chigorin", 10).recognition.label, "Ruy Lopez → Closed Variation");
assert.equal(at("chigorin", 18).recognition.label, "Closed Ruy Lopez → Chigorin Defense");
const sicilian = at("najdorf", 9);
assert.equal(sicilian.recognition.label, "Open Sicilian");
assert.deepEqual([...sicilian.edges.values()].map(edge => edge.san).sort(), ["Nc6", "a6", "g6"]);
assert.equal(at("dragon", 14).recognition.label, "Dragon → Yugoslav Attack");
assert.equal(at("milner-barry", 11).recognition.label, "French Advance → Milner–Barry Gambit");
assert.equal(at("milner-barry", 15).recognition.label, "Milner–Barry Gambit → Main Line");
const transposed = await tools.run("courseLesson", {
  opening: true, line: "e4 c5 Nc3 Nc6 Nf3 d6 d4 cxd4 Nxd4 Nf6".split(" ")
});
assert.equal(positions.get(Object.values(transposed.frames).at(-1).key).recognition.label, "Sicilian Defense → Classical Sicilian");
assert(lines.get("pianissimo").edges.some(edge => edge.san === "Nbd2"));
assert(lines.get("tarrasch").edges.some(edge => edge.san === "Ngf3"));
assert(lines.get("classical-italian").edges.some(edge => edge.san === "Bb4+"));
assert(lines.get("najdorf").edges.some(edge => edge.san === "O-O-O"));
// B18 and D01 in the Lichess opening database reach the same positions
// as these lessons through a different move order.
for (const [id, canonical, label] of [
  ["caro-classical", "e4 c6 d4 d5 Nd2 dxe4 Nxe4 Bf5", "Caro–Kann Defense → Classical Variation"],
  ["london-jobava", "d4 d5 Nc3 Nf6 Bf4", "London System → Jobava London"]
]) {
  const moves = canonical.split(" ");
  const reference = await tools.run("courseLesson", { opening: true, line: moves });
  const key = Object.values(reference.frames).at(-1).key;
  assert.equal(lines.get(id).frames[moves.length].key, key);
  assert.equal(positions.get(key).recognition.label, label);
}
assert.equal(lines.get("italian-main").edges[2].instruction, "Move your knight to f3.");
assert.equal(at("nimzo-kasparov", 7).recognition.label, "Nimzo-Indian Defense → Three Knights Variation");
assert.equal(at("english-bremen", 6).recognition.label, "Carls–Bremen System → Reversed Dragon");

const castleBoard = { e1: "wK", h1: "wR", a8: "bK" };
const withRights = await tools.run("courseLesson", { opening: true, board: castleBoard, castling: { wK: true } });
const withoutRights = await tools.run("courseLesson", { opening: true, board: castleBoard });
assert.notEqual(withRights.frames[0].key, withoutRights.frames[0].key);
const epBoard = { a1: "wK", h8: "bK", e5: "wP", d5: "bP" };
const withEp = await tools.run("courseLesson", { opening: true, board: epBoard, ep: "d6" });
const withoutEp = await tools.run("courseLesson", { opening: true, board: epBoard });
assert.notEqual(withEp.frames[0].key, withoutEp.frames[0].key);
console.log("Ten main lessons, all 40 variations, every recognition point, shared branches, and a transposition passed.");
