// Real local server and Chromium: no public games, accounts, or fixtures modified.
import assert from "node:assert/strict";
const base = process.env.EXALTED_QA_ORIGIN ?? "http://127.0.0.1:8334";
assert.match(new URL(base).hostname, /^(127\.0\.0\.1|localhost)$/);
const debuggerUrl = "http://127.0.0.1:" + (process.env.CDP_PORT ?? 9361);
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

const session = code => "import('/game/session.js').then(({session:s})=>" + code + ")";
const gradeCache = "Object.keys(localStorage).find(k=>k.startsWith(window.testGradePrefix))";
const square = id => '[data-square="'+id+'"]';
const summary = '.result-dialog[open] .result-analytics';
const calls = "window.reviewGradeSearches";
try {
  const a = await tab();
  await a.send("Page.addScriptToEvaluateOnNewDocument",{source: `
    window.reviewGradeSearches = 0;
    const post = Worker.prototype.postMessage;
    Worker.prototype.postMessage = function(message, ...more) {
      if (message?.op === "reviewMove" && !message.payload?.practice) window.reviewGradeSearches++;
      return post.call(this, message, ...more);
    };
  `});
  await a.navigate("/#chess");
  await a.click("[data-mode=signup]");
  const name = "QAResult" + Date.now().toString(36);
  await a.read(`(()=>{
    const form=document.querySelector('.account-gate form');
    form.elements.username.value=${JSON.stringify(name)};
    form.elements.password.value="Local only test password!";
  })()`);
  await a.click('.account-gate form button[type=submit]');
  await a.wait(session("!!s.account"));
  await a.read("import('/game/session.js').then(m=>{window.testGradePrefix=m.accountStorageKey('exalted-review-grades')+':grade-cache:game:'})");
  const prefix = await a.read("window.testGradePrefix");
  await a.click("[data-action=setup]");
  await a.click("[data-action=start]");
  await a.wait(session('s.match?.mode==="bot" && !s.result'));
  await a.click(square("e2"));
  await a.click(square("e4"));
  await a.wait(session("Object.values(s.match.state.history).length===2"));
  await a.wait(gradeCache);
  assert.equal(await a.read(a.node(summary)+"!==null"),false,"analytics is not exposed in the live popup");
  assert(await a.read(calls)>0,"Teacher background grading should have run prior to the result");
  await a.read("window.confirm=()=>true");
  await a.click('.match-actions [data-action=resign]');
  await a.wait(a.node(summary)+"?.getClientRects().length");
  await a.wait(a.node(".result-analytics-status")+"?.textContent===''");
  const tally = await a.read(`Object.fromEntries([...document.querySelectorAll("${summary} tbody tr")].map(row=>[row.dataset.gradeSide,[...row.querySelectorAll("td")].reduce((sum,cell)=>sum+Number(cell.textContent),0)]))`);
  assert.deepEqual(tally,{ white:1,black:1 });
  assert.deepEqual(await a.read(`[...document.querySelectorAll("${summary} thead th")].map(h=>h.getAttribute("aria-label"))`),
    ["Brilliant","Great","Best Move","Excellent","Good","Tricky","Book Move","Forced Move","Inaccuracy","Bad","Miss","Blunder"]);
  assert.deepEqual(await a.read(`[...document.querySelectorAll(".result-dialog .result-followup button:not([hidden])")].map(b=>b.textContent)`),
    ["Back to Puzzles","Rematch"]);
  for (const width of [320, 390, 768, 1366]) {
    await a.send("Emulation.setDeviceMetricsOverride",{width,height:844,deviceScaleFactor:1,mobile:false});
    assert(await a.read(a.node(summary)+".scrollWidth<="+a.node(summary)+".clientWidth"));
  }
  const searches = await a.read(calls);
  await a.click(".result-dialog [data-action=review]");
  await a.wait(a.node(".review-controls")+"?.getClientRects().length");
  assert.equal(await a.read(calls),searches,"Game Review must reuse both completed grades");
  await a.read("location.hash='#profile'");
  await a.wait(a.node("[data-open-replay]")+"?.getClientRects().length");
  await a.send("Page.reload");
  await a.wait(a.node("[data-open-replay]")+"?.getClientRects().length");
  await a.click("[data-open-replay]");
  await a.wait(a.node(".profile-replay")+"?.getClientRects().length");
  assert.equal(await a.read(calls),0,"saved Game Review must not re-search completed plies after a full reload");
  await a.read("location.hash='#chess'");
  await a.wait(a.node("[data-action=setup]")+"?.getClientRects().length");
  await a.read("location.hash='#profile'");
  await a.wait(a.node("[data-delete-match]")+"?.getClientRects().length");
  await a.read("window.confirm=()=>true");
  await a.click("[data-delete-match]");
  await a.wait("!Object.keys(localStorage).some(k=>k.startsWith("+JSON.stringify(prefix)+"))");
  assert.deepEqual(a.errors,[]);
  console.log("Teacher live prep, two-sided twelve-badge counts, four widths, immediate review, refresh reuse, and confirmed history deletion passed.");
} finally { for (const ws of tabs) ws.close(); }
