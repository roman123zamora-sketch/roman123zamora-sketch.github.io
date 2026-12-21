import { matchSeason, resetPreviousSeason, startingElo } from "./match-season.js";
import { boardSound, createMatchSoundTracker, matchSoundKey, placementCue, preloadDigitalSounds, digitalSample, digitalSampleUrl } from "./soft-digital-sounds.js";

const legacyProfileKey = "exalted-chess-profile-v1";
const tokenKey = "exalted-account-session";
const learnProgressKey = "exalted-chess-learn-v2";
const legacyGuestKeys = [
  legacyProfileKey, "exalted-chess-learn-v1", learnProgressKey,
  "exalted-chess-puzzle-attempts-v1", "exalted-chess-puzzles-v1",
  "exalted-server-token", "exalted-guest-mode"
];
const guestProgress = new Map();
let guestMode = false;
export const accountStorageKey = name => name + (session.account ? ":" + session.account.id : "");
const profileKey = () => accountStorageKey(legacyProfileKey);
const savedBotKey = () => accountStorageKey("exalted-active-bot");
function persistBot(value) {
  try {
    if (value) sessionStorage.setItem(savedBotKey(), JSON.stringify(value));
    else sessionStorage.removeItem(savedBotKey());
  } catch { /* A disabled session store leaves the current game playable. */ }
}
export function restoreBotGame() {
  if (session.match || session.invite || localGame) return;
  let saved;
  try { saved = JSON.parse(sessionStorage.getItem(savedBotKey())); } catch { return; }
  if (!saved || saved.matchSeason !== matchSeason) { persistBot(null); return; }
  localGame = true;
  if (!worker && !startLocalWorker()) return;
  const message = { op: "action", first: "resumeBot", second: saved };
  if (ready) worker.postMessage(message);
  else pending.push(message);
}
const settings = "exalted-chess-audio";
const listeners = new Set();
const replays = new Map();
let replayId = 0;
const soundGroups = ["pieces", "interface", "feedback"];
const interfaceCues = new Set(["button", "toggle-on", "toggle-off", "open", "close"]);
let audioSettings = { muted: false, volume: 92, pieces: true, interface: true, feedback: true };
const storedAudio = readSetting(settings);
if (storedAudio === "off") audioSettings.muted = true;
else {
  try { audioSettings = normalizeAudioSettings(JSON.parse(storedAudio)); } catch { /* Keep defaults. */ }
}
let audio;
let audioOutput;
let worker;
let ready = false;
const pending = [];
let server;
let token;
let eventCursor = 0;
let clockOffset = 0;
let reconnecting = false;
let commands = Promise.resolve();
let localGame = false;
let lastManualStep = -Infinity;
const matchSounds = createMatchSoundTracker();
let onlineProfile;
let localProfile;
const localHistoryPrefix = "browser:";

export function readSetting(name) {
  if (guestMode && legacyGuestKeys.includes(name)) {
    if (name === learnProgressKey) {
      try { return sessionStorage.getItem(name); } catch { /* Use the in-memory guest store. */ }
    }
    return guestProgress.get(name) ?? null;
  }
  try { return localStorage.getItem(name); }
  catch { return null; }
}

export function writeSetting(name, value) {
  if (guestMode && legacyGuestKeys.includes(name)) {
    if (name === learnProgressKey) {
      try { sessionStorage.setItem(name, value); } catch { /* Use the in-memory guest store. */ }
    }
    guestProgress.set(name, value);
    return;
  }
  try { localStorage.setItem(name, value); }
  catch {
    // Storage restrictions should not interrupt gameplay.
  }
}

export const session = {
  account: null,
  catalog: null,
  profile: { chessElo: startingElo, allTimeCaptures: 0, equippedBoard: "classic" },
  match: null,
  result: null,
  legal: null,
  movePending: false,
  submittedMove: null,
  notice: "",
  queue: null,
  invite: null,
  offer: null,
  players: [],
  network: false
};

export function subscribe(listener) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function notify(kind, data) {
  for (const listener of listeners) {
    try { listener(kind, data); }
    catch (error) { console.error("Exalted Chess view failed to update.", error); }
  }
}

