// Optional differential test: install chess==1.11.2 for Python, then run
// node scripts/check-standard-rules-oracle.mjs [seed]
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { readFile } from "node:fs/promises";
import { LuauState } from "../game/vendor/luau-web.js";
const seed = process.argv[2] ?? "140819";
assert(/^\d{1,9}$/.test(seed), "Use a nonnegative integer seed.");
const oracle = spawnSync(process.env.EXALTED_PYTHON ?? "python3", ["-c", `
import chess, json, random, sys
rng = random.Random(int(sys.argv[1]))
# Standard perft positions from official-stockfish/Stockfish tests/perft.sh.
starts = [chess.STARTING_FEN,
 "r3k2r/p1ppqpb1/bn2pnp1/3PN3/1p2P3/2N2Q1p/PPPBBPPP/R3K2R w KQkq - 0 1",
 "8/2p5/3p4/KP5r/1R3p1k/8/4P1P1/8 w - - 0 1",
 "r3k2r/Pppp1ppp/1b3nbN/nP6/BBP1P3/q4N2/Pp1P2PP/R2Q1RK1 w kq - 0 1",
 "rnbq1k1r/pp1Pbppp/2p5/8/2B5/8/PPP1NnPP/RNBQK2R w KQ - 1 8",
 "r4rk1/1pp1qppp/p1np1n2/2b1p1B1/2B1P1b1/P1NP1N2/1PP1QPPP/R4RK1 w - - 0 10",
 "r7/4p3/5p1q/3P4/4pQ2/4pP2/6pp/R3K1kr w Q - 1 3"]
def perft(board, depth):
 if depth == 0: return 1
 total = 0
 for move in list(board.legal_moves):
  board.push(move)
  total += perft(board, depth - 1)
  board.pop()
 return total
cases = {}
for fen in starts:
 for run in range(5):
  b = chess.Board(fen)
  for ply in range(65):
   legal = sorted(b.legal_moves, key=lambda m: m.uci())
   if ply % 4 == 0 or not legal:
    k = b.fen(en_passant="fen")
    if k not in cases:
     cases[k] = {"fen":k,
      "board": {chess.square_name(s): ("w" if p.color else "b") + p.symbol().upper() for s,p in b.piece_map().items()},
      "turn": "w" if b.turn else "b", "halfmove": b.halfmove_clock, "fullmove": b.fullmove_number,
      "castling": {c+s:True for c,t in [("w",chess.WHITE),("b",chess.BLACK)]
       for s,allowed in [("K",b.has_kingside_castling_rights(t)),("Q",b.has_queenside_castling_rights(t))] if allowed},
      "ep":chess.square_name(b.ep_square) if b.ep_square is not None else None,
      "expected":" ".join(m.uci() for m in legal), "check":b.is_check(), "perft3":perft(b,3) if ply==0 else None}
   if not legal: break
   b.push(rng.choice(legal))
print(json.dumps(list(cases.values())))
`, seed], {encoding:"utf8",maxBuffer:4*2**20});
assert.equal(oracle.status,0,oracle.error?.message || oracle.stderr);
const cases=JSON.parse(oracle.stdout);
const literal=x=>x==null?"nil":typeof x==="object"
 ? "{"+Object.entries(x).map(([k,v])=>"["+JSON.stringify(k)+"]="+literal(v)).join(",")+"}"
 : JSON.stringify(x);
const source=await readFile(new URL("../game/rules/standard-chess.luau",import.meta.url),"utf8");
const vm=await LuauState.createAsync();
try {
 const part="local Chess=(function()\n"+source+"\nend)()\nlocal cases={"+cases.map(literal).join(",\n")+"}\n";
 await vm.loadstring(part+String.raw`
local function perft(state,depth)
 if depth==0 then return 1 end
 local total=0
 for _,move in ipairs(Chess.allLegal(state)) do total+=perft(Chess.searchApply(state,move),depth-1) end
 return total
end
for _,fixture in ipairs(cases) do
 local moves={}
 for _,move in ipairs(Chess.allLegal(fixture)) do table.insert(moves,move.from..move.to..(move.promotion and string.lower(move.promotion) or "")) end
 table.sort(moves)
 local actual=table.concat(moves," ")
 assert(actual==fixture.expected,fixture.fen.."\nExpected: "..fixture.expected.."\nActual: "..actual)
 assert(Chess.inCheck(fixture,fixture.turn)==fixture.check,fixture.fen.." check mismatch")
 if fixture.perft3 then assert(perft(fixture,3)==fixture.perft3,fixture.fen.." perft mismatch") end
end`,"Independent standard chess oracle",true)();
} finally { vm.destroy(); }
console.log("Exact legal moves and check status matched at " + cases.length + " positions; seven positions passed perft depth 3.");
