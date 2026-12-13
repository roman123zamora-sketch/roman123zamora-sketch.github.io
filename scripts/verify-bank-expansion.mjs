import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { LuauState } from "../game/vendor/luau-web.js";
import { puzzleIdea } from "../game/puzzle-pool.js";

const [leads, reportPath, category, limit] = process.argv.slice(2);
const quota = Number(limit);
if (!leads || !reportPath || !["checkmate", "material"].includes(category) || quota < 1 || !Number.isInteger(quota)) {
  throw new Error("Provide leads, staging output, category, and quota");
}
const root = new URL("../assets/puzzles/", import.meta.url);
const asset = (category, id) => new URL(`${category}/${id}.json`, root);
const indexPath = new URL("index.json", root);
const index = JSON.parse(await readFile(indexPath, "utf8"));
const encode = (value) => value == null ? "nil" : typeof value === "object"
  ? "{" + Object.entries(value).map(([key, item]) => "[" + JSON.stringify(key) + "]=" + encode(item)).join(",") + "}"
  : JSON.stringify(value);
const arrays = new Set(["steps", "legal", "line", "history", "alternatives", "rejected", "branches", "unresolved"]);
function plain(value, field) {
  if (!value || typeof value.keys !== "function") return value;
  const keys = value.keys();
  if ((keys.length || arrays.has(field)) && keys.every((key, i) => key === i + 1)) {
    return keys.map(key => plain(value.get(key)));
  }
  return Object.fromEntries(keys.map(key => [key, plain(value.get(key), key)]));
}
function layout(board, side) {
  return [false, true].map(mirror => Object.entries(board).map(([square, piece]) => {
    const file = square.charCodeAt(0);
    const rank = Number(square[1]);
    return String.fromCharCode(mirror ? 201 - file : file) + (side === "b" ? 9 - rank : rank) +
      (piece[0] === side ? "s" : "d") + piece[1];
  }).sort().join(",")).sort()[0];
}

const layouts = new Set();
const ideas = new Set();
const byShape = new Map();
const perGame = new Map();
const ids = new Set();
const accepted = { w: 0, b: 0 };
const shape = puzzle => {
  const move = puzzle.line[0];
  return [
    puzzle.category,
    puzzle.origin.board[move.from]?.[1],
    puzzle.origin.board[move.to]?.[1],
    puzzle.steps.length,
    Object.values(puzzle.origin.board).map(piece => piece[1]).sort().join("")
  ].join("/");
};
function variants(puzzle) {
  return [false, true].map(mirror => {
    const squares = {};
    for (const [address,piece] of Object.entries(puzzle.origin.board)) {
      const file = address.charCodeAt(0);
      const rank = Number(address[1]);
      const normalized = String.fromCharCode(mirror ? 201-file : file) + (puzzle.side==="b" ? 9-rank : rank);
      squares[normalized] = (piece[0]===puzzle.side ? "s" : "d") + piece[1];
    }
    return squares;
  });
}
const sourceGame = game => typeof game === "string" ? game.split("#")[0].replace(/\/(black|white)$/, "") : undefined;
function remember(puzzle) {
  layouts.add(layout(puzzle.origin.board,puzzle.side));
  ideas.add(puzzleIdea(puzzle));
  ids.add(puzzle.id);
  const key=shape(puzzle);
  if (!byShape.has(key)) byShape.set(key, []);
  const [cells] = variants(puzzle);
  byShape.get(key).push(cells);
  const game = sourceGame(puzzle.source?.game);
  if (game) perGame.set(game,(perGame.get(game) ?? 0) + 1);
}
for (const type of ["checkmate", "material"]) {
  for (const row of [...index[type], ...index.challenge[type]]) {
    remember(JSON.parse(await readFile(asset(type,row.id),"utf8")));
  }
}
const paths = ["rules/standard-chess.luau","challenge-proof.luau","puzzle-search.luau","engine/chess-engine.luau"];
const definitions = await Promise.all(paths.map(path=>readFile(new URL("../game/"+path,import.meta.url),"utf8")));
const vm = await LuauState.createAsync();
await vm.loadstring(definitions.map((source,i)=>`local ${["Chess","Challenge","Puzzle","Bot"][i]}=(function() ${source} end)()`).join("\n")+`
function certify(state,count,first,id)
 if not Chess.hasLegal(state) or Chess.inCheck(state,state.turn=="w" and "b" or "w") then return end
 state.history={}
 state.positions={[Chess.positionKey(state)]=1}
 if count==0 then
  if state.halfmove~=0 then return end
  return Puzzle.bankMaterial(Chess,Bot,state,{firstMove=first,gain=175,moves=4,seconds=.035,nodes=2800})
 end
 local settings={moves=count,nodes=8000,seconds=.15,firstMove=first}
 local proof=Challenge.mate(Chess,state,settings)
 if proof.status~="passes" then return end
 local puzzle=Challenge.puzzle(Chess,state,proof,{id=id,settings=settings})
 puzzle.verification.tree=nil
 return puzzle
end`, "Puzzle bank verification", true)();
try {
  const rows=(await readFile(leads,"utf8")).split("\n").filter(Boolean).map(JSON.parse);
  const result=[];
  for (const lead of rows) {
    if (accepted[lead.setup.turn] >= Math.ceil(quota / 2)) continue;
    const norm=layout(lead.setup.board,lead.setup.turn);
    if (layouts.has(norm) || perGame.has(sourceGame(lead.game))) continue;
    const hash=createHash("sha256").update("lichess:"+lead.id).digest("hex");
    const id=String(parseInt(hash.slice(0,8),16));
    if (ids.has(id)) continue;
    const [raw]=await vm.loadstring(`return certify(${encode(lead.setup)},${lead.mate},${encode(lead.first)},${encode(id)})`, "Certify bank candidate", true)();
    if (!raw) continue;
    const puzzle=plain(raw);
    puzzle.id=id;
    if (ideas.has(puzzleIdea(puzzle))) continue;
    const boards=variants(puzzle);
    const similar=(byShape.get(shape(puzzle)) ?? []).some(prior=>boards.some(board=>
      Object.entries(board).filter(([square,piece])=>prior[square]!==piece).length<=2
    ));
    if (similar) continue;
    puzzle.revision=1;
    puzzle.challenge=false;
    puzzle.exactSolutions=true;
    puzzle.difficulty=Math.max(100,Math.min(2999,lead.rating));
    puzzle.stage=lead.phase;
    puzzle.source={collection:"Lichess Open Database",id:lead.id,game:lead.game};
    if (category==="material") {
      puzzle.objective={type:"material",gain:puzzle.gain};
      puzzle.verification={status:"passes",method:"Bounded tactical material search over every immediate defense",maxSolverMoves:4};
    }
    accepted[puzzle.side]++;
    remember(puzzle);
    result.push(puzzle);
    if (result.length % 100 === 0) {
      await writeFile(reportPath,JSON.stringify(result));
      console.log(category,result.length,accepted);
    }
    if (result.length>=quota) break;
  }
  await writeFile(reportPath,JSON.stringify(result));
  console.log(category,result.length,accepted);
} finally { vm.destroy(); }
