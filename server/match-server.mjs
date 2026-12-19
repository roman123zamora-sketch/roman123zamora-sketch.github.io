import { supportedAttemptCategory } from "../game/practice-categories.js";
import { resetPreviousSeason } from "../game/match-season.js";
import { timeChoices } from "../game/time-controls.js";
import { defaultTabOrder, normalizeTabOrder } from "../game/tab-order.js";
import { checkName, checkPassword, hashPassword, nameKey, newToken, passwordMatches, publicProfile, rankings, sessionKey } from "./accounts.mjs";
import { createHash, randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { openProfileStore } from "./profile-store.mjs";
import { createServer } from "node:http";
import { homedir } from "node:os";
import { extname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createPuzzleBattles } from "./puzzle-battles.mjs";
import { createRuntime } from "../game/luau-runtime.js";

const root = fileURLToPath(new URL("../", import.meta.url));
const dataFile = resolve(process.env.EXALTED_DATA ?? resolve(homedir(), ".exalted-chess", "profiles.json"));
const publicOrigins = new Set((process.env.EXALTED_SITE_ORIGIN ?? "").split(",").map(origin => origin.trim()).filter(Boolean));
const files = /^(?:index\.html|assets\/(?:[a-z0-9-]+\.svg|blueprint-paper\.webp|pieces\/(?:custom-game|(?:white|black|red|blue|yellow|green|gray)-[kqbnrp])\.svg|puzzles\/(?:index|archive|(?:checkmate|material)\/[0-9]+)\.json)|styles\/[a-z0-9-]+\.css|(?:ui|tabs)\/[a-z0-9-]+\.js|game\/(?:[a-z0-9-]+\.(?:js|luau)|(?:rules|engine)\/[a-z0-9-]+\.luau|vendor\/(?:luau-web\.js|lib\/[a-z0-9-]+\.js)))$/;
const actions = new Set([
  "profile", "avatar", "clearBotHistory", "deleteHistoryMatch", "equipBoard", "bot", "queue", "challenge",
  "challengeRespond", "createInvite", "createCustomInvite", "joinInvite", "leaveInvite", "move", "claimDraw", "reset", "legal", "undo", "resign", "abort", "leave", "cancelQueue",
  "rematch", "rematchRespond", "rematchCancel", "timePresence", "guidedRequest", "guidedResponse"
]);
const types = { ".html": "text/html; charset=utf-8", ".css": "text/css; charset=utf-8", ".js": "text/javascript; charset=utf-8", ".svg": "image/svg+xml", ".webp": "image/webp", ".json": "application/json; charset=utf-8" };
const runtime = await createRuntime(path => readFile(resolve(root, "game", path), "utf8"));
const catalog = await runtime("catalog");
let battleVerifier, battleIndex;
const puzzleBattles = createPuzzleBattles({
  readIndex: () => battleIndex ??= readFile(resolve(root, "assets/puzzles/index.json"), "utf8").then(JSON.parse).catch(error => {
    battleIndex = undefined;
    throw error;
  }),
  readPuzzle: async entry => JSON.parse(await readFile(resolve(root, "assets/puzzles", entry.category, entry.id + ".json"), "utf8")),
  verifyAlternative: async data => {
    battleVerifier ??= createRuntime(path => readFile(resolve(root, "game", path), "utf8"), { puzzleOnly: true });
    return (await battleVerifier)("puzzleAlternative", 0, 0, data);
  }
});

const store = await openProfileStore(dataFile, process.env.EXALTED_DATABASE_URL);
const saved = store.data;
let nextId = Math.max(0, ...Object.values(saved).map(entry => entry.id));
// Only registered profiles belong in the persistent store.
const legacyGuests = Object.keys(saved).filter(key => !saved[key]?.username);
for (const key of legacyGuests) delete saved[key];
let migrated = legacyGuests.length > 0;
for (const entry of Object.values(saved)) {
  const profile = resetPreviousSeason(entry.profile);
  if (profile === entry.profile) continue;
  entry.profile = profile;
  migrated = true;
}
if (migrated) await store.write(JSON.stringify(saved));

const live = new Map();
const guests = new Map();
const accountByName = new Map(Object.values(saved).filter(entry => entry.username).map(entry => [nameKey(entry.username), entry]));
const accountsById = new Map(Object.values(saved).filter(entry => entry.username).map(entry => [entry.id, entry]));
const sessions = new Map();
for (const entry of accountsById.values()) {
  for (const [hash, expires] of Object.entries(entry.sessions ?? {})) if (expires > Date.now()) sessions.set(hash, entry);
}
const attempts = new Map();
const sessionDuration = 30 * 86400_000;

function allowedAttempt(request) {
  const key = process.env.RENDER === "true" ? String(request.headers["x-forwarded-for"] ?? "").split(",").at(-1).trim()
    : request.socket.remoteAddress;
  const now = Date.now();
  for (const [address, attempt] of attempts) if (attempt.until <= now) attempts.delete(address);
  const attempt = attempts.get(key) ?? { until: now + 60000, count: 0 };
  attempts.set(key, attempt);
  return ++attempt.count <= 15;
}

function authorized(token) {
  const hash = sessionKey(token);
  const entry = sessions.get(hash);
  if (entry?.sessions[hash] > Date.now()) return entry;
  return guests.get(token) ?? null;
}

function issueSession(entry) {
  const token = newToken();
  const hash = sessionKey(token);
  entry.sessions ??= {};
  for (const [old, expiry] of Object.entries(entry.sessions)) {
    if (expiry <= Date.now() || Object.keys(entry.sessions).length >= 12) {
      delete entry.sessions[old];
      sessions.delete(old);
    }
  }
  entry.sessions[hash] = Date.now() + sessionDuration;
  sessions.set(hash, entry);
  return token;
}
let transactions = Promise.resolve();
let writes = Promise.resolve();

function wakePolls(user) {
  for (const wake of user.polls) wake();
}

function transact(callback) {
  const result = transactions.then(callback);
  transactions = result.catch(() => {});
  return result;
}

function persist() {
  const snapshot = JSON.stringify(saved);
  writes = writes.catch(() => {}).then(() => store.write(snapshot));
  return writes;
}

async function dispatch(op, id, first, second) {
  const result = await runtime(op, Date.now() / 1000, id, first, second);
  if (op === "replay") return result;
  let changed = false;
  for (const event of Object.values(result)) {
    const user = live.get(event.user);
    if (!user) continue;
    if (event.kind === "save") {
      user.account.profile = event.data;
      if (user.account.username) changed = true;
    } else {
      if (event.kind === "state") {
        const { mode, variant, baseSeconds, increment } = event.data;
        user.activeControl = mode === "online" && Number.isFinite(baseSeconds) ? { variant, control: `${baseSeconds / 60} | ${increment}` } : undefined;
      } else if (event.kind === "result") user.activeControl = undefined;
      user.events.push({ id: ++user.cursor, kind: event.kind, data: event.data });
      if (user.events.length > 500) user.events.shift();
      wakePolls(user);
    }
  }
  if (changed) await persist();
}

async function dropPlayer(user) {
  try { await dispatch("leave", user.id); }
  finally {
    if (user.account.guestToken) guests.delete(user.account.guestToken);
    live.delete(user.id);
    wakePolls(user);
  }
}

async function attachPlayer(account) {
  let user = live.get(account.id);
  if (!user) {
    user = { id: account.id, account, seen: Date.now(), cursor: 0, events: [], polls: new Set(), name: account.username ?? `Player ${account.id}` };
    live.set(user.id, user);
    await dispatch("join", user.id, user.name, account.profile);
  } else {
    user.seen = Date.now();
    await dispatch("action", user.id, "resume");
  }
  return { catalog, account: account.username ? { id: account.id, username: account.username, tabOrder: account.tabOrder, avatar: account.profile?.avatar } : null };
}

async function jsonBody(request, limit = 32_000) {
  let size = 0;
  const chunks = [];
  for await (const part of request) {
    size += part.length;
    if (size > limit) throw Object.assign(new Error("Request too large"), { status: 413 });
    chunks.push(part);
  }
  try { return JSON.parse(Buffer.concat(chunks)); }
  catch { throw Object.assign(new Error("Invalid JSON"), { status: 400 }); }
}

function respond(response, code, body) {
  response.writeHead(code, { "Content-Type": "application/json", "Cache-Control": "no-store" });
  response.end(JSON.stringify(body));
}

function selectData(kind, data) {
  const input = data && typeof data === "object" ? data : {};
  const address = value => typeof value === "string" && /^[a-n](?:[1-9]|1[0-4])$/.test(value) ? value : undefined;
  const rating = value => {
    if (value === "Max") return value;
    const parsed = typeof value === "string" && /^\d{3,4}$/.test(value) ? Number(value) : value;
    return Number.isFinite(parsed) ? Math.max(200, Math.min(3000, parsed)) : 1000;
  };
  const number = value => Number.isSafeInteger(value) ? value : undefined;
  const context = {
    matchId: typeof input.matchId === "string" ? input.matchId.slice(0, 64) : undefined,
    revision: number(input.revision)
  };
  const timer = { baseSeconds: number(input.baseSeconds), increment: number(input.increment) };
  switch (kind) {
    case "claimDraw":
    case "move":
      if (kind === "claimDraw" && data == null) return undefined;
      return { ...context, from: address(input.from), to: address(input.to), promotion: ["Q", "R", "B", "N"].includes(input.promotion) ? input.promotion : undefined,
        premove: kind === "move" && input.premove === true };
    case "legal": return { ...context, from: address(input.from), requestId: number(input.requestId) };
    case "avatar": return typeof input.avatar === "string" && /^(?:guest|[wb][PNBRQK])$/.test(input.avatar) ? input.avatar : undefined;
    case "bot": return { side: input.side === "b" ? "b" : "w", rating: rating(input.rating), botMode: input.botMode === "guided" ? "guided" : "play" };
    case "deleteHistoryMatch": case "equipBoard": return { id: typeof input.id === "string" ? input.id.slice(0, 48) : undefined };
    case "queue": return { ...timer, newOpponent: input.newOpponent === true };
    case "createInvite": return { ...timer, guided: input.guided === true, code: randomUUID() };
    case "createCustomInvite": {
      const board = input.setup?.board;
      const entries = board && typeof board === "object" && !Array.isArray(board) ? Object.entries(board) : [];
      const valid = entries.length <= 64 && entries.every(([square, piece]) =>
        /^[a-h][1-8]$/.test(square) && typeof piece === "string" && /^[wb][PNBRQK]$/.test(piece));
      return {
        custom: true, code: randomUUID(),
        features: Object.fromEntries(["eval", "grades", "undo", "reset", "hide", "hideGrades"]
          .map(key => [key, input.features?.[key] === true])),
        hostSide: ["w", "b"].includes(input.hostSide) ? input.hostSide : undefined,
        setup: valid ? { board: Object.fromEntries(entries), turn: ["w", "b"].includes(input.setup?.turn) ? input.setup.turn : undefined } : undefined
      };
    }
    case "guidedRequest": return { ...context, request: ["undo", "reset", "hide", "hideGrades"].includes(input.request) ? input.request : undefined };
    case "guidedResponse": return { ...context, requestId: typeof input.requestId === "string" ? input.requestId.slice(0, 64) : undefined, accept: input.accept === true };
    case "joinInvite": return {
      code: typeof input.code === "string" && /^[a-f0-9-]{36}$/.test(input.code) ? input.code : ""
    };
    case "challenge": return { ...timer, userId: number(input.userId), userIds: Array.isArray(input.userIds) ? [...new Set(input.userIds.slice(0, 3).map(number).filter(Boolean))] : undefined };
    case "challengeRespond": case "rematchRespond": return { accept: input.accept === true };
    default: return undefined;
  }
}

function timePopulation() {
  const population = { chess: {} };
  for (const user of live.values()) {
    const selection = user.activeControl ?? user.timePresence;
    if (!selection?.control || !timeChoices.has(selection.control)) continue;
    const bucket = population[selection.variant];
    bucket[selection.control] = (bucket[selection.control] ?? 0) + 1;
  }
  return population;
}

async function serve(request, response) {
  const url = new URL(request.url, "http://localhost");
  if (url.pathname.startsWith("/api/")) response.setHeader("Vary", "Origin");
  if (publicOrigins.has(request.headers.origin)) {
    response.setHeader("Access-Control-Allow-Origin", request.headers.origin);
    response.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
    response.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
  }
  if (url.pathname.startsWith("/api/") && request.method === "OPTIONS") {
    response.setHeader("Access-Control-Max-Age", "600");
    response.writeHead(204).end();
    return;
  }
  if (url.pathname === "/api/account-status" && request.method === "GET") {
    return respond(response, 200, { accountsEnabled: store.accountsEnabled });
  }
  if (["/api/signup", "/api/login"].includes(url.pathname) && request.method === "POST") {
    if (!allowedAttempt(request)) return respond(response, 429, { error: "Too many attempts. Try again in a minute." });
    const { username, password } = await jsonBody(request) ?? {};
    const signup = url.pathname === "/api/signup";
    if (signup && !store.accountsEnabled) {
      return respond(response, 503, { error: "Sign Up is unavailable until the server can save accounts permanently. You can still play as a guest." });
    }
    if (signup) {
      const error = checkName(username) ?? checkPassword(password);
      if (error) return respond(response, 400, { error });
    }
    const key = typeof username === "string" ? nameKey(username) : "";
    const existing = accountByName.get(key);
    const existingHash = existing?.passwordHash;
    if (!signup && !await passwordMatches(password, existingHash)) {
      return respond(response, 401, { error: "Username or password is incorrect." });
    }
    const passwordHash = signup ? await hashPassword(password) : null;
    return await transact(async () => {
      let entry = existing;
      if (signup) {
        if (accountByName.has(key)) return respond(response, 409, { error: "That username is taken." });
        entry = { id: ++nextId, username, passwordHash, sessions: {} };
        saved["account:" + entry.id] = entry;
        accountsById.set(entry.id, entry);
        accountByName.set(key, entry);
      } else if (!entry || entry.passwordHash !== existingHash) {
        return respond(response, 401, { error: "Please try signing in again." });
      }
      const token = issueSession(entry);
      await persist();
      return respond(response, 200, { token, ...await attachPlayer(entry) });
    });
  }
  const bearer = /^Bearer (\S+)$/i.exec(request.headers.authorization ?? "")?.[1];
  const account = authorized(bearer);
  if (url.pathname === "/api/join" && request.method === "POST") {
    const result = await transact(async () => {
      if (account) return attachPlayer(account);
      if (bearer) return null;
      const guestToken = randomUUID();
      const guest = { id: ++nextId, guestToken };
      const attached = await attachPlayer(guest);
      guests.set(guestToken, guest);
      return { ...attached, token: guestToken };
    });
    return result ? respond(response, 200, result) : respond(response, 401, { error: "Please log in." });
  }
  if (url.pathname === "/api/practice" && ["GET", "POST"].includes(request.method)) {
    if (!account?.username) return respond(response, 401, { error: "Please log in." });
    response.setHeader("Cache-Control", "no-store");
    if (request.method === "GET") return respond(response, 200, account.practice ?? {});
    const input = await jsonBody(request, 2_000_000);
    if (!input || typeof input !== "object" || !["review", "attempt", "dismiss", "activity"].includes(input.kind)) {
      return respond(response, 400, { error: "Invalid practice record." });
    }
    const { kind, id, record } = input;
    if (typeof id !== "string" || id.length < 1 || id.length > 4096 || !record || typeof record !== "object") {
      return respond(response, 400, { error: "Invalid practice record." });
    }
    if (kind === "attempt" && (!["solved", "missed"].includes(record.outcome) ||
        !supportedAttemptCategory(record.skill) || typeof record.assisted !== "boolean")) {
      return respond(response, 400, { error: "Invalid practice attempt." });
    }
    if (kind === "review" && (!["running", "live", "ready", "empty", "failed"].includes(record.status) ||
        !Array.isArray(record.game?.moves) || record.game.moves.length > 500 || (record.exercises?.length ?? 0) > record.game.moves.length)) {
      return respond(response, 400, { error: "Invalid practice review." });
    }
    const result = await transact(async () => {
      const storage = account.practice ?? {};
      const field = { review: "reviews", attempt: "attempts", dismiss: "dismissed", activity: "activity" }[kind];
      const entries = new Map(Object.entries(storage[field] ?? {}));
      const existing = entries.get(id);
      const date = Number.isFinite(record.date) ? Math.min(Date.now(), Math.max(0, record.date)) : Date.now();
      if (kind === "attempt" && existing && existing.date <= date) return existing;
      if (kind === "review" && existing && existing.status !== "running" && record.status === "running") return existing;
      const value = { ...record, date };
      entries.set(id, value);
      const cap = { reviews: 40, attempts: 400, dismissed: 140, activity: 300 }[field];
      const previous = account.practice;
      account.practice = { ...storage, [field]: Object.fromEntries([...entries]
        .sort((a, b) => b[1].date - a[1].date).slice(0, cap)) };
      try { await persist(); }
      catch (error) { account.practice = previous; throw error; }
      return value;
    });
    return respond(response, 200, result);
  }
  if (url.pathname === "/api/account" && request.method === "POST") {
    if (!account?.username) return respond(response, 401, { error: "Please log in." });
    const input = await jsonBody(request) ?? {};
    if (!allowedAttempt(request)) return respond(response, 429, { error: "Too many attempts. Try again in a minute." });
    if (input.kind === "avatar") {
      const avatar = input.avatar;
      if (typeof avatar !== "string" || !/^(?:guest|[wb][PNBRQK])$/.test(avatar)) {
        return respond(response, 400, { error: "Choose a chess piece or the default avatar." });
      }
      return transact(async () => {
        const user = live.get(account.id);
        if (!user) return respond(response, 409, { error: "Reconnect before updating your profile." });
        await dispatch("action", user.id, "avatar", avatar);
        return respond(response, 200, { avatar });
      });
    }
    if (input.kind === "tabOrder") {
      if (!Array.isArray(input.order) || input.order.length !== defaultTabOrder.length ||
          new Set(input.order).size !== defaultTabOrder.length || input.order.some(tab => !defaultTabOrder.includes(tab))) {
        return respond(response, 400, { error: "Invalid tab order." });
      }
      return transact(async () => {
        const previous = account.tabOrder;
        account.tabOrder = normalizeTabOrder(input.order);
        try { await persist(); }
        catch (error) { account.tabOrder = previous; throw error; }
        return respond(response, 200, { tabOrder: account.tabOrder });
      });
    }
    if (input.kind === "logout") {
      await transact(async () => {
        const hash = sessionKey(bearer);
        delete account.sessions[hash];
        sessions.delete(hash);
        const user = live.get(account.id);
        if (user) await dropPlayer(user);
        await persist();
      });
      return respond(response, 200, {});
    }
    if (input.kind === "username") {
      const error = checkName(input.username);
      if (error) return respond(response, 400, { error });
      return await transact(async () => {
        const key = nameKey(input.username);
        if (accountByName.has(key) && accountByName.get(key) !== account) {
          return respond(response, 409, { error: "That username is taken." });
        }
        accountByName.delete(nameKey(account.username));
        account.username = input.username;
        accountByName.set(key, account);
        const user = live.get(account.id);
        if (user) { user.name = account.username; await dispatch("action", user.id, "rename", account.username); }
        await persist();
        return respond(response, 200, { id: account.id, username: account.username });
      });
    }
    if (input.kind === "password") {
      const error = checkPassword(input.password);
      if (error) return respond(response, 400, { error });
      const oldHash = account.passwordHash;
      if (!await passwordMatches(input.current, oldHash)) return respond(response, 400, { error: "Current password is incorrect." });
      const passwordHash = await hashPassword(input.password);
      return await transact(async () => {
        if (account.passwordHash !== oldHash) return respond(response, 409, { error: "Password changed. Try again." });
        account.passwordHash = passwordHash;
        for (const hash of Object.keys(account.sessions)) if (hash !== sessionKey(bearer)) {
          delete account.sessions[hash];
          sessions.delete(hash);
        }
        await persist();
        return respond(response, 200, {});
      });
    }
    return respond(response, 400, { error: "Unknown account change." });
  }
  if (url.pathname === "/api/rankings" && request.method === "GET") {
    const category = url.searchParams.get("category");
    if (!["bullet","blitz","rapid"].includes(category)) return respond(response, 400, { error: "Unknown time control." });
    return respond(response, 200, rankings([...accountsById.values()], category, url.searchParams.get("page"), (url.searchParams.get("q") ?? "").slice(0,24)));
  }
  const sharedReplay = /^\/api\/players\/(\d+)\/games\/([a-z0-9-]{1,48})$/i.exec(url.pathname);
  if (sharedReplay && request.method === "GET") {
    const profile = accountsById.get(Number(sharedReplay[1]))?.profile;
    const game = Object.values(profile?.history ?? {}).find(record => String(record.id) === sharedReplay[2]);
    if (!game || !Object.values(game.moves ?? {}).length || (game.v && game.v !== "chess")) {
      return respond(response, 404, { error: "This replay is unavailable." });
    }
    const { id, v, side, category, result, botRating, moves } = game;
    return respond(response, 200, { id, v, side, category, result, botRating, moves });
  }
  if (/^\/api\/players\/\d+$/.test(url.pathname) && request.method === "GET") {
    const entry = accountsById.get(Number(url.pathname.split("/").at(-1)));
    return entry ? respond(response, 200, publicProfile(entry)) : respond(response, 404, { error: "Player not found." });
  }
  if (url.pathname === "/api/guest-end" && request.method === "POST") {
    const input = await jsonBody(request);
    await transact(async () => {
      const guest = guests.get(input?.token);
      const user = guest && live.get(guest.id);
      if (user) await dropPlayer(user);
    });
    return respond(response, 200, {});
  }
  if (url.pathname === "/api/page-leave" && request.method === "POST") {
    const input = await jsonBody(request);
    const owner = authorized(input?.token);
    const user = owner && live.get(owner.id);
    if (!user || typeof input.matchId !== "string" || input.matchId.length > 64) return respond(response, 400, {});
    await transact(() => {
      if (live.get(user.id) === user) return dispatch("action", user.id, "pageLeave", { matchId: input.matchId });
    });
    return respond(response, 200, {});
  }
  if (url.pathname.startsWith("/api/")) {
    const user = account && live.get(account.id);
    if (!user) return respond(response, 401, "Session expired. Reload to reconnect.");
    user.seen = Date.now();
    if (url.pathname === "/api/puzzle-battle" && request.method === "POST") {
      const data = await jsonBody(request);
      if (!data || typeof data !== "object") return respond(response, 400, "Invalid battle request.");
      const state = await puzzleBattles(user, data);
      return respond(response, state.error ? 400 : 200, state);
    }
    if (url.pathname === "/api/events" && request.method === "GET") {
      const after = Number(url.searchParams.get("after")) || 0;
      if (url.searchParams.has("wait") && user.cursor <= after) {
        await new Promise(resolve => {
          const finish = () => {
            clearTimeout(timeout);
            user.polls.delete(finish);
            response.off("close", finish);
            resolve();
          };
          const timeout = setTimeout(finish, 12000);
          user.polls.add(finish);
          response.once("close", finish);
        });
      }
      if (response.destroyed) return;
      return respond(response, 200, {
        waiting: url.searchParams.has("wait"),
        serverTime: Date.now() / 1000,
        events: user.events.filter(event => event.id > after),
        timePresence: timePopulation(),
        players: [...live.values()].filter(player => player !== user).map(({ id, name }) => ({ id, name }))
      });
    }
    if (url.pathname === "/api/action" && request.method === "POST") {
      const { kind, data } = await jsonBody(request) ?? {};
      if (kind === "avatar" && account.username) return respond(response, 400, "Use account settings.");
      if (!actions.has(kind)) return respond(response, 400, "Unknown action.");
      const accepted = await transact(async () => {
        if (live.get(user.id) !== user || authorized(bearer) !== account) return false;
        if (kind === "timePresence") {
          user.timePresence = data?.variant === "chess" && timeChoices.has(data.control) ?
            { variant: data.variant, control: data.control } : undefined;
          for (const member of live.values()) wakePolls(member);
          return true;
        }
        const selected = selectData(kind, data);
        if (kind === "queue") {
          const control = `${selected.baseSeconds / 60} | ${selected.increment ?? 0}`;
          if (timeChoices.has(control)) user.timePresence = { variant: "chess", control };
        }
        await dispatch("action", user.id, kind === "createCustomInvite" ? "createInvite" : kind, selected);
        if (kind === "leave") {
          user.activeControl = undefined;
          user.events.push({ id: ++user.cursor, kind: "left" });
          if (user.events.length > 500) user.events.shift();
      wakePolls(user);
        }
        return true;
      });
      return respond(response, accepted ? 200 : 401, accepted ? {} : "Session expired.");
    }
    if (url.pathname === "/api/replay" && request.method === "POST") {
      const { variant, moves } = await jsonBody(request) ?? {};
      if (variant !== "chess") return respond(response, 400, "Unsupported chess variant.");
      const clean = Array.isArray(moves) ? moves.slice(0, 500).map(move => ({
        f: typeof move?.f === "string" ? move.f.slice(0, 3) : "",
        t: typeof move?.t === "string" ? move.t.slice(0, 3) : "",
        p: ["Q", "R", "B", "N"].includes(move?.p) ? move.p : undefined,
        c: ["w", "b"].includes(move?.c) ? move.c : ""
      })).filter(move => move.f && move.t && move.c) : [];
      const result = await transact(() => dispatch("replay", user.id, "chess", clean));
      return respond(response, 200, result);
    }
    return respond(response, 404, "Not found.");
  }

  const path = url.pathname === "/" ? "index.html" : decodeURIComponent(url.pathname.slice(1));
  if (!["GET", "HEAD"].includes(request.method) || !files.test(path)) return respond(response, 404, "Not found.");
  let contents;
  try { contents = await readFile(resolve(root, path)); }
  catch (error) { if (error.code === "ENOENT") return respond(response, 404, "Not found."); throw error; }
  if (path === "index.html") {
    contents = contents.toString().replace(/name="exalted-server" content="[^"]*"/, 'name="exalted-server" content="/api"');
  }
  // Asset URLs are not versioned. Revalidate instead of pinning an old release
  // in a player's cache. Weak validators also work through compression proxies.
  const tag = 'W/"' + createHash("sha256").update(contents).digest("base64url") + '"';
  response.setHeader("ETag", tag);
  response.setHeader("Cache-Control", "no-cache");
  const validators = request.headers["if-none-match"]?.split(",").map(value => value.trim().replace(/^W\//, ""));
  if (validators?.some(value => value === "*" || value === tag.slice(2))) {
    response.writeHead(304);
    return response.end();
  }
  response.writeHead(200, { "Content-Type": types[extname(path)] ?? "text/plain; charset=utf-8" });
  response.end(request.method === "HEAD" ? undefined : contents);
}

const server = createServer((request, response) => {
  serve(request, response).catch(error => {
    const status = error.status || 500;
    if (status === 500) console.error(error);
    if (!response.headersSent) respond(response, status, status === 500 ? "Match service error." : error.message);
  });
});
let ticking = false;
setInterval(async () => {
  if (ticking) return;
  ticking = true;
  try {
    await transact(async () => {
      await dispatch("tick");
      for (const user of live.values()) {
        if (Date.now() - user.seen < 30_000) continue;
        await dropPlayer(user);
      }
    });
  } catch (error) {
    console.error(error);
  } finally { ticking = false; }
}, 200).unref();

const port = Number(process.env.PORT) || 8080;
server.listen(port, () => console.log(`Exalted Chess listening on port ${port}`));
