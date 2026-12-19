// A repeatable tactical baseline, not a competitive Elo estimator.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { performance } from "node:perf_hooks";
import { LuauState } from "../game/vendor/luau-web.js";

const read=path=>readFile(new URL("../"+path,import.meta.url),"utf8");
const json=async path=>JSON.parse(await read(path));
const arg=(key,fallback)=>process.argv.slice(2).find(a=>a.startsWith("--"+key+"="))?.split("=")[1]??fallback;
const ratings=String(arg("ratings","800,1600,1800,2400,2600,3000")).split(",").map(Number);
const nodes=Number(arg("nodes","3000"));
const rounds=Number(arg("per-bin","1"));
const production=process.argv.includes("--production");
assert(ratings.every(n=>Number.isInteger(n)&&n>=200&&n<=3000&&n%200===0));
assert(Number.isInteger(nodes)&&nodes>=1&&nodes<=220000);
assert(Number.isInteger(rounds)&&rounds>=1&&rounds<=3);

const {checkmate}=await json("assets/puzzles/index.json");
const fixtures=[];
for (const stage of ["opening-transition","middlegame","complex-endgame"]) {
 const bins=new Map();
 for (const row of checkmate.filter(x=>x.stage===stage&&!x.challenge).sort((a,b)=>Number(a.id)-Number(b.id))) {
  const p=await json("assets/puzzles/checkmate/"+row.id+".json");
  if(p.challenge||![1,3,5].includes(p.line?.length)||!p.origin?.board||p.steps?.at(-1)?.position?.status!=="checkmate")continue;
  const mate=(p.line.length+1)/2,key=mate+p.origin.turn;
  if((bins.get(key)??0)>=rounds)continue;
  const {board,turn,castling,ep,halfmove,fullmove}=p.origin;
  bins.set(key,(bins.get(key)??0)+1);
  fixtures.push({id:row.id,stage,mate,state:{board,turn,castling,ep,halfmove,fullmove},expected:p.line[0]});
  if(bins.size===6&&[...bins.values()].every(n=>n===rounds))break;
 }
 assert.equal([...bins.values()].reduce((a,b)=>a+b,0),6*rounds,stage);
}

const literal=x=>x==null?"nil":Array.isArray(x)?"{"+x.map(literal).join(",")+"}":typeof x==="object"?
 "{"+Object.entries(x).filter(([,v])=>v!=null).map(([k,v])=>"["+literal(k)+"]="+literal(v)).join(",")+"}":
 typeof x==="string"?JSON.stringify(x):String(x);
const modules=await Promise.all(["rules/standard-chess","engine/chess-engine","puzzle-search"].map(p=>read("game/"+p+".luau")));
const vm=await LuauState.createAsync();
const median=xs=>xs.sort((a,b)=>a-b)[Math.floor(xs.length/2)];
try {
 const source=["Rules","Engine","Puzzle"].map((n,i)=>"local "+n+"=(function()\n"+modules[i]+"\nend)()").join("\n");
 const setup="\nlocal Fixtures="+literal(fixtures)+"\n";
 const options=production?"":",clock=function() return 0 end,nodes="+nodes;
 const bench=`
local function same(a,b) return a.from==b.from and a.to==b.to and a.promotion==b.promotion end
return function(rating,fixtureIndex)
 local f=Fixtures[fixtureIndex]
 local s=f.state
 s.history={}
 s.positions={}
 s.positions[Rules.positionKey(s)]=1
 local seed=104729+fixtureIndex*17629
 local function random()
  seed=(1664525*seed+1013904223)%4294967296
  return seed/4294967296
 end
 local legal=Rules.allLegal(s)
 local expected=false
 for _,m in ipairs(legal) do if same(m,f.expected) then expected=true end end
 assert(expected,"Invalid reference move")
 local choice,report=Engine.teacherMove(Rules,s,rating,{}, {random=random@OPTIONS@})
 assert(choice,"No Teacher move")
 local actual=nil
 for _,m in ipairs(legal) do if same(m,choice) then actual=m end end
 assert(actual,"Illegal Teacher move")
 return same(choice,f.expected),report.depth,report.nodes,report.confidence=="provisional",function()
  local after=Rules.apply(s,actual,false)
  if f.mate==1 then return Rules.status(after)=="checkmate",true end
  local proof,status=Puzzle.lessonMateReply(Rules,after,f.mate-1,false,100000)
  return proof~=nil,status~="unavailable"
 end
end`;
 const [run]=await vm.loadstring(source+setup+bench.replace("@OPTIONS@",options),"Teacher tactics baseline",true)();
 console.log(production?"Profile search budgets":"Uniform "+nodes+"-node cap, no clock deadline");
 console.log(fixtures.length+" balanced positions; book off; tactical smoke, not an Elo estimate.");
 for(const rating of ratings) {
  const depths=[],nodeCounts=[],times=[],hits=[0,0,0],totals=[0,0,0];
  let provisional=0,alternateMates=0,unresolved=0;
  for(const [i,f] of fixtures.entries()) {
   const t=performance.now();
   let [hit,depth,visited,fallback,verify]=await run(rating,i+1);
   times.push(performance.now()-t);depths.push(depth);nodeCounts.push(visited);
   if(!hit){const [mate,conclusive]=await verify();if(mate){hit=true;alternateMates++;}if(!conclusive)unresolved++;}
   totals[f.mate-1]++;if(hit)hits[f.mate-1]++;if(fallback)provisional++;
  }
  console.log(JSON.stringify({rating,hits:hits.map((x,i)=>x+"/"+totals[i]),depth:median(depths),nodes:median(nodeCounts),medianMs:Math.round(median(times)),provisional,alternateMates,unresolved}));
 }
} finally { vm.destroy(); }
