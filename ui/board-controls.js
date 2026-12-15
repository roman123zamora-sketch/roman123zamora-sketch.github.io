import { flipIcon } from "./icon-art.js";

export function addBoardFlip(slot, redraw) {
  let flipped = false;
  const controls = document.createElement("div");
  controls.className = "board-action-bar";
  const button = document.createElement("button");
  button.type = "button";
  button.className = "board-flip";
  button.innerHTML = `${flipIcon}<span>Flip board</span>`;
  button.setAttribute("aria-pressed", "false");
  button.onclick = () => {
    flipped = !flipped;
    button.setAttribute("aria-pressed", String(flipped));
    redraw();
  };
  const stage = slot.closest(".board-stage");
  const actions = stage?.querySelectorAll(":scope > :is(.puzzle-game-controls, .learn-next, .replay-actions, .board-history-controls, .quick-play, .premove-controls)");
  if (actions?.length) {
    const group = document.createElement("div");
    group.className = "board-action-groups";
    group.append(...actions);
    controls.append(group);
  }
  controls.append(button);
  (slot.closest(".board-and-eval") ?? slot).after(controls);
  return (side = "w") => flipped ? (side === "b" ? "w" : "b") : side;
}

export function bindHistoryWheel(slot, canStep, step) {
  let distance = 0;
  let previous = 0;
  slot.addEventListener("wheel", event => {
    if (event.ctrlKey || event.shiftKey || event.buttons || !event.deltaY ||
        Math.abs(event.deltaX) > Math.abs(event.deltaY)) return;
    const direction = Math.sign(event.deltaY);
    if (!canStep(direction)) { distance = 0; return; }
    event.preventDefault();
    const now = performance.now();
    if (now - previous > 180 || Math.sign(distance) !== direction) distance = 0;
    previous = now;
    distance += event.deltaY * (event.deltaMode ? 36 : 1);
    if (Math.abs(distance) < 32) return;
    distance = 0;
    step(direction);
  }, { passive: false });
}
