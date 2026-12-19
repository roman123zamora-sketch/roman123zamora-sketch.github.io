import "./hand-cursor.js";
import tools from "../tabs/tools.js";
import { action, connect, getAudioSettings, updateAudioSettings, unlockSound, session, subscribe } from "../game/session.js";
import { showWelcome } from "./account-view.js";
import rankings from "../tabs/rankings.js";
import { changeAccount, returnToWelcome, restoreBotGame } from "../game/session.js";
import chess from "../tabs/chess.js";
import { createTabOrder } from "./tab-order.js";
import profile from "../tabs/profile.js";
import { backfillProfileReviews, onPracticeChange, reviewGame, syncPractice } from "../game/practice.js";

let learnPage;
function loadLearn(content) {
  if (learnPage) return learnPage(content);
  let disposed = false;
  let close;
  const status = document.createElement("section");
  status.className = "panel page learn-load";
  status.innerHTML = '<h1>Learn chess</h1><p role="status">Loading lessons…</p>';
  content.append(status);
  void import("../tabs/learn.js").then(({ default: learn }) => {
    learnPage = learn;
    if (disposed) return;
    status.remove();
    close = learn(content);
  }).catch(error => {
    if (disposed) return;
    console.error("Learn could not open.", error);
    if (!status.isConnected) content.replaceChildren(status);
    status.querySelector("[role=status]").textContent = "Learn couldn’t load. Reload to try again.";
    const reload = document.createElement("button");
    reload.type = "button";
    reload.textContent = "Reload Learn";
    reload.onclick = () => location.reload();
    status.append(reload);
  });
  return () => { disposed = true; close?.(); };
}

const pages = new Map([
  ["chess", chess],
  ["profile", content => profile(content, tabOrder.reset)],
  ["rankings", rankings],
  ["learn", loadLearn],
  ["tools", tools]
]);
const content = document.querySelector("#content");
const links = document.querySelectorAll("nav a");
const tabOrder = createTabOrder(document.querySelector("nav"));

let cleanup;
let focusPage = false;
document.querySelector(".skip-link").addEventListener("click", event => {
  event.preventDefault();
  content.focus();
});
for (const link of links) {
  link.addEventListener("click", event => {
    if (event.detail === 0) {
      if (link.hash === location.hash) content.focus();
      else focusPage = true;
    }
  });
}

function navigate() {
  if (document.body.classList.contains("signed-out")) return;
  const previousBoard = content.querySelector(".match .board-stage:not([hidden]) .board-and-eval")?.getBoundingClientRect();
  cleanup?.();
  if (location.hash === "#puzzles") history.replaceState(history.state, "", "#chess/puzzles");
  if (/^#practice(?:\/|$)/.test(location.hash) || location.hash === "#chess/guided") {
    history.replaceState(history.state, "", "#learn/practice");
  }
  const hash = location.hash.slice(1);
  const page = (["rankings", "tools", "learn"].includes(hash.split("/")[0]) || hash.startsWith("chess/self")) ? hash.split("/")[0] : pages.has(hash) ? hash : "chess";
  for (const link of links) {
    if (link.hash === "#" + page) {
      link.setAttribute("aria-current", "page");
      document.title = link.textContent + " | Exalted Chess";
    } else {
      link.removeAttribute("aria-current");
    }
  }
  content.replaceChildren();
  cleanup = pages.get(page)(content);
  content.style.minBlockSize = "";

  const nextBoard = content.querySelector(".match .board-stage:not([hidden]) .board-and-eval");
  if (getComputedStyle(document.body).overflowY === "clip") {
    content.scrollTop = 0;
  } else if (previousBoard && nextBoard && previousBoard.bottom > 0 && previousBoard.top < innerHeight) {
    const target = Math.max(0, scrollY + nextBoard.getBoundingClientRect().top - previousBoard.top);
    const available = document.documentElement.scrollHeight - innerHeight;
    if (target > available) {
      // A shorter tab can otherwise pull the board down as the viewport scroll clamps.
      content.style.minBlockSize = `${Math.ceil(innerHeight + target - (content.getBoundingClientRect().top + scrollY))}px`;
    }
    if (Math.abs(scrollY - target) >= 1) window.scrollTo({ top: target, behavior: "instant" });
  }
  if (focusPage) {
    focusPage = false;
    content.focus({ preventScroll: true });
  }
}

window.addEventListener("hashchange", navigate);
navigate();

const settingsButton = document.querySelector("#settings");
const settingsDialog = document.querySelector("#settings-dialog");
const volumeLabel = settingsDialog.querySelector("output");
const testSound = settingsDialog.querySelector("[data-test-sound]");

