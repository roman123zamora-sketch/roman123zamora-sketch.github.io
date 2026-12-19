import assert from "node:assert/strict";
import { createBestMoveControl } from "../ui/review-best-move.js";
const workers=[];
globalThis.Worker=class {
 constructor(){ workers.push(this); queueMicrotask(()=>this.deliver({ready:true})); }
 deliver(data){ this.onmessage?.({data}); }
 postMessage(message){ this.pending=message; }
 terminate(){ this.closed=true; }
};
function buttonStub(){
 const attrs=new Map();
 return {textContent:"Best Move",disabled:false,hidden:true,
  setAttribute:(k,v)=>attrs.set(k,v),hasAttribute:k=>attrs.has(k),removeAttribute:k=>attrs.delete(k),
  addEventListener(_kind,listener){this.click=listener;}};
}
const tick=()=>new Promise(resolve=>setImmediate(resolve));
const button=buttonStub(), status={textContent:""};
let drawn=0;
const control=createBestMoveControl(button,status,()=>drawn++);
const white={turn:"w"}, black={turn:"b"};
const move={from:"e2",to:"e4"};
try {
 control.update(white,"chess",move);
 const loaded=button.click();
 await tick();
 const first=workers[0];
 assert.equal(first.pending.op,"moveReason");
 first.deliver({id:first.pending.id,error:"Explanation unavailable"});
 await tick();
 assert.deepEqual([control.move.from,control.move.to],["e2","e4"]);
 assert.equal(first.pending.op,"moveReason");
 first.deliver({id:first.pending.id,error:"Deep explanation unavailable"});
 await loaded;
 assert.match(status.textContent,/White.*e2 → e4/);
 assert.equal(button.disabled,false);

 control.update({...white},"chess",move);
 const stale=button.click();
 await tick();
 const oldId=first.pending.id;
 control.update(black,"chess",{from:"e7",to:"e5"});
 const before=drawn;
 first.deliver({id:oldId,error:"Late reply"});
 await stale;
 assert.equal(first.closed,true);
 assert.equal(control.move,undefined);
 assert.equal(status.textContent,"");
 assert.equal(button.disabled,false);
 assert.equal(drawn,before);
} finally { control.close(); delete globalThis.Worker; }
console.log("Best Move survives missing commentary and ignores superseded positions.");
