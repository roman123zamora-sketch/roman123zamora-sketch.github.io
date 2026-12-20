// Real local server and Chromium: no public games, accounts, or fixtures modified.
import assert from "node:assert/strict";
const base = process.env.EXALTED_QA_ORIGIN ?? "http://127.0.0.1:8347";
assert.match(new URL(base).hostname, /^(127\.0\.0\.1|localhost)$/);
const debuggerUrl = "http://127.0.0.1:" + (process.env.CDP_PORT ?? 9367);
const sleep = delay => new Promise(resolve => setTimeout(resolve, delay));
const tabs = [];
async function tab() {
  const info = await fetch(debuggerUrl + "/json/new?about:blank", {method:"PUT"}).then(r => r.json());
  const ws = new WebSocket(info.webSocketDebuggerUrl);
  await new Promise(resolve => ws.addEventListener("open",resolve,{once:true}));
  tabs.push(ws);
  const pending = new Map(), events = new Map(), errors = [];
  let id = 0;
  const send = (method,params={}) => new Promise((resolve,reject) => {
    pending.set(++id,[resolve,reject]); ws.send(JSON.stringify({id,method,params}));
  });
  ws.onmessage = ({data}) => {
    const m = JSON.parse(data), job = pending.get(m.id);
    if (job) { pending.delete(m.id); m.error ? job[1](m.error) : job[0](m.result); }
    if (m.method === "Runtime.exceptionThrown") errors.push(m.params.exceptionDetails.exception?.description ?? m.params.exceptionDetails.text);
    events.get(m.method)?.(m.params);
  };
  const read = async expression => {
    const out = await send("Runtime.evaluate",{expression,awaitPromise:true,returnByValue:true,userGesture:true});
    if (out.exceptionDetails) throw Error(out.exceptionDetails.exception?.description ?? out.exceptionDetails.text);
    return out.result.value;
  };
  const node = selector => "document.querySelector(" + JSON.stringify(selector) + ")";
  const wait = async expression => {
    for (let i=0;i<160;i++) { if (await read(expression)) return; await sleep(70); }
    throw Error(expression + " at " + await read("location.href") + " " + await read("document.querySelector('#content').textContent.slice(-450)") + " " + errors.join("; "));
  };
  const click = async selector => {
    await wait(node(selector) + "?.getClientRects().length && !" + node(selector) + ".disabled");
    await read(node(selector) + ".click()");
  };
  const navigate = address => send("Page.navigate",{url:new URL(address,base).href});
  await send("Page.enable");
  await send("Runtime.enable");
  await send("Network.enable");
  await send("Network.setCacheDisabled",{cacheDisabled:true});
  await send("Emulation.setDeviceMetricsOverride",{width:1366,height:900,deviceScaleFactor:1,mobile:false});
  return {send,read,node,wait,click,navigate,events,errors};
}

const dialog = ".result-dialog";
const session = expression => "import('/game/session.js').then(({session:s})=>" + expression + ")";
const gradeOrder = ["Brilliant", "Great", "Best Move", "Excellent", "Good", "Tricky",
  "Book Move", "Forced Move", "Inaccuracy", "Bad", "Miss", "Blunder"];