function receive({ kind, data, requestId }, fromWorker = false) {
  if (kind === "replay") {
    replays.get(requestId)?.resolve(Object.values(data));
    replays.delete(requestId);
    return;
  }
  if (kind === "error" && requestId) {
    replays.get(requestId)?.reject(new Error(data));
    replays.delete(requestId);
    return;
  }
  if (kind === "save") {
    writeSetting(profileKey(), JSON.stringify(data));
    return;
  }
  if (kind === "left") {
    clearMatch();
    return;
  }
  if (kind === "catalog") session.catalog = data;
  if (kind === "profile") {
    if (fromWorker) localProfile = data;
    else onlineProfile = data;
    const stored = localProfile ?? savedLocalProfile();
    if (session.network && onlineProfile) {
      const remoteHistory = Object.values(onlineProfile.history ?? {});
      const browserHistory = Object.values(stored?.history ?? {}).map(record => ({ ...record, id: localHistoryPrefix + record.id }));
      session.profile = {
        ...onlineProfile,
        allTimeCaptures: (onlineProfile.allTimeCaptures ?? 0) + (stored?.allTimeCaptures ?? 0),
        history: [...remoteHistory, ...browserHistory].sort((first, second) => second.ts - first.ts)
      };
    } else session.profile = data;
    data = session.profile;
  }
  if (kind === "legal") {
    if (data.matchId && (data.matchId !== session.match?.matchId || data.revision !== session.match?.revision)) return;
    session.legal = data;
  }
  if (kind === "state") {
    const prior = session.match;
    if (prior?.matchId !== data.matchId) {
      session.result = null;
    }
    if (prior?.matchId !== data.matchId || prior?.revision !== data.revision || data.revision == null) {
      session.legal = null;
      session.movePending = false;
      session.submittedMove = null;
    }
    const moves = Object.values(data.state.history);
    const cue = matchSounds.state(data, moves, Boolean(prior && matchSoundKey(prior) === matchSoundKey(data)));
    if (cue === "move") playBoardSound(moves.at(-1), data.state, undefined, data.side);
    else if (cue) playSound(cue);
    session.match = data;
    if (fromWorker && data.mode === "bot") {
      persistBot(data.state.terminal ? null : {
        matchSeason, startedAt: data.startedAt, rating: data.level, side: data.side, botMode: data.botMode,
        moves: moves.map(({ from, to, promotion }) => ({ from, to, promotion }))
      });
    }
    session.invite = null;
    session.notice = "";
    session.queue = null;
    session.offer = null;
  }
  if (kind === "avatars" && session.match?.matchId === data.matchId) {
    session.match.avatars = { ...session.match.avatars, [data.side]: data.avatar };
  }
  if (kind === "result") {
    session.movePending = false;
    session.submittedMove = null;
    session.result = data;
    if (fromWorker && session.match?.mode === "bot") persistBot(null);
    const cue = matchSounds.result(session.match, data);
    if (cue) playSound(cue);
  }
  if (kind === "inviteRoom") {
    if (session.result) clearMatch();
    session.invite = data;
    session.queue = null;
    session.offer = null;
    session.notice = "";
  }
  if (kind === "inviteClosed") {
    session.invite = null;
    session.notice = data.reason ?? "";
  }
  if (kind === "queued") session.queue = data;
  if (kind === "queueCancelled" || kind === "challengeDeclined") session.queue = null;
  if (kind === "challengeOffer" || kind === "rematchOffer") session.offer = { ...data, kind };
  if (kind === "reject") {
    session.movePending = false;
    session.submittedMove = null;
    session.notice = data.reason;
  }
  if (kind === "error") {
    session.movePending = false;
    session.submittedMove = null;
    session.notice = typeof data === "string" ? data : "The game service could not complete that action.";
  }
  if (kind === "challengeDeclined" || kind === "rematchDeclined") session.notice = "The invitation is no longer available.";
  notify(kind, data);
}

async function request(path, options = {}) {
  const response = await fetch(server + path, {
    ...options,
    headers: { "Content-Type": "application/json", ...(token ? { Authorization: "Bearer " + token } : {}) }
  });
  if (!response.ok) {
    const body = await response.text();
    let message;
    try { const result = JSON.parse(body); message = result.error ?? (typeof result === "string" ? result : null); } catch {}
    throw Object.assign(new Error(message || "The service is unavailable. Try again."), { status: response.status });
  }
  return response.json();
}

