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
 if(m.method==='Fetch.requestPaused') {
  const url=new URL(m.params.request.url);
  const fixture=url.pathname.endsWith('/rankings') ? {page:1,pages:1,rows:[
   {place:1,id:301,username:"LocalLayoutFixture123456",avatar:"guest",rating:2045,wins:10543,draws:1782,losses:3729}
  ]} : {username:"LocalLayoutFixture123456",avatar:"guest",ratings:{bullet:2000,blitz:2045,rapid:2142},allTimeCaptures:22948,history:[]};
  void send('Fetch.fulfillRequest',{requestId:m.params.requestId,responseCode:200,responseHeaders:[{name:'Content-Type',value:'application/json'}],body:Buffer.from(JSON.stringify(fixture)).toString('base64')});
 }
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
try {
 await send('Page.enable');
 await send('Runtime.enable');
 await send('Fetch.enable',{patterns:[{urlPattern:base+'/api/rankings?*'},{urlPattern:base+'/api/players/301'}]});
 await viewport(1366,900);
 await send('Page.navigate',{url:base+'/#rankings'});
 await click('[data-guest]');
 await wait(q('.rank-count')+'?.offsetHeight');
 for(const [w,h] of [[1366,900],[1024,768],[768,1024],[390,844],[320,720]]) {
  await viewport(w,h);
  for(const focused of [false,true]){
   await ev(`document.querySelector('.ranking-table a').${focused?'focus':'blur'}()`);
   assert(await ev("document.querySelector('.rank-count').offsetHeight > 0 && document.querySelector('.rank-percent').offsetHeight > 0"));
  }
  assert(await ev('document.documentElement.scrollWidth<=innerWidth'));
 }
 await click('.ranking-table a');
 await wait(q('.public-stats')+'?.offsetHeight');
 assert.equal(await ev('document.querySelectorAll(".public-stats>div").length'),4);
 const positions=()=>ev(`[...document.querySelectorAll('.public-stats > div')].map(e=>{const x=e.getBoundingClientRect();return [x.x,x.y,x.width]})`);
 let slots=await positions();
 assert.equal(slots[0][1],slots[1][1]);
 assert.equal(slots[2][1],slots[3][1]);
 assert(slots.every(cell=>Math.abs(cell[2]-slots[0][2])<.2));
 await viewport(1366,900);
 slots=await positions();
 assert(slots.every(cell=>cell[1]===slots[0][1]));
 assert(Math.abs(slots.at(-1)[0]+slots.at(-1)[2]-await ev("document.querySelector('.public-stats').getBoundingClientRect().right"))<.2);
 await click('#settings');
 await wait(q('#settings-dialog')+'?.open');
 await viewport(390,844);
 assert(await ev("document.querySelector('#settings-dialog').getBoundingClientRect().width <= innerWidth"));
 await click('#settings-dialog .settings-heading button');

 await viewport(1366,900);
 await go('#chess');
 await click('.setup [data-action=setup]');
 await click('.setup [data-action=start]');
 await wait(q('.match[data-seated] .square')+'?.offsetWidth');
 await click('button[data-square=e2]');
 await click('button[data-square=e4]');
 await wait(q('[data-square=e4] .chess-piece')+'?.offsetWidth');
 await send('Page.enable');
 await ev('window.confirm=()=>true');
 await click('.match-actions [data-action=resign]');
 await click('.result-dialog [data-action=review]');
 await wait(q('.match[data-reviewing] .board')+'?.offsetWidth');
 await viewport(390,844);
 assert(await ev('document.documentElement.scrollWidth<=innerWidth'));
 assert.deepEqual(errors,[]);
 console.log("Verified populated rankings and public profile, settings modal, Teacher gameplay and Game Review.");
} finally { ws.close(); }
