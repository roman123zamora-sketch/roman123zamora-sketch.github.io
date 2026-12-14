import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { LuauState } from "../game/vendor/luau-web.js";

const read = path => readFile(new URL("../game/" + path, import.meta.url), "utf8");
const [rules, proof] = await Promise.all([read("rules/standard-chess.luau"), read("challenge-proof.luau")]);
const vm = await LuauState.createAsync();
try {
  await vm.loadstring(`
local Chess=(function() ${rules} end)()
local Challenge=(function() ${proof} end)()
local function position(board,turn)
 local state={board=board,turn=turn or "w",halfmove=0,fullmove=1,castling={},positions={},history={}}
 state.positions[Chess.positionKey(state)]=1
 return state
end
local function run(state,moves,nodes,first)
 return Challenge.mate(Chess,state,{moves=moves,nodes=nodes or 50000,seconds=8,firstMove=first})
end
local mate=position({f6="wK",f7="wQ",h8="bK"})
assert(run(mate,10,50000,"f7g7").status=="shorter")
assert(run(mate,10,1,"f7g7").status=="unresolved")
local multiple=position({f7="wK",e7="wQ",h8="bK",h7="bP"})
local proven=run(multiple,1)
assert(proven.status=="passes" and proven.tree.plies==1)
local checked=0
for _,branch in ipairs(proven.tree.branches) do
 assert(Chess.status(Chess.apply(multiple,branch.move))=="checkmate")
 checked+=1
end
assert(checked>1 and #proven.tree.rejected>0)
local packaged=Challenge.puzzle(Chess,multiple,proven,{id="test",settings={nodes=50000}})
assert(packaged.steps[1].position.status=="checkmate")
assert(#packaged.steps[1].alternatives==checked-1)
for _,branch in ipairs(packaged.steps[1].alternatives) do
 assert(branch.steps[1].position.status=="checkmate")
end
local stalemate=position({f7="wK",g6="wQ",h8="bK"},"b")
assert(run(stalemate,10).status=="fails")

-- The attractive h7 attack can be stopped as soon as Black sees both replies.
local threat=position({a1="wK",d3="wB",d1="wQ",g8="bK",f8="bR",h7="bP",g7="bP",f7="bP"})
local result=run(threat,2,50000,"d1h5")
if result.status=="passes" then
 for _,branch in ipairs(result.tree.branches) do
  assert(branch.move.from~="d1" or branch.move.to~="h5")
 end
else
 assert(result.status=="fails")
end
`, "Challenge verification", true)();
} finally {
  vm.destroy();
}
console.log("Challenge proof distinguishes mate, shorter mate, missed defense, stalemate and search cutoff.");

const { libraryEntries, openLibraryPuzzle, levelEntries, levelLock, challengeLevel, minimumChallengeMoves, puzzleChoice, isLegalPuzzleMove, isRejectedPuzzleMove, puzzleAlternativeRequest } =
  await import("../game/puzzle-library.js");
const originalFetch = globalThis.fetch;
globalThis.fetch = async input => {
  const url = new URL(input);
  url.search = "";
  return new Response(await readFile(url, "utf8"));
};
try {
  assert.equal(minimumChallengeMoves, 5);
  const entries = await libraryEntries();
  const fresh = { libraryProgress: {} };
  const combined = levelEntries(entries, challengeLevel);
  assert.equal(combined.length, 50);
  const verifiedLengths = new Set();
  assert.equal(combined[32].id, "4021292442", "Challenge 33 keeps its position");
  assert.notEqual(combined[27].id, "1771211981", "Challenge 28 was replaced");
  for (const category of ["checkmate", "material"]) {
    const deck = levelEntries(entries, challengeLevel, category);
    assert.equal(levelLock(entries, challengeLevel, fresh, category), false);
    for (const entry of deck) {
      const puzzle = await openLibraryPuzzle(entry);
      assert.ok(puzzle, entry.id + " is playable");
      const material = Object.values(puzzle.origin.board).map(piece => piece[1]).sort().join("");
      assert.notEqual(material, "KKQR", "Challenge excludes bare queen-versus-rook endings");
      assert.ok(puzzle.steps.length >= minimumChallengeMoves);
      const first = puzzle.steps[0];
      const mistake = first.rejected[0] ?? first.legal.find(move => !puzzleChoice(first, move));
      assert.ok(isLegalPuzzleMove(first, mistake));
      if (first.rejected.length) assert.ok(isRejectedPuzzleMove(first, mistake));
      assert.equal(puzzleChoice(first, mistake), undefined);
      if (category === "material") {
        const request = puzzleAlternativeRequest(puzzle, 0, mistake, { mateOnly: true });
        assert.equal(request.origin, puzzle.origin);
        assert.equal(request.mateOnly, true);
      }
      if (!puzzle.exactSolutions || category !== "checkmate") continue;
      assert.equal(puzzle.objective.moves, puzzle.steps.length);
      verifiedLengths.add(puzzle.steps.length);
      assert.ok(puzzle.tags.includes("mixed"));
      assert.ok(puzzle.tactics.ideas.length >= 2);
      assert.ok(puzzle.explanation);
      const file = new URL("../assets/puzzles/" + puzzle.verification.proof, import.meta.url);
      const { tree } = JSON.parse(await readFile(file, "utf8"));
      const verifyPlayback = (steps, node) => {
        const step = steps[0];
        for (const branch of node.branches) {
          const choice = puzzleChoice(step, branch.move);
          assert.ok(choice, "Every verified solver move is playable");
          const line = choice === step ? steps : choice.steps;
          const defender = branch.next;
          if (defender.plies === 0) assert.equal(line[0].position.status, "checkmate");
          else {
            assert.deepEqual(line[0].response, defender.default);
            const reply = defender.branches.find(item =>
              item.move.from === defender.default.from && item.move.to === defender.default.to &&
              item.move.promotion === defender.default.promotion);
            verifyPlayback(line.slice(1), reply.next);
          }
        }
        for (const { move } of node.rejected) {
          assert.equal(puzzleChoice(step, move), undefined);
          assert.ok(isRejectedPuzzleMove(step, move));
        }
      };
      verifyPlayback(puzzle.steps, tree);
    }
  }
  assert.ok([5, 6, 7].every(length => verifiedLengths.has(length)));
} finally {
  globalThis.fetch = originalFetch;
}
console.log("Both Challenge libraries open for a fresh player, and the exact-mate grader matches the saved proof branches.");
