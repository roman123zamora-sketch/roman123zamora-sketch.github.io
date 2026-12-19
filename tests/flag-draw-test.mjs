import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createRuntime } from "../game/luau-runtime.js";

const dispatch = await createRuntime(path => readFile(new URL("../game/" + path, import.meta.url), "utf8"));
const main = [
 "h2h4", "e7e5", "e2e3", "g7g5", "h4g5", "d8g5", "h1h7", "g5h6", "h7f7", "h6h5",
 "f7f8", "e8f8", "d1h5", "f8g7", "h5e5", "g7f8", "e5c7", "b8a6", "c7d7", "h8h3",
 "g2h3", "g8e7", "f1a6", "e7f5", "a6b7", "f5e3", "f2e3", "c8b7", "d7b7", "a7a5",
 "b7a8", "f8f7", "a8a5", "f7e7"
];
let clock=100;
const send=async (type,...args)=>Object.values(await dispatch(type,clock,...args));
const action=(id,kind,data)=>send("action",id,kind,data);
try {
 for(const [i,finish] of ["tick","lateMove"].entries()){
  const first=i*2+1, second=first+1;
  await send("join",first,"Flag Tester "+first);
  await send("join",second,"Flag Tester "+second);
  const code=String(i+1).padStart(36,"0");
  await action(first,"createInvite",{code,baseSeconds:60});
  let states=(await action(second,"joinInvite",{code})).filter(e=>e.kind==="state");
  const color=Object.fromEntries(states.map(e=>[e.data.side,e.user]));
  for(const [ply,uci] of main.entries()){
   clock+=0.2;
   const events=await action(color[ply%2===0?"w":"b"],"move",{from:uci.slice(0,2),to:uci.slice(2,4)});
   assert(!events.some(e=>["reject","result"].includes(e.kind)),JSON.stringify(events.find(e=>["reject","result"].includes(e.kind))));
   states=events.filter(e=>e.kind==="state");
  }
  const active=states.find(e=>e.user===color.w).data;
  assert.deepEqual(Object.values(active.state.board).filter(piece=>piece.startsWith("b")),["bK"]);
  assert.equal(active.state.turn,"w");
  clock+=61;
  const move=Object.values(active.legalBySource).flat().find(Boolean);
  const results=(finish==="tick"?await send("tick"):await action(color.w,"move",move)).filter(e=>e.kind==="result");
  assert.equal(results.length,2);
  for(const {data} of results){
   assert.equal(data.result,"draw");
   assert.equal(data.reason,"Timeout with no mating material");
   assert.equal(data.clocks.w,0);
  }
 }
} finally { dispatch.close(); }
console.log("A flag fall against a bare king is a draw, both on clock tick and on a late move.");
