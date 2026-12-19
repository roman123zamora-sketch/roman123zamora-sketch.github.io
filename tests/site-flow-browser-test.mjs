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

const baseline = process.env.EXALTED_QA_BASELINE === "1";
const practiceArchive = urls => urls.some(url => url.endsWith("/tabs/practice-archive.js"));
const session = code => "import('/game/session.js').then(({session:s})=>" + code + ")";
try {
  const a=await tab();
  await a.navigate("/#chess");
  await a.wait(a.node("[data-guest]") + "?.getClientRects().length");
  const transfer = await a.read("performance.getEntriesByType('resource').filter(r=>r.name.endsWith('.js')).map(r=>({url:r.name,bytes:r.encodedBodySize}))");
  assert.equal(practiceArchive(transfer.map(r=>r.url)),baseline);
  console.log((baseline ? "Baseline" : "Optimized") + " cold welcome: " + transfer.length + " JS responses, " + transfer.reduce((n,r)=>n+r.bytes,0) + " JS body bytes before compression");
  if (!baseline) {
    await a.click("[data-guest]");
    await a.wait(a.node(".puzzle-library-panel") + "?.getClientRects().length");
    await a.read("location.hash='#profile'");
    await a.wait(a.node(".profile-insights") + "?.getClientRects().length");
    assert.equal(practiceArchive(await a.read("performance.getEntriesByType('resource').map(r=>r.name)")),false);
    // Delay first Learn request, leave the page, and make sure a late response
    // never overwrites the destination. Reopen Learn without a full reload.
    let paused;
    a.events.set("Fetch.requestPaused", request => { paused=request.requestId; });
    await a.send("Fetch.enable",{patterns:[{urlPattern:base + "/tabs/learn.js"}]});
    await a.read("location.hash='#learn/openings'");
    await a.wait(a.node(".learn-load") + "?.getClientRects().length");
    for(let i=0; !paused && i<25; i++) await sleep(80);
    assert(paused);
    await a.read("location.hash='#chess'");
    await a.wait(a.node(".puzzle-library-panel") + "?.getClientRects().length");
    await a.send("Fetch.continueRequest",{requestId:paused});
    await a.wait("performance.getEntriesByType('resource').some(r=>r.name.endsWith('/tabs/practice-archive.js'))");
    assert.equal(await a.read("!!document.querySelector('.learn-academy')"),false);
    await a.send("Fetch.disable");
    await a.read("location.hash='#learn/openings'");
    await a.wait(a.node("#catalog-title") + "?.textContent === 'Opening library'");
    await a.read("location.hash='#chess'");

    const first = await fetch(base + "/styles/site.css");
    const etag = first.headers.get("etag");
    assert.match(etag,/^W\/".+"$/);
    assert.equal(first.headers.get("cache-control"),"no-cache");
    assert((await first.text()).includes("base.css"));
    for (const validation of [etag, etag.slice(2), "*"]) {
      const same = await fetch(base + "/styles/site.css",{headers:{"If-None-Match":validation}});
      assert.equal(same.status,304);
      assert.equal(await same.text(),"");
    }
    assert.equal((await fetch(base+"/styles/site.css",{headers:{"If-None-Match":'"old-release"'}})).status,200);
    assert.equal((await fetch(base+"/styles/site.css",{method:"HEAD"})).headers.get("etag"),etag);

    await a.click('[data-action=createInvite]');
    const challenge='input[aria-label="Challenge link"]';
    await a.wait(a.node(challenge) + "?.value.includes('invite=')");
    const challengeUrl=await a.read(a.node(challenge) + ".value");
    const b=await tab();
    await b.send("Emulation.setDeviceMetricsOverride",{width:390,height:844,deviceScaleFactor:1,mobile:false});
    await b.navigate(challengeUrl);
    await b.click("[data-guest]");
    for (const page of [a,b]) await page.wait(session("Boolean(s.match?.matchId)"));
    const side=await a.read(session("s.match.side"));
    const white=side==="w" ? a : b, black=side==="w" ? b : a;
    assert.equal(await white.read(session("s.match.matchId")),await black.read(session("s.match.matchId")));
    const square=id => '[data-square="'+id+'"]';
    // Hold a move before it reaches the local service. Its timeout must release
    // pending input without replaying the move or stopping the long-poll stream.
    let stalledMoves=0;
    white.events.set("Fetch.requestPaused", ({requestId,request}) => {
      const action=JSON.parse(request.postData ?? "{}");
      if(action.kind==="move") stalledMoves++;
      else void white.send("Fetch.continueRequest",{requestId});
    });
    await white.send("Fetch.enable",{patterns:[{urlPattern:base+"/api/action"}]});
    await white.click(square("e2"));
    await white.click(square("e4"));
    await white.wait(session("s.movePending"));
    await white.wait(session('!s.movePending && s.notice.includes("wasn’t confirmed")'));
    assert.equal(stalledMoves,1);
    for (const page of [a,b]) assert(await page.read(session('s.match.state.board.e2==="wP" && s.match.state.turn==="w"')));
    await white.send("Fetch.disable");
    white.events.delete("Fetch.requestPaused");
    await white.click(square("e2"));
    await white.click(square("e4"));
    for (const page of [a,b]) await page.wait(session('s.match.state.board.e4==="wP" && s.match.state.turn==="b"'));
    await black.click(square("e7"));
    await black.click(square("e5"));
    for (const page of [a,b]) await page.wait(session('s.match.state.board.e5==="bP" && s.match.state.turn==="w"'));
    await white.read("window.confirm=()=>true");
    await white.click('.match-actions [data-action=resign]');
    for (const page of [a,b]) await page.wait(session("Boolean(s.result)"));
    console.log("Two browser guests recovered from a stalled move, synchronized play, and finished a challenge.");

    await a.read("document.querySelector('.result-dialog')?.close()");
    await b.read("document.querySelector('.result-dialog')?.close()");
    await a.read("location.hash='#chess/battle'");
    await a.wait(a.node("[data-battle-create]") + "?.getClientRects().length");
    await a.read("document.querySelector('[data-battle-create]').elements.seats.value='3'");
    await a.click('[data-battle-create] button[type=submit]');
    await a.wait(a.node("[data-invite-link]") + "?.value.includes('/battle/')");
    const battleUrl=await a.read(a.node("[data-invite-link]") + ".value");
    await b.read("location.hash="+ JSON.stringify(new URL(battleUrl).hash));
    for (const page of [a,b]) await page.wait(page.node("[data-lobby-count]") + "?.textContent.includes('2/3')");
    await a.click("[data-vote]");
    await b.click("[data-vote]");
    for (const page of [a,b]) {
      await page.wait(page.node("[data-battle-board-label]") + "?.textContent.includes('Puzzle 1')");
      assert(await page.read("document.documentElement.scrollWidth<=innerWidth"));
    }
    await b.click("[data-battle-leave]");
    await b.wait("location.hash==='#chess/puzzles'");
    assert.deepEqual(a.errors,[]);
    assert.deepEqual(b.errors,[]);
    console.log("Two-player Puzzle Battle creation, invitation, voting, start, and leave passed.");

    await b.click('[data-mode=custom]');
    await b.click('[data-mode-panel=custom] input[value=pin]');
    await b.click('[data-mode-panel=custom] button[type=submit]');
    await b.wait(b.node('.puzzle-hearts') + '?.getClientRects().length');
    assert(await b.read("document.documentElement.scrollWidth<=innerWidth"));
    await b.click('[data-hint]');
    await b.wait(b.node('.square.best-move-from') + '?.getClientRects().length');
    await b.click('[data-skip]');
    await b.wait(b.node('[data-hint]') + '?.disabled===false');
    await b.read("location.hash='#tools'");
    await b.click('[data-tool=import]');
    await b.read(`document.querySelector('[data-import] textarea').value="1. e4 e5 2. Nf3 *"`);
    await b.click('[data-import] button[type=submit]');
    await b.wait(b.node('.chess-workbench .move-history-entry') + '?.getClientRects().length');
    for (let i=0;i<3;i++) await b.click('[data-step="1"]');
    await b.wait(b.node('[data-square=f3] .chess-piece') + '?.getClientRects().length');
    const malformed='[White "First"] 1. e4 e5\n[White "Second"] 1. d4 d5';
    await b.read(b.node('[data-import] textarea')+".value="+JSON.stringify(malformed));
    await b.click('[data-import] button[type=submit]');
    await b.wait(b.node('[data-status]') + '?.textContent.includes("one PGN game at a time")');
    assert.equal(await b.read(b.node('[data-import] textarea')+".value"),malformed);
    assert(await b.read("!!"+b.node('[data-square=f3] .chess-piece')));
    await b.click('[data-tool=analysis]');
    await b.wait(b.node('[data-square=e2] .chess-piece') + '?.getClientRects().length');
    console.log("Custom Pin puzzle filters, hint/skip, PGN import, and Analysis passed.");

    const d=await tab();
    await d.navigate("/#profile");
    const accountForm = async (mode) => {
      await d.click('[data-mode='+mode+']');
      await d.read(`(()=>{
        const form=document.querySelector('.account-gate form');
        form.elements.username.value='QAFlowPlayer';
        form.elements.password.value='local-only password 14!';
      })()`);
      await d.click('.account-gate form button[type=submit]');
      await d.wait(d.node('.profile-identity h1') + '?.textContent==="QAFlowPlayer"');
    };
    await accountForm("signup");
    assert.equal(await d.read("document.querySelectorAll('.profile-stats dd').length"),5);
    await d.send("Page.reload");
    await d.wait(d.node('.profile-identity h1') + '?.textContent==="QAFlowPlayer"');
    await d.click("#logout");
    await d.wait(d.node("[data-guest]") + "?.getClientRects().length");
    await accountForm("login");
    assert.deepEqual(d.errors,[]);
    console.log("Local signup, automatic session restore, logout, login and profile ratings passed.");
    await d.click("#logout");
    await d.wait(d.node("[data-guest]") + "?.getClientRects().length");

    const c=await tab();
    let joins=0;
    c.events.set("Fetch.requestPaused", () => { joins++; }); // let the first join hang
    await c.send("Fetch.enable",{patterns:[{urlPattern:base+"/api/join"}]});
    await c.navigate("/#chess");
    const now=Date.now();
    await c.click("[data-guest]");
    await c.wait(c.node(".puzzle-library-panel") + "?.getClientRects().length");
    const elapsed=Date.now()-now;
    assert.equal(joins,1);
    assert(elapsed >= 4900 && elapsed < 10500, elapsed);
    assert.equal(await c.read(session("s.network")),false);
    await c.click('[data-action=setup]');
    await c.click('[data-action=start]');
    await c.wait(c.node('.match[data-seated] [data-square=e2]')+"?.getClientRects().length");
    assert.deepEqual(c.errors,[]);
    console.log("A deliberately stalled guest connection opened offline play in " + elapsed + " ms and started a Teacher game.");
  }
} finally { for (const ws of tabs) ws.close(); }