async function guest(width) {
  const page = await tab();
  await page.send("Emulation.setDeviceMetricsOverride", { width, height: 850, deviceScaleFactor: 1, mobile: false });
  await page.send("Page.addScriptToEvaluateOnNewDocument", { source: `
    window.resultReviewSearches = 0;
    const post = Worker.prototype.postMessage;
    Worker.prototype.postMessage = function(message, ...rest) {
      if (message?.op === "reviewMove" && !message.payload?.practice) window.resultReviewSearches++;
      return post.call(this, message, ...rest);
    };
  ` });
  await page.navigate("/#chess");
  await page.click("[data-guest]");
  await page.wait(session("s.network"));
  return page;
}
async function resign(page) {
  await page.read("window.confirm=()=>true");
  await page.click('.match-actions [data-action=resign]');
}
async function fixture(page, stats) {
  await page.read(`import('/game/session.js').then(({session:s}) => document.querySelector('#content')
    .dispatchEvent(new CustomEvent('result-move-stats', {detail:{matchId:s.match.matchId,...${JSON.stringify(stats)}}})))`);
}
async function joinRapid(page, control = "10 | 5") {
  await page.click('[data-time-group=Rapid]');
  await page.click(`[data-time="${control}"]`);
  await page.click('.online-actions [data-action="queue"]');
}
try {
  const a = await guest(1366);
  const b = await guest(320);
  await joinRapid(a);
  await joinRapid(b);
  for (const page of [a,b]) await page.wait(session("s.match?.mode==='online'"));
  const white = await a.read(session("s.match.side")) === "w" ? a : b;
  const black = white === a ? b : a;
  await white.click('[data-square="e2"]');
  await white.click('[data-square="e4"]');
  await black.wait(session("s.match.state.board.e4==='wP'"));
  await black.click('[data-square="e7"]');
  await black.click('[data-square="e5"]');
  await white.wait(session("s.match.state.board.e5==='bP'"));
  await white.click('[data-square="g1"]');
  await white.click('[data-square="f3"]');
  await black.wait(session("s.match.state.board.f3==='wN'"));
  await black.click('[data-square="b8"]');
  await black.click('[data-square="c6"]');
  await white.wait(session("s.match.state.board.c6==='bN'"));
  await white.send("Page.bringToFront");
  await white.wait("window.resultReviewSearches>0");
  assert.equal(await white.read("Object.keys(localStorage).some(k=>k.includes(':grade-cache:game:'))"),false);
  for (const page of [a,b]) assert.equal(await page.read(`document.querySelector('${dialog}').open`),false);
  await resign(white);
  for (const page of [a,b]) {
    await page.wait(`document.querySelector('${dialog}').open`);
    await page.send("Page.bringToFront");
    await page.wait("document.querySelector('.result-analytics-status').textContent===''");
    assert.deepEqual(await page.read(`[...document.querySelectorAll(".result-analytics tbody tr")].map(
      row=>[...row.querySelectorAll("td")].reduce((sum,cell)=>sum+Number(cell.textContent),0))`),[2,2]);
    const matchId = await page.read(session("s.match.matchId"));
    await fixture(page, { matchId: matchId + "-old", white: { "Best Move": 22 }, graded: 22, total: 22 });
    assert.notEqual(await page.read("document.querySelector('[data-grade-side=white] [data-grade=\"Best Move\"]').textContent"), "22");
    await fixture(page, { white: { "Best Move": 15, Tricky: 1 }, black: { "Best Move": 15, Blunder: 1 }, graded: 32, settled: 32, total: 32 });
    assert.deepEqual(await page.read("[...document.querySelectorAll('.result-analytics thead th')].map(th=>th.getAttribute('aria-label'))"), gradeOrder);
    assert.deepEqual(await page.read("[...document.querySelectorAll('[data-grade=\"Best Move\"]')].map(cell=>cell.textContent)"), ["15","15"]);
    assert.deepEqual(await page.read("[...document.querySelectorAll('[data-grade=\"Blunder\"]')].map(cell=>cell.textContent)"), ["0","1"]);
    assert.equal(await page.read("document.querySelectorAll('.result-analytics thead svg').length"),gradeOrder.length);
    assert.equal(await page.read("document.querySelector('.result-analytics thead').textContent.trim()"),"");
    assert(await page.read(`(() => {
      const el = document.querySelector('${dialog}');
      const rect = s => el.querySelector(s).getBoundingClientRect();
      const review = rect('[data-action=review]'), again = rect('[data-action=rematch]'), next = rect('[data-action=newOpponent]'), puzzles = rect('[data-action=backPuzzles]');
      return el.scrollWidth <= el.clientWidth && document.documentElement.scrollWidth <= innerWidth &&
        review.top < next.top && Math.abs(review.width - puzzles.width) < 1 && next.top === again.top &&
        next.left < again.left && puzzles.top > again.top;
    })()`));
    assert.equal(await page.read("document.querySelector('.result-actions [data-action=review]').textContent"),"Game Review");
  }
  assert.equal(await white.read("document.querySelector('#match-result-title').textContent"),"Loss");
  assert.equal(await black.read("document.querySelector('#match-result-title').textContent"),"Victory");
  const old = await a.read(session("s.match.matchId"));
  await a.click('.result-dialog [data-action=newOpponent]');
  await a.wait(session("Boolean(s.queue)"));
  const c = await guest(1024);
  await joinRapid(c);
  await c.wait(session("s.match?.mode==='online'"));
  assert.notEqual(await c.read(session("s.match.matchId")),old);
  assert.equal(await c.read(session("s.match.matchId")),await a.read(session("s.match.matchId")));
  assert.deepEqual(await c.read(session("[s.match.baseSeconds,s.match.increment]")),[600,5]);

  await b.click('.result-dialog [data-action=backPuzzles]');
  await b.wait(b.node(".puzzle-library-panel") + "?.getClientRects().length");
  await b.click('[data-action=setup]');
  await b.click('[data-action=start]');
  await b.wait(session("/bot/i.test(s.match?.mode ?? '') && !s.result"));
  await b.click('[data-square="e2"]');
  await b.click('[data-square="e4"]');
  await b.wait(session("Object.values(s.match?.state.history ?? {}).length>1"));
  await resign(b);
  await b.wait("document.querySelector('.result-dialog').open");
  assert.deepEqual(await b.read("[...document.querySelectorAll('.result-followup button:not([hidden])')].map(b=>b.textContent)"),["Back to Puzzles","Rematch"]);
  const oldBot = await b.read(session("s.match.matchId"));
  await b.click('.result-dialog [data-action=rematch]');
  await b.wait(session(`s.match?.matchId!==${JSON.stringify(oldBot)} && /bot/i.test(s.match?.mode ?? '')`));
  assert.equal(await b.read("document.querySelector('.result-dialog').open"),false);
  for (const page of [a,b,c]) assert.deepEqual(page.errors,[]);
  console.log("Online Victory/Loss at 320–1366 px; all 12 icons, separate 15-counts, stale events, same-clock New Match, Back to Puzzles, and Teacher Rematch passed.");
} finally { for (const ws of tabs) ws.close(); }
