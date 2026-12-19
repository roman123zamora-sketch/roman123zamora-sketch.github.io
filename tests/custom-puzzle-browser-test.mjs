// Run against a disposable local Exalted Chess server and Chromium with remote debugging.
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { puzzleTags } from "../game/puzzle-tags.js";

const base = process.env.EXALTED_QA_ORIGIN ?? "http://127.0.0.1:8337";
assert.match(new URL(base).hostname, /^(127\.0\.0\.1|localhost)$/);
const debuggerUrl = "http://127.0.0.1:" + (process.env.CDP_PORT ?? 9367);
const { webSocketDebuggerUrl } = await fetch(debuggerUrl + "/json/new?about:blank", { method: "PUT" }).then(r => r.json());
const ws = new WebSocket(webSocketDebuggerUrl);
await new Promise(resolve => ws.addEventListener("open", resolve, { once: true }));
const pending = new Map();
let id = 0;
ws.onmessage = ({ data }) => {
  const msg = JSON.parse(data);
  const waiter = pending.get(msg.id);
  if (!waiter) return;
  pending.delete(msg.id);
  msg.error ? waiter.reject(msg.error) : waiter.resolve(msg.result);
};
const send = (method, params = {}) => new Promise((resolve, reject) => {
  pending.set(++id, { resolve, reject });
  ws.send(JSON.stringify({ id, method, params }));
});
const read = async expression => {
  const response = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true, userGesture: true });
  if (response.exceptionDetails) throw Error(response.exceptionDetails.exception?.description ?? response.exceptionDetails.text);
  return response.result.value;
};
const q = selector => "document.querySelector(" + JSON.stringify(selector) + ")";
const wait = async expression => {
  for (let n = 0; n < 150; n++) {
    if (await read(expression)) return;
    await new Promise(resolve => setTimeout(resolve, 70));
  }
  throw Error(expression + " at " + await read("location.href"));
};
const click = async selector => {
  const node = q(selector);
  await wait(node + "?.getClientRects().length && !" + node + ".disabled");
  await read(node + ".click()");
};
const active = (key, compare = "") => "import('/game/puzzle-progress.js').then(m=>m.loadPractice().active?." + key + compare + ")";
const setRange = (min, max) => read(`(() => {
  const f = ${q('[data-mode-panel="custom"]')};
  f.elements.min.value = ${min}; f.elements.max.value = ${max};
  f.elements.max.dispatchEvent(new Event('input', {bubbles:true}));
})()`);
const manifest = JSON.parse(await readFile(new URL("../assets/puzzles/index.json", import.meta.url)));
const pins = [...manifest.checkmate, ...manifest.material].filter(entry => puzzleTags[entry.id]?.includes("pin"));
const sample = pins.find(puzzle => pins.filter(entry => entry.difficulty === puzzle.difficulty).length === 1);
assert(sample);

try {
  await send("Page.enable");
  await send("Runtime.enable");
  await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: false });
  await send("Page.navigate", { url: base + "/#chess/puzzles" });
  await click('[data-mode="signup"]');
  await read(`(() => {
    const form=document.querySelector('.account-gate form');
    form.elements.username.value='CustomPuzzleQA';
    form.elements.password.value='disposable password 956!';
  })()`);
  await click('.account-gate form button[type=submit]');
  await click('[data-mode="custom"]');
  await click('[name=topic][value=pin]');
  const status = q("#custom-puzzle-availability");
  const submit = '[data-mode-panel=custom] button[type=submit]';
  const statement = text => status + "?.textContent.includes(" + JSON.stringify(text) + ")";
  await setRange(sample.difficulty + 1, sample.difficulty);
  await wait(statement("minimum cannot exceed"));
  assert(await read(q(submit) + ".disabled"));
  await setRange(sample.difficulty, sample.difficulty);
  await wait(statement("1 unplayed of 1 matching puzzle"));
  assert.equal(await read(q('[data-topic-count="pin"] > [aria-hidden]') + ".textContent"), "1");
  await click(submit);
  await wait(active("puzzle?.id", "===" + JSON.stringify(sample.id)));
  const attemptId = await read(active("id"));
  await click("[data-hint]");
  await wait(active("hintsUsed", "===1"));

  // Looking at Adaptive or changing tabs is not a consent to abandon the attempt.
  await click('[data-mode="adaptive"]');
  assert.equal(await read(active("id")), attemptId);
  await click('[data-mode="custom"]');
  await wait(q(submit) + ".textContent==='Continue Custom'");
  await click(submit);
  assert.equal(await read(active("id")), attemptId);
  await send("Page.reload");
  await wait(q(submit) + "?.textContent==='Continue Custom' && !" + q(submit) + ".disabled");
  assert.equal(await read(active("id")), attemptId);
  assert.equal(await read(active("hintsUsed")), 1);
  await click("[data-skip]");
  await wait(statement("started all 1 matching"));
  assert(await read(q(submit) + ".disabled"));
  assert(await read("document.documentElement.scrollWidth <= innerWidth"));
  await click('[name=topic][value=pin]');
  const zeroBand = Array.from({ length: 2901 }, (_, i) => i + 100)
    .find(rating => [...manifest.checkmate, ...manifest.material].every(entry => entry.difficulty !== rating));
  assert(zeroBand !== undefined);
  await setRange(zeroBand, zeroBand);
  await wait(statement("No published puzzles match"));
  assert(await read(q(submit) + ".disabled"));
  console.log("Custom Puzzle verified: exact bounds and published counts, save/reload and Continue, filter browsing without abandonment, exhaustion and no-match states on mobile.");
} finally {
  ws.close();
}
