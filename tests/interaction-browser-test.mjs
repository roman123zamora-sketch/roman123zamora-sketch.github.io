// Run with a local match server and a Chromium CDP port. Example:
// EXALTED_QA_ORIGIN=http://127.0.0.1:8334 CDP_PORT=9361 node tests/interaction-browser-test.mjs
import assert from "node:assert/strict";

const origin = process.env.EXALTED_QA_ORIGIN ?? "http://127.0.0.1:8334";
if (!new URL(origin).hostname.match(/^(localhost|127\.0\.0\.1)$/)) throw Error("Use a local test server.");
const tabs = await fetch(`http://127.0.0.1:${process.env.CDP_PORT ?? 9361}/json/list`).then(response => response.json());
const socket = new WebSocket(tabs.find(tab => tab.type === "page").webSocketDebuggerUrl);
await new Promise(resolve => socket.addEventListener("open", resolve, { once: true }));
let id = 0;
const inflight = new Map(), errors = [];
socket.onmessage = ({ data }) => {
  const message = JSON.parse(data), job = inflight.get(message.id);
  if (job) {
    inflight.delete(message.id);
    if (message.error) job.reject(message.error);
    else job.resolve(message.result);
  }
  if (message.method === "Runtime.exceptionThrown") errors.push(message.params.exceptionDetails.exception?.description ?? message.params.exceptionDetails.text);
};
const send = (method, params = {}) => new Promise((resolve, reject) => {
  inflight.set(++id, { resolve, reject });
  socket.send(JSON.stringify({ id, method, params }));
});
const run = async expression => {
  const m = await send("Runtime.evaluate", { expression, returnByValue: true, awaitPromise: true, userGesture: true });
  if (m.exceptionDetails) throw Error(m.exceptionDetails.exception?.description ?? m.exceptionDetails.text);
  return m.result.value;
};
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const wait = async expression => {
  for (let i = 0; i < 150; i++) {
    if (await run(expression)) return;
    await sleep(65);
  }
  throw Error("Timed out: " + expression + "; " + errors.join(",") + "; " + await run(`JSON.stringify({page:location.hash,over:document.querySelector("[data-drag-over]")?.dataset.square,ghost:!!document.querySelector(".pointer-piece"),selected:document.querySelector(".square.selected")?.dataset.square,targets:[...document.querySelectorAll(".square.target")].map(a=>a.dataset.square)})`));
};
const sel = selector => "document.querySelector(" + JSON.stringify(selector) + ")";
const sq = name => `[data-square="${name}"]`;
async function target(selector) {
  await wait(sel(selector) + "?.getClientRects().length");
  return run(`(()=> { const node=${sel(selector)}; node.scrollIntoView({block:"nearest"}); const r=node.getBoundingClientRect(); return {x:r.x+r.width/2,y:r.y+r.height/2}; })()`);
}
const has = (square, name) => sel(sq(square) + " .chess-piece") + `?.dataset.art === "${name}"`;
const sendMouse = (type, p, button = "none", buttons = 0) => send("Input.dispatchMouseEvent", { type, ...p, button, buttons, clickCount: type === "mouseMoved" ? 0 : 1 });
const pointerIn = p => sendMouse("mouseMoved", p);
const mouseDown = p => sendMouse("mousePressed", p, "left", 1);
const mouseMove = p => sendMouse("mouseMoved", p, "none", 1);
const mouseUp = p => sendMouse("mouseReleased", p, "left");
const click = async selector => { const p = await target(selector); await pointerIn(p); await mouseDown(p); await mouseUp(p); };
async function pressKey(key, code = key) {
  const native = { ArrowUp: 38, Enter: 13, Escape: 27 }[key];
  await send("Input.dispatchKeyEvent", { type: "keyDown", key, code, windowsVirtualKeyCode: native, ...(key === "Enter" ? {text:"\r",unmodifiedText:"\r"} : {}) });
  await send("Input.dispatchKeyEvent", { type: "keyUp", key, code, windowsVirtualKeyCode: native });
}

