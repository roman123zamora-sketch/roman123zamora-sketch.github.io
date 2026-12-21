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
try {
  const a = await tab();
  await a.navigate("/#tools");
  await a.click("[data-guest]");
  await a.click('[data-tool=import]');
  const pgn = `[FEN "r1b1kb1r/p1p2pp1/2p4p/3q4/3PN3/8/PPP2PPP/R1BQK2R w KQkq - 1 12"] 12. O-O`;
  await a.read(`document.querySelector('[data-import] textarea').value=${JSON.stringify(pgn)}`);
  await a.click('[data-import] button[type=submit]');
  await a.click('.chess-workbench .move-history-entry[data-ply="1"]');
  await a.wait("document.querySelector('[data-square=g1] .classification-marker')?.title==='Brilliant'");
  assert(await a.read("document.querySelector('#content').textContent.includes('f1–e1 pins the queen')"));
  assert.deepEqual(a.errors, []);
  console.log("Exact imported game labels 12.O-O Brilliant and describes the verified pin in Chromium.");
} finally { for (const ws of tabs) ws.close(); }