export async function requestPuzzleBattle(data, signal) {
  if (!token) throw new Error("Puzzle Battle requires a connection to the match server.");
  const timeout = AbortSignal.timeout?.(10_000);
  const deadline = signal && timeout ? (AbortSignal.any?.([signal, timeout]) ?? signal) : signal ?? timeout;
  try {
    return await request("/puzzle-battle", { method: "POST", body: JSON.stringify(data), signal: deadline });
  } catch (error) {
    if (error.name === "TimeoutError") throw new Error("Puzzle Battle is taking too long. Try again.");
    throw error;
  }
}

export function serverNow() {
  return Date.now() / 1000 + clockOffset;
}

function clearMatch() {
  session.match = null;
  session.movePending = false;
  session.submittedMove = null;
  session.result = null;
  session.legal = null;
  notify("leave");
}

function applySession(data) {
  session.account = data.account;
  session.network = true;
  if (data.catalog) receive({ kind: "catalog", data: data.catalog });
  notify("network");
}

const joinTimeoutMs = 5_000;
async function joinServer() {
  const options = { method: "POST", signal: AbortSignal.timeout?.(joinTimeoutMs) };
  const data = await request("/join", options);
  if (guestMode && data.token) token = data.token;
  applySession(data);
}

export async function enterAsGuest() {
  guestMode = true;
  try {
    await joinServer();
    poll();
    return true;
  } catch {
    return startLocalWorker();
  }
}

export function returnToWelcome() {
  persistBot(null);
  try { sessionStorage.removeItem(learnProgressKey); } catch { /* Storage may be disabled. */ }
  location.reload();
}

async function poll() {
  let delay = 500;
  try {
    const start = Date.now();
    const data = await request("/events?wait=1&after=" + eventCursor, { signal: AbortSignal.timeout?.(22000) });
    const elapsed = Date.now() - start;
    if (typeof data.serverTime === "number") clockOffset = data.serverTime - (Date.now() - Math.min(elapsed / 2, 100)) / 1000;
    delay = data.waiting && (elapsed > 300 || data.events.length) ? 0 : 350;
    if (reconnecting) {
      reconnecting = false;
      if (!localGame) session.notice = "";
      notify("network");
    }
    for (const event of data.events) {
      eventCursor = event.id;
      if (!localGame || !["state","result","legal","left","error","reject","queued"].includes(event.kind)) receive(event);
    }
    if (JSON.stringify(session.timePresence) !== JSON.stringify(data.timePresence)) {
      session.timePresence = data.timePresence;
      notify("timePresence");
    }
    if (JSON.stringify(session.players) !== JSON.stringify(data.players)) {
      session.players = data.players;
      notify("players");
    }
  } catch (error) {
    reconnecting = true;
    if (!localGame) {
      session.notice = "Connection to the match service was interrupted. Reconnecting…";
      notify("error");
    }
    if (error.status === 401) {
      try {
        await joinServer();
        eventCursor = 0;
        reconnecting = false;
        session.queue = null;
        session.offer = null;
        session.invite = null;
        if (!localGame) {
          session.notice = session.match ? "The previous match ended while you were disconnected." : "";
          clearMatch();
        }
      } catch (error) {
        if (error.status === 401) {
          writeSetting(tokenKey, "");
          session.match = null;
          location.reload();
          return;
        }
      }
    }
  }
  setTimeout(poll, delay);
}

export async function connect() {
  server = document.querySelector('meta[name="exalted-server"]')?.content || "";
  try {
    for (const key of legacyGuestKeys) localStorage.removeItem(key);
  } catch {
    // Storage restrictions should not prevent the site from opening.
  }
  token = readSetting(tokenKey) || undefined;
  if (!token) return false;
  try {
    await joinServer();
    poll();
    return true;
  } catch (error) {
    if (error.status === 401) writeSetting(tokenKey, "");
    token = undefined;
    session.notice = error.name === "TimeoutError"
      ? "The match server is taking too long. Try logging in again or play as a guest."
      : error.message;
    return false;
  }
}

export function requestPractice(record) {
  if (!session.account) return Promise.reject(new Error("Sign in to sync practice."));
  return request("/practice", record ? { method: "POST", body: JSON.stringify(record) } : {});
}

