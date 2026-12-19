const root = document.documentElement;
const fine = matchMedia("(any-pointer: fine)");
const controls = 'button:not(.square, :disabled, [aria-disabled="true"]), a[href]:not([aria-disabled="true"]), summary, select:not(:disabled), input:is([type="checkbox"], [type="radio"]):not(:disabled), [role="button"]:not([aria-disabled="true"])';
let pressed;
let buttonMask;
let control;

function reset() {
  pressed = undefined;
  root.classList.remove("cursor-board-pressed");
  control?.removeAttribute("data-cursor-pressed");
  control = undefined;
}

function preload() {
  if (!fine.matches) return;
  for (const kind of ["point", "open", "fist", "press"]) {
    const image = new Image();
    image.src = new URL(`../assets/cursor-${kind}.svg?v=glove`, import.meta.url);
  }
}
preload();
fine.addEventListener("change", preload);

window.addEventListener("pointerdown", event => {
  if (event.pointerType !== "mouse" || !event.isPrimary || !(event.target instanceof Element)) return;
  const target = event.target;
  reset();
  if (target.closest(".board:not(.sample)") &&
      (event.button === 2 || event.button === 0 && target.closest("button.square.drag-enabled"))) {
    root.classList.add("cursor-board-pressed");
  } else if (event.button === 0 && (control = target.closest(controls))) {
    control.setAttribute("data-cursor-pressed", "");
  } else return;
  pressed = event.pointerId;
  buttonMask = event.button === 2 ? 2 : 1;
}, { capture: true, passive: true });

for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) {
  window.addEventListener(type, event => {
    if (pressed === event.pointerId) reset();
  }, { capture: true, passive: true });
}
window.addEventListener("pointermove", event => {
  if (pressed === event.pointerId && !(event.buttons & buttonMask)) reset();
}, { passive: true });
window.addEventListener("blur", reset);
window.addEventListener("keydown", event => { if (event.key === "Escape") reset(); });
document.addEventListener("visibilitychange", () => { if (document.hidden) reset(); });
