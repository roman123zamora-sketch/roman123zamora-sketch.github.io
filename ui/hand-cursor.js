const root = document.documentElement;
const boardSelector = ".board:not(.sample)";
const controls = 'button:not(:disabled), a[href], summary, select, input[type="checkbox"], input[type="radio"], [role="button"]';
let boardPointer;
let boardButton;
let pressTimer;

function reset() {
  boardPointer = undefined;
  root.classList.remove("cursor-board-pressed");
}

window.addEventListener("pointerdown", event => {
  if (event.pointerType !== "mouse") return;
  const element = event.target;
  if (!(element instanceof Element)) return;
  if (element.closest(boardSelector) && (event.button === 0 || event.button === 2)) {
    boardPointer = event.pointerId;
    boardButton = event.button === 0 ? 1 : 2;
    root.classList.add("cursor-board-pressed");
  } else if (event.button === 0 && element.closest(controls)) {
    root.classList.add("cursor-control-pressed");
    clearTimeout(pressTimer);
    pressTimer = setTimeout(() => root.classList.remove("cursor-control-pressed"), 120);
  }
}, { capture: true, passive: true });

for (const eventName of ["pointerup", "pointercancel", "lostpointercapture"]) {
  window.addEventListener(eventName, event => {
    if (event.pointerId === boardPointer) reset();
  }, { capture: true, passive: true });
}
window.addEventListener("pointermove", event => {
  if (event.pointerId === boardPointer && !(event.buttons & boardButton)) reset();
}, { passive: true });
window.addEventListener("blur", reset);
window.addEventListener("keydown", event => { if (event.key === "Escape") reset(); });
document.addEventListener("visibilitychange", () => { if (document.hidden) reset(); });