function syncSoundSettings() {
  const preferences = getAudioSettings();
  for (const input of settingsDialog.querySelectorAll("input")) {
    if (input.type === "checkbox") input.checked = preferences[input.name];
    else input.value = preferences.volume;
  }
  volumeLabel.value = preferences.volume + "%";
  testSound.disabled = preferences.muted || !preferences.volume ||
    !(preferences.pieces || preferences.interface || preferences.feedback);
}

settingsButton.addEventListener("click", () => {
  syncSoundSettings();
  settingsDialog.showModal();
});
settingsDialog.addEventListener("input", ({ target }) => {
  if (!target.matches("input")) return;
  updateAudioSettings({ [target.name]: target.type === "checkbox" ? target.checked : target.valueAsNumber });
  syncSoundSettings();
  if (target.type === "checkbox") {
    const enabled = target.name === "muted" ? !target.checked : target.checked;
    unlockSound(enabled ? "toggle-on" : "toggle-off");
  }
});
testSound.addEventListener("click", () => {
  const preferences = getAudioSettings();
  unlockSound(preferences.pieces ? "move" : preferences.interface ? "button" : "grade-good");
});

const soundControl = 'button:not(:disabled):not([data-square]):not([aria-disabled="true"]), a[href]:not([aria-disabled="true"]), details > summary';
document.addEventListener("pointerdown", event => {
  if (event.isTrusted && event.pointerType === "mouse") unlockSound();
}, { capture: true });
document.addEventListener("pointerup", event => {
  if (event.isTrusted && event.pointerType !== "mouse") unlockSound();
}, { capture: true });
document.addEventListener("keydown", event => {
  if (event.isTrusted) unlockSound();
}, { capture: true });
document.addEventListener("click", event => {
  const control = event.target.closest(soundControl);
  if (!control || control === testSound) return;
  // These controls get their cue from the move, result, or history action.
  if (control.matches(`[data-premove-control], [data-step], .move-history-entry, .board-history-controls button,
      [data-action="undo"], [data-action="start"], [data-action="rematch"], [data-action="reset"],
      [data-action="resign"], [data-action="claim"],
      dialog.promotion-dialog:not(.result-dialog) button[value]:not([value=""])`)) {
    unlockSound();
    return;
  }
  if (control === settingsButton) unlockSound("open");
  else if (control.closest(".settings-heading")) unlockSound("close");
  else if (control.matches("summary")) unlockSound(control.parentElement.open ? "close" : "open");
  else if (control.matches("[data-action='setup'], [data-action='review'], [data-mode], [data-open-replay]")) unlockSound("open");
  else if (control.matches("[data-action='cancelSetup'], [data-action='reviewExit'], [data-action='leaveInvite'], .return-history, dialog button[value='']")) unlockSound("close");
  else unlockSound("button");
}, { capture: true });
let previousMatch;
subscribe((kind, match) => {
  if (kind === "result") reviewGame(session.match, match);
  if (kind === "profile") scheduleReviewBackfill();
  if (kind === "inviteRoom") {
    const page = match.setup ? "#tools/custom" : "#chess";
    if ((location.hash || "#chess") !== page) location.hash = page;
  }
  if (kind !== "state" || match.matchId === previousMatch) return;
  previousMatch = match.matchId;
  if (match.setup) {
    if (location.hash !== "#tools/custom") location.hash = "#tools/custom";
    return;
  }
  if (!session.network && !["", "#chess"].includes(location.hash)) return;
  const page = "#chess";
  if ((location.hash || "#chess") !== page) location.hash = page;
});
let backfillTimer;
function scheduleReviewBackfill() {
  clearTimeout(backfillTimer);
  backfillTimer = setTimeout(() => {
    if (!document.body.classList.contains("signed-out")) {
      backfillProfileReviews(Object.values(session.profile.history ?? {}), session.account?.username);
    }
  }, 900);
}
onPracticeChange(scheduleReviewBackfill);
window.addEventListener("online", () => void syncPractice({ pull: true }).then(scheduleReviewBackfill));
function enterGame() {
  tabOrder.load();
  void syncPractice({ pull: true }).then(scheduleReviewBackfill);
  if (!new URL(location.href).searchParams.has("invite")) restoreBotGame();
  document.body.classList.remove("signed-out");
  document.querySelector("#logout").textContent = session.account ? "Log out" : "Log In";
  navigate();
  const url = new URL(location.href);
  const invite = url.searchParams.get("invite");
  if (invite !== null) {
    action("joinInvite", { code: invite });
    url.searchParams.delete("invite");
    history.replaceState(history.state, "", url);
  }
}

document.querySelector("#logout").addEventListener("click", async event => {
  const button = event.currentTarget;
  if (!session.account) return returnToWelcome();
  button.disabled = true;
  try { await changeAccount({ kind: "logout" }); }
  catch (error) { button.disabled = false; button.textContent = "Retry logout"; }
});

if (await connect()) enterGame();
else showWelcome(content, enterGame, session.notice);