export async function signIn(mode, credentials) {
  const result = await request("/" + mode, { method:"POST", body:JSON.stringify(credentials) });
  writeSetting(tokenKey, result.token);
  token = result.token;
  applySession(result);
  poll();
}

export function accountRequest(path) { return request(path); }
export async function changeAccount(data) {
  const result = await request("/account", { method:"POST", body:JSON.stringify(data) });
  if (data.kind === "username" || data.kind === "tabOrder" || data.kind === "avatar") session.account = { ...session.account, ...result };
  if (data.kind === "logout") {
    writeSetting(tokenKey, "");
    session.match = null;
    location.reload();
  }
  return result;
}

function savedLocalProfile() {
  try {
    const key = profileKey();
    const saved = JSON.parse(readSetting(key));
    if (!saved) return null;
    const profile = resetPreviousSeason(saved);
    if (profile !== saved) writeSetting(key, JSON.stringify(profile));
    return profile;
  } catch { return null; }
}

let workerStartupTimer;

function startLocalWorker() {
  const profile = savedLocalProfile();
  try {
    worker = new Worker(new URL("./local-worker.js", import.meta.url), { type: "module" });
  } catch {
    failLocalWorker();
    return false;
  }
  workerStartupTimer = setTimeout(failLocalWorker, 15000);
  worker.onmessage = ({ data }) => {
    if (data.kind === "ready") {
      clearTimeout(workerStartupTimer);
      worker.postMessage({ op: "join", first: "You", second: profile });
      ready = true;
      for (const message of pending.splice(0)) worker.postMessage(message);
    } else if (data.kind === "workerFailed") {
      console.warn("Chess engine initialization failed.", data.data);
      failLocalWorker();
    } else if (localGame || !session.network || ["catalog","save","replay","profile","error","reject"].includes(data.kind) || data.requestId) receive(data, true);
  };
  worker.onerror = failLocalWorker;
  return true;
}

function failLocalWorker() {
  clearTimeout(workerStartupTimer);
  const bot = session.network && localGame && pending.find(message => message.op === "action" && message.first === "bot");
  worker?.terminate();
  worker = null;
  ready = false;
  pending.length = 0;
  const error = new Error("The local chess engine could not load. Try starting a game again.");
  for (const replay of replays.values()) replay.reject(error);
  replays.clear();
  if (bot) {
    localGame = false;
    sendServerAction(bot.first, bot.second);
    return;
  }
  if (localGame || !session.network) clearMatch();
  localGame = false;
  receive({ kind: "error", data: error.message });
}

function sendServerAction(kind, data) {
  commands = commands.then(async () => {
    try {
      await request("/action", {
        method: "POST",
        body: JSON.stringify({ kind, data }),
        signal: AbortSignal.timeout?.(8_000)
      });
    } catch (error) {
      // Presence is informational. Its failure must not cancel a queued move or premove.
      if (kind === "timePresence") return;
      // The events poll might already have confirmed this move or advanced the match.
      // Never clear input for a newer position or automatically resend an uncertain command.
      const positionRequest = kind === "move" || kind === "claimDraw" || kind === "legal";
      if (positionRequest && (session.result || data?.matchId !== session.match?.matchId ||
          data?.revision !== session.match?.revision)) return;
      receive({ kind: "error", data: error.name === "TimeoutError"
        ? "That action wasn’t confirmed. Check the board before trying again."
        : error.message });
    }
  });
}