try {
  await send("Page.enable");
  await send("Runtime.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: 1366, height: 900, deviceScaleFactor: 1, mobile: false });
  // Observe Web Audio playback from real board inputs, without replacing the audio engine.
  await send("Page.addScriptToEvaluateOnNewDocument", { source: `
    globalThis.qaAudio = [];
    const start = AudioBufferSourceNode.prototype.start;
    AudioBufferSourceNode.prototype.start = function (...args) {
      const result = start.apply(this, args);
      if (this.buffer) globalThis.qaAudio.push(this.buffer.length);
      return result;
    };
  ` });
  await send("Page.navigate", { url: origin + "/#chess/self" });
  await click("[data-guest]");
  await wait(has("e2", "p-white"));
  await wait(sel(sq("e2") + ".drag-enabled") + "?.matches('button')");

  const center = await target(sq("e2"));
  const from = { x: center.x + 16, y: center.y - 14 };
  const to = await target(sq("e4"));
  await pointerIn(from);
  await mouseDown(from);
  await mouseMove(to);
  await wait(sel(sq("e4") + "[data-drag-over].target"));
  assert.equal(await run("document.querySelectorAll('.drag-ghost').length"), 1);
  assert.equal(await run(`(()=>{const r=document.querySelector(".drag-ghost").getBoundingClientRect(); return Math.abs(r.x+r.width/2-${to.x})<2 && Math.abs(r.y+r.height/2-${to.y})<2;})()`), true);
  await mouseUp(to);
  await wait(has("e4", "p-white"));
  const soundFrames = name => run(`import("/game/soft-digital-sounds.js").then(m=>m.digitalSample(${JSON.stringify(name)}).samples.length)`);
  const moveFrames = await soundFrames("move");
  const captureFrames = await soundFrames("capture");
  const illegalFrames = await soundFrames("illegal");
  await wait(`qaAudio.includes(${moveFrames})`);
  await wait("!document.querySelector('.pointer-piece,[data-drag-over]')");
  assert.equal(await run("document.querySelectorAll('.move-history-entry').length"), 1);

  // Invalid drop returns to its square without committing a second move.
  await run("qaAudio.length=0");
  const badFrom = await target(sq("e7")), badTo = await target(sq("a5"));
  await pointerIn(badFrom);
  await mouseDown(badFrom);
  await mouseMove(badTo);
  await wait(sel(sq("a5") + "[data-drag-over]"));
  await mouseUp(badTo);
  await wait("!document.querySelector('.pointer-piece,[data-drag-over]')");
  assert.equal(await run(has("e7", "p-black")), true);
  await wait(`qaAudio.includes(${illegalFrames})`);
  assert.equal(await run("document.querySelectorAll('.move-history-entry').length"), 1);

  // Keyboard remains independent of the drag's click suppression.
  await run(sel(sq("e7")) + ".focus()");
  await pressKey("Enter");
  await wait(sel(sq("e5") + ".target"));
  await run(sel(sq("e5")) + ".focus()");
  await pressKey("Enter");
  await wait(has("e5", "p-black"));
  assert.equal(await run("document.querySelectorAll('.move-history-entry').length"), 2);

  // Actual emulated touch drag, then tap-to-move with reduced motion.
  await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: false });
  await send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 1 });
  await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });
  const touch = (type, p) => send("Input.dispatchTouchEvent", { type, touchPoints: p ? [{ ...p, id: 1 }] : [] });
  const touchFrom = await target(sq("g1")), touchTo = await target(sq("f3"));
  await touch("touchStart", touchFrom);
  await touch("touchMove", touchTo);
  await wait(sel(sq("f3") + "[data-drag-over].target"));
  assert.equal(await run("matchMedia('(prefers-reduced-motion: reduce)').matches"), true);
  assert.equal(await run("document.querySelector('.pointer-piece').getAnimations().length"), 0);
  await touch("touchEnd");
  await wait(has("f3", "n-white"));
  await wait("!document.querySelector('.pointer-piece,[data-drag-over]')");

  const tap = async square => { await touch("touchStart", await target(sq(square))); await touch("touchEnd"); };
  await tap("b8");
  await wait(sel(sq("c6") + ".target"));
  await tap("c6");
  await wait(has("c6", "n-black"));
  assert.equal(await run("document.querySelectorAll('.move-history-entry').length"), 4);

  // Cancelling mid-drag leaves no overlay or mouse/touch state behind.
  await touch("touchStart", await target(sq("d2")));
  await touch("touchMove", await target(sq("d4")));
  await wait(sel(".pointer-piece"));
  await touch("touchCancel");
  await wait("!document.querySelector('.pointer-piece,[data-drag-over],[data-drag-origin]')");
  assert.equal(await run(has("d2", "p-white")), true);
  // Shared controls keep their hotspot and visibly depress without shifting layout.
  await send("Emulation.setTouchEmulationEnabled", { enabled: false });
  await send("Emulation.setDeviceMetricsOverride", { width: 1366, height: 900, deviceScaleFactor: 1, mobile: false });
  await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "no-preference" }] });
  const settings = await target("#settings");
  await pointerIn(settings);
  await mouseDown(settings);
  await wait(sel("#settings") + ".hasAttribute('data-cursor-pressed')");
  await wait("getComputedStyle(" + sel("#settings") + ").scale === '0.98'");
  await mouseUp(settings);
  await wait(sel("#settings-dialog") + ".open");
  assert.equal(await run(sel("#settings") + ".hasAttribute('data-cursor-pressed')"), false);
  await click('input[name="muted"]');
  assert.equal(await run(sel("[data-test-sound]") + ".disabled"), true);
  await pressKey("Escape");
  await wait("!" + sel("#settings-dialog") + ".open");
  await run("qaAudio.length=0");
  await click(sq("d2"));
  await click(sq("d4"));
  await wait(has("d4", "p-white"));
  assert.deepEqual(await run("qaAudio"), []);
  await click("#settings");
  await click('input[name="muted"]');
  await click("[data-test-sound]");
  await wait(`qaAudio.includes(${moveFrames})`);
  await pressKey("Escape");
  await wait("!" + sel("#settings-dialog") + ".open");
  await run("qaAudio.length=0");
  await click(sq("e5"));
  await click(sq("d4"));
  await wait(has("d4", "p-black"));
  await wait(`qaAudio.includes(${captureFrames})`);

  // Palette pieces use the same responsive drag paint path.
  await click('.topbar nav a[href="#tools"]');
  await click("[data-tool=editor]");
  await wait(sel('[data-palette=w] [aria-label="White queen"]') + "?.disabled===false");
  const queen = await target('[data-palette=w] [aria-label="White queen"]');
  const empty = await target(sq("e4"));
  await pointerIn(queen);
  await mouseDown(queen);
  await wait(sel(".drag-ghost"));
  await mouseMove(empty);
  await mouseUp(empty);
  await wait(has("e4", "q-white"));
  await wait("!document.querySelector('.pointer-piece')");

  // Learn's apple exercises still accept drag-and-drop.
  await click('.topbar nav a[href="#learn"]');
  await click("[data-category=Basics]");
  await click('[data-catalog-action=lesson][data-bank-entry^="piece-0/"]');
  await wait(sel(".movement-workspace .drag-enabled") + "?.tagName === 'BUTTON'");
  const lessonFrom = await run(sel(".movement-workspace .drag-enabled") + ".dataset.square");
  const apple = await run(sel(".movement-workspace .lesson-apple") + ".parentElement.dataset.square");
  const piece = await run(sel(sq(lessonFrom)+" .chess-piece") + ".dataset.art");
  const a = await target(sq(lessonFrom)), b = await target(sq(apple));
  await pointerIn(a); await mouseDown(a); await mouseMove(b);
  await wait(sel(".drag-ghost"));
  await mouseUp(b);
  await wait(has(apple, piece));
  // Adaptive still shows the intended move and accepts a drag on that board.
  await run("location.hash='#chess/puzzles'");
  await click("[data-start-adaptive]");
  await wait(sel("[data-hint]") + "?.disabled===false");
  await click("[data-hint]");
  await wait(sel(".square.best-move-from") + "?.dataset.square");
  await click("[data-hint]");
  await wait(sel(".square.best-move-to") + "?.dataset.square");
  const puzzleFrom = await run(sel(".square.best-move-from") + ".dataset.square");
  const puzzleTo = await run(sel(".square.best-move-to") + ".dataset.square");
  const grip = await target(sq(puzzleFrom)), landing = await target(sq(puzzleTo));
  await pointerIn(grip); await mouseDown(grip); await mouseMove(landing);
  await wait(sel(sq(puzzleTo) + "[data-drag-over].target"));
  await mouseUp(landing);
  await wait("!document.querySelector('.pointer-piece,[data-drag-over]')");
  assert.deepEqual(errors, []);
  console.log("Mouse drag, legal hover, invalid return, keyboard, touch tap/drag, cancel, reduced motion, button feedback, editor palette, Learn, Adaptive, and move/capture audio with mute passed.");
} finally { socket.close(); }
