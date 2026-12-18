import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRuntime } from "../game/luau-runtime.js";
import { parsePgn } from "../game/game-notation.js";
import { describeGrade, prepareReviewGrades } from "../ui/move-classification.js";

// Ne7+ offers the knight, but Qxe7 is a trap. Qc4+ is objectively better
// and does not offer the same sort of sacrifice.
const pgn = '[SetUp "1"]\n[FEN "2Nq1nk1/8/5Pp1/8/Q7/8/8/4K3 w - - 0 20"]\n\n20. Ne7+ *';
const run = await createRuntime(path => readFile(new URL("../game/" + path, import.meta.url), "utf8"));
const call = (op, data) => run(op, 0, 0, data);
try {
  const { setup } = parsePgn(pgn);
  const move = { from: "c8", to: "e7", color: "w" };
  const best = { from: "a4", to: "c4" };
  const positions = await call("review", { variant: "chess", setup, moves: [{ f: "c8", t: "e7", c: "w" }] });
  const [state] = positions;
  assert.equal(positions[1].san, "Ne7+");
  const proof = await call("trickyMove", { state, move, best });
  assert.equal(proof?.kind, "sacrifice");
  assert.deepEqual([proof.adequate, proof.total], [1, 4]);
  assert.deepEqual([proof.temptation.from, proof.temptation.to], ["d8", "e7"]);
  assert.equal(await call("trickyMove", { state, move, best: move }), null);
  assert.equal(await call("trickyMove", { state, move, best: { from: "c8", to: "d6" } }), null,
    "Do not award Tricky if the comparison move offers the same sort of sacrifice.");
  assert.equal(await call("trickyMove", { state, move: { from: "c8", to: "c6" }, best }), null);
  const grades = await prepareReviewGrades({ run: call }, positions, [move], { variant: "chess" });
  const grade = grades[1];
  assert.equal(grade?.grade.name, "Tricky");
  assert.equal(grade.grade.square, "e7");
  assert.equal(grade.baseGrade, "Inaccuracy");
  assert.match(describeGrade("Tricky", grade.odds), /Inaccuracy.*sacrifice.*1 of 4 legal replies/);
  const fork = await call("trickyMove", {
    state: { board: { f7: "bK", d4: "wK", g5: "wQ", c7: "wB", a8: "bQ", e4: "wP", h7: "bP", d6: "bP" },
      turn: "w", halfmove: 0, fullmove: 20, analysis: { castling: {}, positions: {} } },
    move: { from: "g5", to: "d5" }, best: { from: "g5", to: "f4" }
  });
  assert.equal(fork.kind, "fork");
  assert.deepEqual([fork.adequate, fork.total, fork.punish.to], [1, 7, "a8"]);
  const mate = await call("trickyMove", {
    state: { board: { h4: "wP", d6: "wN", g3: "wP", h3: "wK", f5: "bP", c2: "wP", g6: "bP", f2: "bQ",
      e5: "bP", d4: "bP", e8: "wR", b3: "wP", c4: "wN", d3: "wP", f8: "bB", g8: "bK" },
      turn: "b", halfmove: 2, fullmove: 37, analysis: { castling: {}, positions: {} } },
    move: { from: "f2", to: "g1" }, best: { from: "g8", to: "h8" }
  });
  assert.equal(mate.kind, "mate");
  assert.deepEqual([mate.adequate, mate.total], [2, 25]);
  console.log("Tricky verifies sacrifices, forks, and mate threats; rejects same-threat and illegal moves.");

} finally { run.close(); }