export function action(first, second) {
  if (!session.account && !guestMode) return;
  if (first === "bot" && !session.invite &&
      (!session.match || session.result)) {
    if (session.match) clearMatch();
    localGame = true;
  }
  const browserRecord = session.network && first === "deleteHistoryMatch" && second?.id?.startsWith(localHistoryPrefix);
  if (browserRecord) second = { id: second.id.slice(localHistoryPrefix.length) };
  const useWorker = browserRecord || !session.network || (localGame &&
    ["bot","reset","undo","legal","move","claimDraw","resign","rematch","leave"].includes(first));
  if (!useWorker && localGame && ["queue","createInvite","createCustomInvite","joinInvite"].includes(first) && session.result) {
    localGame = false;
    clearMatch();
  }
  if (useWorker && !worker) {
    if (first === "bot") {
      pending.push({ op: "action", first, second });
      startLocalWorker();
      return;
    }
    if (!startLocalWorker()) return;
  }
  if (first === "move" || first === "claimDraw") {
    if (!session.match || session.movePending) return;
    session.movePending = true;
    if (first === "move") {
      const match = session.match;
      const choices = match.legalBySource?.[second.from] ?? (session.legal?.from === second.from ? session.legal.moves : {});
      const target = Object.values(choices).find(move => move.to === second.to && move.promotion === second.promotion);
      if (target) {
        session.submittedMove = { ...second, ...target };
      }
    }
  }
  if (session.match && (first === "move" || first === "claimDraw" || first === "legal")) {
    second = { ...second, matchId: session.match.matchId, revision: session.match.revision };
  }
  session.notice = "";
  if (first === "legal") session.legal = null;
  if (first === "leave" && useWorker) {
    if (session.match?.mode === "bot") persistBot(null);
    localGame = false;
    clearMatch();
    if (session.network) action("profile");
  }
  if (first === "challengeRespond" || first === "rematchRespond") session.offer = null;
  if (first === "clearBotHistory" && session.network && (worker || savedLocalProfile()) &&
      (worker || startLocalWorker())) {
    const message = { op: "action", first };
    if (ready) worker.postMessage(message);
    else pending.push(message);
  }
  if (!useWorker) {
    sendServerAction(first, second);
  } else {
    const message = { op: "action", first, second };
    if (ready) worker.postMessage(message);
    else pending.push(message);
  }
}

export async function replay(game) {
  if (session.network && !localGame) {
    const result = await request("/replay", { method: "POST", body: JSON.stringify({ variant: game.v, moves: Object.values(game.moves) }) });
    return Object.values(result);
  }
  if (!worker || !ready) throw new Error("The local chess engine is unavailable.");
  return new Promise((resolve, reject) => {
    const requestId = ++replayId;
    replays.set(requestId, { resolve, reject });
    worker.postMessage({ op: "replay", first: game.v, second: Object.values(game.moves), requestId });
  });
}

// A beacon survives document teardown and avoids a cross-origin preflight.
if (typeof window !== "undefined") {
  window.addEventListener("pagehide", () => {
    if (!server || !token) return;
    if (!guestMode && (localGame || !session.match || session.result)) return;
    const endpoint = server + (guestMode ? "/guest-end" : "/page-leave");
    const body = JSON.stringify({ token, matchId: session.match?.matchId });
    if (!navigator.sendBeacon?.(endpoint, body)) {
      fetch(endpoint, { method: "POST", body, keepalive: true }).catch(() => {});
    }
  });
  window.addEventListener("pageshow", event => {
    if (event.persisted && guestMode) location.reload();
  });
}

let placementVariation = 0;
const clockWarnings = new Set();
export function warnLowTime(match) {
  const key = `${match.matchId}:${match.startedAt}:${match.side}`;
  if (clockWarnings.has(key)) return;
  if (clockWarnings.size >= 64) clockWarnings.delete(clockWarnings.values().next().value);
  clockWarnings.add(key);
  playSound("clock");
}
if (globalThis.requestIdleCallback) globalThis.requestIdleCallback(preloadDigitalSounds);
else setTimeout(preloadDigitalSounds, 0);
const fallbackSounds = new Map();
const audioBuffers = new WeakMap();
const playingSounds = new Map();

function normalizeAudioSettings(value) {
  const volume = Number.isFinite(value?.volume) ? Math.min(100, Math.max(0, Math.round(value.volume))) : 92;
  return {
    muted: value?.muted === true, volume,
    pieces: value?.pieces !== false, interface: value?.interface !== false, feedback: value?.feedback !== false
  };
}

function soundGroup(name) {
  if (interfaceCues.has(name)) return "interface";
  if (name.startsWith("grade-") || name === "clock") return "feedback";
  return "pieces";
}

function canPlay(group) {
  return !audioSettings.muted && audioSettings.volume > 0 && audioSettings[group];
}

export function getAudioSettings() { return { ...audioSettings }; }

