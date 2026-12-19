// Use a local Exalted Chess server and a Chromium remote-debugging port.
import assert from "node:assert/strict";
const base = process.env.EXALTED_QA_ORIGIN ?? 'http://127.0.0.1:8334';
if (!new URL(base).hostname.match(/^(localhost|127\.0\.0\.1)$/)) throw Error('Use a local test server.');
const tabs=await fetch(`http://127.0.0.1:${process.env.CDP_PORT ?? 9361}/json/list`).then(r=>r.json());
const ws=new WebSocket(tabs.find(t=>t.type==='page').webSocketDebuggerUrl);
await new Promise(r=>ws.addEventListener('open',r,{once:true}));
const pending=new Map(),errors=[];
let id=0;
const send=(method,params={})=>new Promise((resolve,reject)=>{
 pending.set(++id,[resolve,reject]);ws.send(JSON.stringify({id,method,params}));
});
ws.onmessage=({data})=>{const m=JSON.parse(data),job=pending.get(m.id);
 if(job){pending.delete(m.id);m.error?job[1](m.error):job[0](m.result);}
 if(m.method==='Runtime.exceptionThrown')errors.push(m.params.exceptionDetails.exception?.description??m.params.exceptionDetails.text);
};
const ev=async expression=>{
 const m=await send('Runtime.evaluate',{expression,returnByValue:true,awaitPromise:true,userGesture:true});
 if(m.exceptionDetails)throw Error(m.exceptionDetails.exception?.description??m.exceptionDetails.text);
 return m.result.value;
};
const q=s=>'document.querySelector('+JSON.stringify(s)+')';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
const wait=async expression=>{for(let i=0;i<150;i++){if(await ev(expression))return;await sleep(60)}throw Error(expression+' at '+await ev('location.href')+' errors '+errors.join('; '));};
const click=async s=>{await wait(q(s)+'?.getClientRects().length');await ev(q(s)+'.click()');};
const text=async s=>ev(q(s)+'?.textContent');
const go=async hash=>{await ev('location.hash='+JSON.stringify(hash));await sleep(180)};
const viewport=(width,height)=>send('Emulation.setDeviceMetricsOverride',{width,height,deviceScaleFactor:1,mobile:false});
const geometry=()=>ev(`(()=>{
 const rect=s=>{const b=[...document.querySelectorAll(s)].find(x=>x.getClientRects().length)?.getBoundingClientRect();return b&&[b.x,b.y,b.width];};
 return {board:rect('.board-frame'),left:rect('.setup'),right:rect('.puzzle-library-panel,.match-info'),width:document.querySelector('main').clientWidth};
})()`);
const near=(a,b,bounds=false)=>{assert.equal(a.width,b.width);for(const k of ['board','left','right']){
 const m=k==='board'&&!bounds?[0,1,2]:[0,2];for(const i of m)assert(Math.abs(a[k][i]-b[k][i])<=.15,k+' shifted '+JSON.stringify([a,b]));
}};
try{
 await send('Page.enable');await send('Runtime.enable');
 await viewport(1366,900);
 await send('Page.navigate',{url:base+'/#chess'});
 await click('[data-guest]');
 await wait(q('.puzzle-library-panel')+'?.offsetWidth');
 const init=await geometry();
 await click('[data-time-group=Bullet]');
 await wait(q('.match-info')+'?.offsetWidth');
 const bullet=await geometry();near(init,bullet);
 await click('[data-time-group=Rapid]');near(bullet,await geometry());
 await click('[data-time-group=Rapid]');await wait(q('.puzzle-library-panel')+'?.offsetWidth');near(init,await geometry());
 console.log('Desktop board x/y/width and panel x/width stay fixed through time-control changes (',init,')');

 await go('#learn');
 await click('[data-category=Practice]');
 assert.match(await text('[data-bank-count]'),/1,412 exercises/);
 assert(!await ev('document.querySelector(".learn-bank").textContent.includes("Elo")'));
 await click('[data-section="Mating patterns"]');
 await click('[data-bank-topic="Back-rank mate"]');
 assert.match(await text('[data-bank-count]'),/41 exercises/);
 assert.match(await text('.bank-list li strong'),/Back-rank/);
 await click('[data-bank-play]');
 await wait(q('.learn-workspace .square:not([disabled])')+'?.offsetWidth');
 await click('button[data-square=a2]');
 await click('button[data-square=a8]');
 await wait(q('[data-next-practice]')+'?.textContent==="Next exercise"');
 await click('[data-next-practice]');
 await wait(q('[data-number]')+'?.textContent.includes("Exercise 2")');
 await click('[data-next-practice]');
 await wait(q('[data-number]')+'?.textContent.includes("Exercise 3")');
 await click('[data-course]');
 assert.match(await text('[data-bank-count]'),/41 exercises/);
 assert.equal(await ev(q('[data-bank-topic="Back-rank mate"]')+'.checked'),true);
 await click('[data-bank-play]');
 await click('.learn-back-home');
 assert.match(await text('[data-bank-count]'),/71 exercises/);
 await click('[data-category=Openings]');
 assert.match(await text('[data-bank-count]'),/50 lines/);
 await click('[data-section="Black defenses"]');
 assert.match(await text('.bank-list li small'),/Black defenses/);
 await click('.bank-launch');
 assert(await ev(q('.opening-workspace')+'?.offsetWidth'));
 await click('[data-course]');
 assert.match(await text('.bank-list li small'),/Black defenses/);

 await viewport(390,844);
 await click('[data-category=Practice]');
 assert(await ev('document.documentElement.scrollWidth<=innerWidth'));
 await click('[data-section=Tactics]');
 await click('[data-bank-topic=Forks]');
 await click('[data-bank-play]');
 await wait(q('.learn-workspace .square')+'?.offsetWidth');
 assert(await ev('document.documentElement.scrollWidth<=innerWidth'));
 await click('[data-course]');
 await click('[data-reset-filters]');
 assert.match(await text('[data-bank-count]'),/1,412 exercises/);
 assert.deepEqual(errors,[]);
 console.log('Tested Practice filter, solve → next → skip → return, Learn home, 71 Basics, 50 openings, and 390px viewport.');
}finally{ws.close();}
