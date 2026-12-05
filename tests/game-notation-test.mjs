import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { parsePgn, normalizeRecordedMoves } from "../game/game-notation.js";
import { createRuntime } from "../game/luau-runtime.js";

const runtime = await createRuntime(path => readFile(new URL("../game/" + path, import.meta.url), "utf8"));
const run = (op, input) => runtime(op, 0, 0, input);
async function replay(text) {
  const { setup, line } = parsePgn(text);
  const result = await run("courseLesson", { ...setup, opening: true, workbench: true, line });
  return Object.values(result.frames);
}

const main = await replay("1. e4 a6 2. e5 d5 3. exd6 (3. Nf3) cxd6 *");
assert.deepEqual(main.slice(1).map(frame => frame.san), ["e4", "a6", "e5", "d5", "exd6", "cxd6"]);
const mate = await replay("1. f3 e5 2. g4 Qh4# 0-1");
assert.equal(mate.at(-1).state.status, "checkmate");
const castles = await replay('[FEN "r3k2r/8/8/8/8/8/8/R3K2R w KQkq - 0 17"] 17. O-O O-O-O');
assert.deepEqual(castles.slice(1).map(frame => frame.san), ["O-O", "O-O-O"]);
const promotion = await replay('[FEN "4r3/3P2k1/8/8/8/8/8/4K3 w - - 0 17"] 17. dxe8=N+');
assert.equal(promotion.at(-1).san, "dxe8=N+");
const pinned = await replay('[FEN "k3r3/8/8/8/8/8/2N1N3/4K3 w - - 0 1"] 1. Nd4');
assert.equal(pinned.at(-1).san, "Nd4");
for (const [fen, san] of [
  ["7k/8/8/8/8/8/8/KN3N2 w - - 0 1", "Nbd2"],
  ["7k/8/8/8/8/4R3/8/K3R3 w - - 0 1", "R1e2"],
  ["1k6/8/8/8/4Q2Q/K7/8/7Q w - - 0 1", "Qh4e1"]
]) {
  const frames = await replay(`[FEN "${fen}"] 1. ${san}`);
  assert.equal(frames.at(-1).san, san);
}
const converted = normalizeRecordedMoves(["e2e4", "e7e5", "g1f3"]);
const positions = Object.values(await run("review", { variant: "chess", moves: converted }));
assert.deepEqual(positions.slice(1).map(frame => frame.san), ["e4", "e5", "Nf3"]);
const setup = parsePgn('[FEN "k7/8/8/8/8/8/4n3/4K3 b - - 0 17"] 17... Ng3').setup;
const black = Object.values(await run("review", { variant: "chess", setup, moves: normalizeRecordedMoves(["e2g3"]) }));
assert.equal(black[0].fullmove, 17);
assert.equal(black[1].san, "Ng3");

console.log("SAN verified for mate, castling, en passant, underpromotion, disambiguation and legacy replay.");
