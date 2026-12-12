const root = document.documentElement;
const boardSelector = ".board:not(.sample)";
const controls = 'button:not(:disabled), a[href], summary, select, input[type="checkbox"], input[type="radio"], [role="button"]';
let boardPointer;
let pressTimer;

function reset() {
  boardPointer = undefined;
  root.classList.remove("cursor-board-pressed");
}

window.addEventListener("pointerdown", event => {
  if (event.pointerType !== "mouse" || event.button !== 0) return;
  const element = event.target;
  if (!(element instanceof Element)) return;
  if (element.closest(boardSelector)) {
    boardPointer = event.pointerId;
    root.classList.add("cursor-board-pressed");
  } else if (element.closest(controls)) {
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
  if (event.pointerId === boardPointer && !(event.buttons & 1)) reset();
}, { passive: true });
window.addEventListener("blur", reset);
window.addEventListener("keydown", event => { if (event.key === "Escape") reset(); });
document.addEventListener("visibilitychange", () => { if (document.hidden) reset(); });
