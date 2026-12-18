import { readFile } from "node:fs/promises";
import { LuauState } from "../game/vendor/luau-web.js";

const read = path => readFile(new URL(path, import.meta.url), "utf8");
const [standard, engine] = await Promise.all([
  read("../game/rules/standard-chess.luau"),
  read("../game/engine/chess-engine.luau")
]);
const load = (name, source) => `local ${name}=(function()\n${source}\nend)()\n`;
const checks = `
local function fixture(board)
 local state={board=board,turn="w",castling={},halfmove=0,fullmove=1,history={},positions={}}
 state.positions[Chess.positionKey(state)]=1
 return state
end
local function legal(engine,state,move)
 for _,option in ipairs(engine.legalMoves(state,move.from)) do
  if option.to==move.to and option.promotion==move.promotion then return true end
 end
 return false
end
local mate=fixture({f6="wK",f7="wQ",h8="bK"})
local move=Bot.choose(Chess,mate,1000,{timeMs=400,depth=2})
assert(legal(Chess,mate,move) and Chess.status(Chess.apply(mate,move))=="checkmate")
assert(Bot.choose(Chess,Chess.apply(mate,move),1000)==nil)
assert(Bot.choose(Chess,fixture({a1="wK",h8="bK"}),1000)==nil)
local start=Chess.initial()
local key=Chess.positionKey(start)
local fallback=Bot.choose(Chess,start,1000,{timeMs=0})
assert(legal(Chess,start,fallback))
local mover=Bot.choose(Chess,start,1000,{timeMs=300,depth=2})
assert(legal(Chess,start,mover))
assert(Chess.positionKey(start)==key and #start.history==0 and start.positions[key]==1)
assert(Chess.allLegal(start,"b")[1] and start.turn=="w")

-- Live difficulty can choose a weaker legal move without weakening analysis.
local function fixedRandom() return 0 end
local best,bestInfo=Bot.choose(Chess,start,400,{depth=1,timeMs=350})
local beginner,beginnerInfo=Bot.choose(Chess,start,400,{depth=1,timeMs=350,gameplay=true,random=fixedRandom})
assert(legal(Chess,start,beginner) and beginnerInfo.score<bestInfo.score)
assert(beginner.from~=best.from or beginner.to~=best.to)
local strongest=Bot.choose(Chess,start,3000,{depth=1,timeMs=350,gameplay=true,random=fixedRandom})
assert(strongest.from==best.from and strongest.to==best.to)
assert(Bot.clampRating(4000)==3000 and Bot.clampRating(100)==200)
assert(Bot.clampRating("Max")=="Max" and #Bot.ratings==15)
local forced=fixture({a1="wK",c2="bK",b8="bR"})
assert(#Chess.allLegal(forced)==1)
local lastDepth,lastNodes=0,0
local ladder=table.clone(Bot.ratings)
table.insert(ladder,"Max")
for index,rating in ipairs(ladder) do
 if index<=15 then assert(rating==index*200) end
 local forcedMove,info=Bot.choose(Chess,forced,rating,{gameplay=true,timeMs=0})
 assert(legal(Chess,forced,forcedMove))
 assert(info.maxDepth>=lastDepth and info.maxNodes>lastNodes)
 lastDepth,lastNodes=info.maxDepth,info.maxNodes
end
-- A legal-but-unvetted lesson move must not bypass a decisive elite move.
local dubiousBook={[Chess.positionKey(mate)]={"f7b7"}}
local elite=Bot.teacherMove(Chess,mate,3000,dubiousBook,{timeMs=400,depth=2})
assert(Chess.status(Chess.apply(mate,elite))=="checkmate")
local weakest=Bot.teacherMove(Chess,mate,200,dubiousBook,{random=fixedRandom})
assert(weakest.from=="f7" and weakest.to=="b7")
local exact=Bot.choose(Chess,mate,"Max",{depth=2,timeMs=400,random=function() error("Max should never sample moves") end})
assert(Chess.status(Chess.apply(mate,exact))=="checkmate")

`;
const vm = await LuauState.createAsync();
try {
  const source = load("Chess", standard) + load("Bot", engine) + checks;
  await vm.loadstring(source, "Engine search tests", true)();
} finally {
  vm.destroy();
}
console.log("Legal search, position isolation, mate, draw, and deadline fallback passed.");
