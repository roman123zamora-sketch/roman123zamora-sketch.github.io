export function addBoardFlip(slot, redraw) {
  let flipped = false;
  const controls = document.createElement("div");
  controls.className = "board-flip-controls";
  const button = document.createElement("button");
  button.type = "button";
  button.className = "board-flip";
  button.innerHTML = '<span aria-hidden="true">⇄</span> Flip board';
  button.setAttribute("aria-pressed", "false");
  button.onclick = () => {
    flipped = !flipped;
    button.setAttribute("aria-pressed", String(flipped));
    redraw();
  };
  controls.append(button);
  slot.closest(".board-and-eval")?.after(controls);
  if (!controls.parentElement) slot.after(controls);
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
