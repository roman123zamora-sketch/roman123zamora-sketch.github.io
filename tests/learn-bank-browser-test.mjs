// Use a local Exalted Chess server and a Chromium remote-debugging port.
import assert from "node:assert/strict";
import { writeFile } from "node:fs/promises";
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
 assert.match(await text('[data-practice-count]'),/1,412 exercises/);
 assert(!await ev('document.querySelector(".learn-bank").textContent.includes("Elo")'));
 assert(await ev(q('[data-bank-play]')+'.disabled'));
 await click('[data-bank-topic="Back-rank mate"]');
 await click('[data-bank-topic="Forks"]');
 assert.match(await text('[data-practice-count]'),/66 of 1,412 exercises · 2 topics selected/);
 await click('[data-practice-browse] summary');
 assert.match(await text('.bank-list li strong'),/Back-rank/);
 await click('[data-bank-play]');
 await wait(q('.learn-workspace .square:not([disabled])')+'?.offsetWidth');
 await click('button[data-square=a2]');
 await click('button[data-square=a8]');
 await wait(q('[data-next-practice]')+'?.textContent==="Next exercise"');
 await click('[data-next-practice]');
 assert.equal(await text('.learn-workspace h1'),"Forks");
 await click('[data-next-practice]');
 assert.equal(await text('.learn-workspace h1'),"Back-rank mate");
 await click('[data-course]');
 assert.match(await text('[data-practice-count]'),/66 of 1,412 exercises/);
 for (const topic of ["Back-rank mate","Forks"]) assert.equal(await ev(q('[data-bank-topic="'+topic+'"]')+'.checked'),true);
 // A profile recommendation can open a subject outside the picker. Next
 // must follow that subject without changing the player's checked topics.
 await go('#learn/practice/practice-pins/lichess-1BWsT');
 await wait(q('.learn-workspace h1')+'?.textContent==="Pins"');
 await click('[data-next-practice]');
 assert.equal(await text('.learn-workspace h1'), "Pins");
 await click('[data-course]');
 assert.equal(await ev(q('[data-bank-topic="Pins"]')+'.checked'),false);
 assert.match(await text('[data-practice-count]'),/66 of 1,412 exercises/);
 await click('[data-bank-play]');
 await click('.learn-back-home');
 assert.match(await text('[data-bank-count]'),/71 exercises/);
 assert.match(await text('[data-bank-count]'),/18 lessons/);
 const setSearch=async value=>ev(`(()=>{const input=document.querySelector('[data-bank-search]');input.value=${JSON.stringify(value)};input.dispatchEvent(new Event('input',{bubbles:true}));})()`);
 const activeAction=()=>ev('document.activeElement.dataset.catalogAction');
 const validateAll=async (action,total)=>{
  await ev(`document.querySelectorAll('[data-group-toggle][aria-expanded=false]').forEach(button=>button.click())`);
  const ids=await ev(`[...document.querySelectorAll('[data-catalog-action="${action}"]')].filter(node=>node.getClientRects().length).map(node=>node.dataset.bankEntry)`);
  assert.equal(ids.length,total);
  assert.equal(new Set(ids).size,total);
 };
 await validateAll("exercise",71);
 await click('[data-section="Piece movement"]');
 await click('[data-catalog-action=lesson][data-bank-entry^="piece-"]');
 await wait(q('.learn-workspace .square')+'?.offsetWidth');
 await click('[data-course]');
 assert.equal(await activeAction(),'lesson');
 assert.match(await text('[data-bank-count]'),/20 exercises/);
 await click('[data-section="Intermediate"]');
 await setSearch("castling");
 assert.match(await text('.catalog-card h4'),/Castling/);
 const secondCastling='[data-catalog-action=exercise][data-bank-entry^="castling/"]';
 assert(await ev(`document.querySelectorAll('${secondCastling}').length>1`));
 const exercise=await ev(`[...document.querySelectorAll('${secondCastling}')][1].dataset.bankEntry`);
 await click('[data-catalog-action=exercise][data-bank-entry="'+exercise+'"]');
 await wait(q('.learn-workspace .square')+'?.offsetWidth');
 await click('[data-course]');
 assert.equal(await activeAction(),'exercise');
 assert.equal(await ev('document.activeElement.dataset.bankEntry'),exercise);

 await click('[data-category=Openings]');
 assert.match(await text('[data-bank-count]'),/10 opening families · 50 lines/);
 await validateAll("overview",10);
 await validateAll("start",40);
 await click('[data-section="Black defenses"]');
 assert.match(await text('[data-bank-count]'),/5 opening families · 25 lines/);
 await setSearch("najdorf");
 assert.match(await text('[data-bank-count]'),/1 opening family · 1 line/);
 assert.match(await text('.catalog-card h4'),/Sicilian/);
 const branch='[data-catalog-action=decision]';
 await click(branch);
 await wait(q('.opening-workspace .board-slot')+'?.getAttribute("aria-busy")==="false"');
 assert.match(await text('.opening-workspace h1'),/Sicilian/);
 assert.match(await text('.opening-variations [aria-current]'),/Najdorf/);
 assert(await ev(q('.opening-moves')+'.children.length>1'));
 await click('[data-course]');
 assert.equal(await activeAction(),'decision');
 assert.equal(await ev(q('[data-bank-search]')+'.value'),"najdorf");
 await click('[data-catalog-action=start]');
 await wait(q('.opening-workspace .board-slot')+'?.getAttribute("aria-busy")==="false"');
 assert.equal(await ev(q('.opening-moves .move-history-entry')+'===null'),true);
 await ev(`[...document.querySelectorAll('.opening-variations button')].find(e=>e.textContent==='Opening overview').click()`);
 assert.equal(await text('.opening-variations [aria-current]'),'Opening overview');
 await click('[data-course]');
 assert.equal(await activeAction(),'start');
 await setSearch("samisch");
 assert.match(await text('.catalog-card h4'),/Indian/);
 assert.match(await text('.catalog-detail-row strong'),/Sämisch/);
 await setSearch("not-a-real-opening");
 assert.match(await text('.catalog-results'),/No matches/);
 await go("#learn/basics");
 assert.match(await text('#catalog-title'),/^Basics$/);
 await go("#learn/openings");
 assert.match(await text('#catalog-title'),/Opening library/);

 const snapshots=process.env.EXALTED_QA_SCREENSHOTS;
 const capture=async label=> {
  if (!snapshots) return;
  const data=(await send('Page.captureScreenshot',{format:'png'})).data;
  await writeFile(snapshots+'/'+label+'.png',Buffer.from(data,'base64'));
 };
 for (const [width,height] of [[320,720],[390,844],[768,1024],[1024,768],[1366,900]]) {
  await viewport(width,height);
  for (const [hash,target] of [
   ['#profile','.profile-summary'],['#rankings','.rankings'], ['#chess/battle','[data-battle-create]'],
   ['#tools','button[data-tool=analysis]'], ['#chess/puzzles','.puzzle-library-panel'],
   ['#learn','.academy-tracks']
  ]) {
   await go(hash);
   await wait(q(target)+'?.offsetWidth');
   assert(await ev('document.documentElement.scrollWidth<=innerWidth'),hash+' at '+width);
   const info=await ev(`(()=>{
    const square=Array.from(document.querySelectorAll('.board:not(.sample)')).find(e=>e.offsetWidth);
    if (!square) return null;
    const r=square.getBoundingClientRect();
    return [r.width,r.height,r.left,r.right];
   })()`);
   if(info) {
    assert(Math.abs(info[0]-info[1])<1,hash+' must keep a square board');
    assert(info[2]>=0&&info[3]<=width+1,hash+' board within viewport');
   }
   if(hash==='#tools'&&width===1024) {
    const inputless=await ev("!matchMedia('(pointer:fine)').matches");
    if(inputless) {
     const layout=await ev("getComputedStyle(document.querySelector('.chess-workbench')).gridTemplateAreas");
     assert(layout.startsWith('"board board"'),layout);
    }
   }
  }
  for(const category of ['Basics','Practice','Openings']){
   await click('[data-category='+category+']');
   assert(await ev('document.documentElement.scrollWidth<=innerWidth'),category+' at '+width);
   const geometry=await ev(`Array.from(document.querySelectorAll('.academy-tracks button')).map(e=>e.getBoundingClientRect().width)`);
   assert(Math.max(...geometry)-Math.min(...geometry)<.2,'Equal-width Learn tabs at '+width);
   if (category !== "Practice") {
    assert(await ev(`[...document.querySelectorAll('.catalog-card')].every(c=>{
     const r=c.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth+1;
    })`),category+' card width at '+width);
    await click('[data-group-toggle][aria-expanded=false]');
    assert(await ev(`[...document.querySelectorAll('.catalog-detail:not([hidden]) button')].every(c=>{
     const r=c.getBoundingClientRect();return r.left>=0&&r.right<=innerWidth+1;
    })`),category+' detail width at '+width);
   }
   if([390,1366].includes(width)) { await sleep(175); await capture('learn-catalog-'+category+'-'+width); }
  }
 }

 await viewport(390,844);
 await click('[data-category=Practice]');
 await ev(`(()=>{const node=document.querySelector('[data-practice-jump]');node.value="Endgames";node.dispatchEvent(new Event("change",{bubbles:true}));})()`);
 assert(await ev(q('.practice-topic-filter') + '.scrollTop>0'));
 await click('[data-bank-topic="Back-rank mate"]');
 await click('[data-bank-play]');
 await wait(q('.learn-workspace .square')+'?.offsetWidth');
 assert.equal(await text('.learn-workspace h1'),"Forks");
 assert(await ev('document.documentElement.scrollWidth<=innerWidth'));
 await click('[data-course]');
 await click('[data-select-topics]');
 assert.match(await text('[data-practice-count]'),/1,412 of 1,412/);
 await click('[data-select-topics]');
 assert(await ev(q('[data-bank-play]')+'.disabled'));

 assert.deepEqual(errors,[]);
 console.log('Verified multi-topic Play/Next/Skip, Learn home, all three catalogs and six main views over five widths.');
}finally{ws.close();}
