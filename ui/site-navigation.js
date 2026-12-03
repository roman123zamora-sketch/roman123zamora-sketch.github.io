import { action, connect, getAudioSettings, updateAudioSettings, unlockSound, playSound, session, subscribe } from "../game/session.js";
import { showWelcome } from "./account-view.js";
import rankings from "../tabs/rankings.js";
import { changeAccount, returnToWelcome, restoreBotGame } from "../game/session.js";
import chess from "../tabs/chess.js";
import fourPlayerChess from "../tabs/four-player-chess.js";
import { createTabOrder } from "./tab-order.js";
import profile from "../tabs/profile.js";
import learn from "../tabs/learn.js";
import practice from "../tabs/practice.js";
import { reviewGame, syncPractice } from "../game/practice.js";

const pages = new Map([
  ["chess", chess],
  ["4-player-chess", fourPlayerChess],
  ["profile", content => profile(content, tabOrder.reset)],
  ["rankings", rankings],
  ["learn", learn],
  ["practice", practice]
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
  if (location.hash === "#chess/guided") history.replaceState(history.state, "", "#practice/guided");
  const hash = location.hash.slice(1);
  const page = ["rankings", "practice"].includes(hash.split("/")[0]) ? hash.split("/")[0] : pages.has(hash) ? hash : "chess";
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
  if (previousBoard && nextBoard && previousBoard.bottom > 0 && previousBoard.top < innerHeight) {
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
let tabbing = false;
document.addEventListener("keydown", event => {
  if (event.isTrusted && event.key === "Tab") {
    tabbing = true;
    setTimeout(() => { tabbing = false; }, 0);
  }
  if (event.isTrusted) unlockSound();
}, { capture: true });
document.addEventListener("pointerover", event => {
  if (event.pointerType !== "mouse") return;
  const control = event.target.closest(soundControl);
  if (control && !control.contains(event.relatedTarget)) playSound("hover");
});
document.addEventListener("focusin", event => {
  const control = event.target.closest(soundControl);
  if (tabbing && event.isTrusted && control?.matches(":focus-visible") && !control.contains(event.relatedTarget)) {
    playSound("hover");
  }
});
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
  if (kind === "inviteRoom") {
    const page = match.guided ? "#practice/challenge" : match.variant === "four" ? "#4-player-chess" : "#chess";
    if ((location.hash || "#chess") !== page) location.hash = page;
  }
  if (kind !== "state" || match.matchId === previousMatch) return;
  previousMatch = match.matchId;
  if (match.mode === "guidedOnline") {
    const practiceRoute = location.hash.split("/")[1];
    const viewingRetry = location.hash.startsWith("#practice/") &&
      /^(?:game|saved)%3A/i.test(practiceRoute ?? "");
    if (!viewingRetry && location.hash !== "#practice/challenge") location.hash = "#practice/challenge";
    return;
  }
  if (match.botMode === "guided" && match.variant === "chess") {
    if (!location.hash.startsWith("#practice")) location.hash = "#practice/guided";
    return;
  }
  if ((location.hash.startsWith("#practice")) || (!session.network && !["", "#chess", "#4-player-chess"].includes(location.hash))) return;
  const page = match.variant === "four" ? "#4-player-chess" : "#chess";
  if ((location.hash || "#chess") !== page) location.hash = page;
});
window.addEventListener("online", () => syncPractice({ pull: true }));
function enterGame() {
  tabOrder.load();
  syncPractice({ pull: true });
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
