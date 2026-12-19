// Exercise Rankings and Profile in Chromium against the local server using disposable responses.
import assert from "node:assert/strict";
const base = process.env.EXALTED_QA_ORIGIN ?? "http://127.0.0.1:8334";
assert.match(new URL(base).hostname, /^(127\.0\.0\.1|localhost)$/);
const debuggerUrl = "http://127.0.0.1:" + (process.env.CDP_PORT ?? 9361);
const tab = await fetch(debuggerUrl + "/json/new?about:blank", { method: "PUT" }).then(r => r.json());
const ws = new WebSocket(tab.webSocketDebuggerUrl);
await new Promise(resolve => ws.addEventListener("open", resolve, { once: true }));
const tasks = new Map(), requests = [], errors = [];
let id = 0;
function send(method, params = {}) {
  return new Promise((resolve, reject) => {
    tasks.set(++id, { resolve, reject });
    ws.send(JSON.stringify({ id, method, params }));
  });
}
ws.onmessage = ({ data }) => {
  const packet = JSON.parse(data);
  if (packet.method === "Fetch.requestPaused") requests.push(packet.params);
  if (packet.method === "Runtime.exceptionThrown") errors.push(packet.params.exceptionDetails.text);
  const task = tasks.get(packet.id);
  if (!task) return;
  tasks.delete(packet.id);
  if (packet.error) task.reject(new Error(packet.error.message));
  else task.resolve(packet.result);
};
const read = async expression => {
  const answer = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true, userGesture: true });
  assert(!answer.exceptionDetails, answer.exceptionDetails?.text);
  return answer.result.value;
};
const wait = async condition => {
  for (let i = 0; i < 80; i++) {
    if (await condition()) return;
    await new Promise(r => setTimeout(r, 50));
  }
  throw new Error("Timed out: " + condition);
};
const find = selector => "document.querySelector(" + JSON.stringify(selector) + ")";
const click = selector => read(find(selector) + ".click()");
const query = value => read(`(() => {
  const input = document.querySelector("input[name=q]");
  input.value = ${JSON.stringify(value)};
  input.dispatchEvent(new Event("input", { bubbles: true }));
})()`);
const fulfill = async (requested, code, fixture) => send("Fetch.fulfillRequest", {
  requestId: requested.requestId, responseCode: code,
  responseHeaders: [{ name: "Content-Type", value: "application/json" }],
  body: Buffer.from(JSON.stringify(fixture)).toString("base64"),
});
const take = async () => { await wait(() => requests.length); return requests.shift(); };
const params = req => new URL(req.request.url).searchParams;
const fixture = (username, page = 1) => ({ page, pages: 2, rows: [
  { id: 301, place: 7, username, avatar: "guest", rating: 1700, wins: 7, draws: 2, losses: 1 },
] });
const shown = name => wait(() => read(`document.querySelector("tbody")?.textContent.includes(${JSON.stringify(name)})`));
try {
  await send("Runtime.enable");
  await send("Fetch.enable", { patterns: [{ urlPattern: base + "/api/rankings?*" },
    { urlPattern: base + "/assets/puzzles/index.json" }] });
  await send("Emulation.setDeviceMetricsOverride", { width: 390, height: 844, deviceScaleFactor: 1, mobile: false });
  await send("Page.navigate", { url: base + "/#rankings" });
  await wait(() => read("!!document.querySelector('[data-guest]')"));
  await click("[data-guest]");
  await fulfill(await take(), 200, fixture("BlitzList"));
  await shown("BlitzList");

  // Clear works before Search, with no needless network request.
  await query("UnsubmittedName");
  assert.equal(await read(find("[data-clear]") + ".disabled"), false);
  await click("[data-clear]");
  assert.equal(await read(find("input[name=q]") + ".value"), "");
  assert.equal(requests.length, 0);

  // Pagination keeps keyboard focus and prevents duplicate actions while busy.
  const next = find('[data-jump="1"]');
  await read(next + ".focus()");
  await click('[data-jump="1"]');
  const nextPage = await take();
  assert.equal(params(nextPage).get("page"), "2");
  assert.equal(await read(next + " === document.activeElement"), true);
  assert.equal(await read(find(".ranking-table") + ".getAttribute('aria-busy')"), "true");
  await click('[data-jump="1"]');
  assert.equal(requests.length, 0);
  await fulfill(nextPage, 200, fixture("SecondPage", 2));
  await shown("SecondPage");
  assert.equal(await read(next + " === document.activeElement"), true);
  assert.equal(await read(next + ".getAttribute('aria-disabled')"), "true");

  // Retry reuses the submitted query, without overwriting a new draft.
  await query("Needle");
  await click(".rank-search button[type=submit]");
  const failed = await take();
  assert.equal(params(failed).get("q"), "Needle");
  await fulfill(failed, 503, { error: "Fixture service interrupted." });
  await wait(() => read(find("[data-rank-retry]") + "?.getClientRects().length"));
  await query("Draft");
  await click("[data-rank-retry]");
  const retry = await take();
  assert.equal(params(retry).get("q"), "Needle");
  assert.equal(await read(find("input[name=q]") + ".value"), "Draft");

  // An older error cannot overwrite another category or reveal Retry again.
  await click('[data-category="rapid"]');
  const rapid = await take();
  await fulfill(rapid, 200, fixture("RapidList"));
  await shown("RapidList");
  await fulfill(retry, 503, { error: "Stale fixture failure." });
  await wait(() => read("performance.getEntriesByType('resource').filter(r => r.name.includes('q=Needle') && r.responseEnd).length === 2"));
  assert.equal(await read(find("[data-rank-retry]") + ".hidden"), true);
  assert.equal(await read("document.documentElement.scrollWidth<=innerWidth"), true);
  console.log("Verified Rankings draft clearing, keyboard pagination, retry, stale-response isolation, and width at 390px.");

  const focusRating = find("[data-puzzle-elo]");
  const ratingText = async (value) => wait(() => read(focusRating + "?.textContent === " + JSON.stringify(value)));
  const derive = async (progress) => {
    await read(`import("/game/puzzle-progress.js").then(({savePractice}) => savePractice(${JSON.stringify(progress)}))`);
  };
  const enterProfile = async () => read("location.hash = '#profile'");
  const leaveProfile = async () => {
    await read("location.hash = '#rankings'");
    await fulfill(await take(), 200, fixture("RapidList"));
    await shown("RapidList");
  };
  const ensureNoCatalog = async () => {
    await new Promise(resolve => setTimeout(resolve, 80));
    assert.equal(requests.length, 0);
    assert.equal(await read("performance.getEntriesByType('resource').some(r => r.name.endsWith('/assets/puzzles/index.json'))"), false);
  };

  await enterProfile();
  await ratingText("Unrated");
  await ensureNoCatalog();
  await leaveProfile();

  const progress = { ratings: { checkmate: 400, material: 400 }, rated: [], libraryProgress: { sample: 3 },
    earnedLevel: 0, tacticalLibraryMigrated: true };
  await derive({ ...progress, measuredRatings: { checkmate: 1200, material: 1400 } });
  await enterProfile();
  await ratingText("1300");
  await ensureNoCatalog();
  await leaveProfile();

  await derive(progress);
  await enterProfile();
  const catalog = await take();
  assert.equal(new URL(catalog.request.url).pathname, "/assets/puzzles/index.json");
  await fulfill(catalog, 200, { checkmate: [{ id: "sample", difficulty: 1300 }], material: [] });
  await ratingText("1250–1500");
  assert.deepEqual(errors, []);
  console.log("Verified Profile skips the catalog for unrated and measured progress, and still looks up a legacy Elo range.");
} finally {
  ws.close();
}