export function updateAudioSettings(changes) {
  audioSettings = normalizeAudioSettings({ ...audioSettings, ...changes });
  writeSetting(settings, JSON.stringify(audioSettings));
  if (audio?.state === "running" && audioOutput) {
    audioOutput.gain.setTargetAtTime(audioSettings.volume / 100, audio.currentTime, .008);
  }
  for (const { player, group, level } of fallbackSounds.values()) {
    player.volume = audioSettings.volume / 100 * level;
    if (!canPlay(group)) player.pause();
  }
  for (const [source, group] of playingSounds) {
    if (!canPlay(group)) {
      source.stop();
      playingSounds.delete(source);
    }
  }
}

function playFallback(sample, group, level = 1) {
  let entry = fallbackSounds.get(sample);
  if (!entry) {
    if (fallbackSounds.size >= 32) {
      const [evicted, { player: clip }] = fallbackSounds.entries().next().value;
      clip.pause();
      URL.revokeObjectURL(clip.src);
      fallbackSounds.delete(evicted);
    }
    entry = { player: new Audio(digitalSampleUrl(sample)), group, level };
    fallbackSounds.set(sample, entry);
  }
  const { player } = entry;
  entry.level = level;
  player.volume = audioSettings.volume / 100 * level;
  player.currentTime = 0;
  return player.play();
}

export function playSound(name, { accents = [], level = 1 } = {}) {
  const group = soundGroup(name);
  if (!canPlay(group)) return;
  const sample = digitalSample(name, name === "move" ? placementVariation++ : 0, accents);
  if (audio?.state !== "running") {
    playFallback(sample, group, level).catch(() => {});
    return;
  }
  let buffer = audioBuffers.get(sample);
  if (!buffer) {
    buffer = audio.createBuffer(1, sample.samples.length, sample.sampleRate);
    buffer.copyToChannel(sample.samples, 0);
    audioBuffers.set(sample, buffer);
  }
  const source = audio.createBufferSource();
  source.buffer = buffer;
  if (level === 1) source.connect(audioOutput);
  else {
    const attenuation = audio.createGain();
    attenuation.gain.value = level;
    source.connect(attenuation).connect(audioOutput);
  }
  source.start();
  playingSounds.set(source, group);
  source.onended = () => playingSounds.delete(source);
}

function playBoardSound(move, after, completion, playerSide) {
  const { name, accents } = boardSound(move, after, completion, playerSide);
  playSound(name, { accents });
}

export function playManualStepSound(move, backwards) {
  const now = performance.now();
  if (now - lastManualStep < 170) return;
  lastManualStep = now;
  playSound(backwards ? "lift" : placementCue(move ?? {}), { level: .55 });
}

let lastHistorySound = -Infinity;
export function playHistoryStepSound(move) {
  if (!move) return;
  const now = performance.now();
  const level = now - lastHistorySound < 100 ? .32 : .55;
  lastHistorySound = now;
  playSound(placementCue(move), { level });
}

export function playPositionMove(move, before, after, completion) {
  if (!move) return;
  playBoardSound({ ...move, captured: move.captured ?? before?.board?.[move.to] }, after, completion);
}

export function unlockSound(cue) {
  if (!soundGroups.some(canPlay)) return;
  const group = cue && soundGroup(cue);
  const AudioContext = globalThis.AudioContext ?? globalThis.webkitAudioContext;
  try {
    if (AudioContext && (!audio || audio.state === "closed")) {
      audio = new AudioContext();
      audioOutput = audio.createGain();
      audioOutput.gain.value = audioSettings.volume / 100;
      const compressor = audio.createDynamicsCompressor();
      compressor.threshold.value = -7;
      compressor.knee.value = 6;
      compressor.ratio.value = 8;
      compressor.attack.value = .002;
      compressor.release.value = .045;
      audioOutput.connect(compressor);
      compressor.connect(audio.destination);
    }
  } catch {
    // Some browsers expose Web Audio even when they cannot start an audio device.
    if (audioOutput && audio) audioOutput.connect(audio.destination);
    else audio = undefined;
  }
  if (audio?.state === "running") {
    if (cue) playSound(cue);
    return;
  }
  const resumed = audio?.resume().catch(() => {});
  if (cue && canPlay(group)) {
    playFallback(digitalSample(cue), group).catch(async () => {
      await resumed;
      if (audio?.state === "running") playSound(cue);
    });
  }
}
