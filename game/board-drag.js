import { createChessPiece } from "../ui/chess-pieces.js";

export function bindBoardDrag(board, { begin, end: finish, drop, captureIntent }) {
  let gesture;
  let returning;
  let frame = 0;
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");

  function float(now) {
    frame = 0;
    if (!gesture?.ghost) return;
    const { ghost, targetX, targetY } = gesture;
    const elapsed = Math.min(40, now - gesture.lastFrame);
    gesture.lastFrame = now;
    const dx = targetX - gesture.floatX;
    const dy = targetY - gesture.floatY;
    const distance = Math.hypot(dx, dy);
    const follow = distance < .25 || reducedMotion.matches ? 1 :
      Math.max(1 - Math.exp(-elapsed / 32), 1 - 34 / distance);
    gesture.floatX += dx * follow;
    gesture.floatY += dy * follow;
    ghost.style.translate = `calc(${gesture.floatX}px - 50%) calc(${gesture.floatY}px - 70%)`;
    if (follow < 1) frame = requestAnimationFrame(float);
  }
  let suppressClick = false;
  let forwardingTap = false;
  const controller = new AbortController();
  const options = { signal: controller.signal };

  function clearOrigin() {
    board.querySelector("[data-drag-origin]")?.removeAttribute("data-drag-origin");
    board.classList.remove("piece-dragging");
  }

  function clear(reseat = false) {
    returning?.animation.cancel();
    returning?.ghost.remove();
    if (returning) finish();
    returning = null;
    clearOrigin();
    if (!gesture) return;
    cancelAnimationFrame(frame);
    frame = 0;
    const { id, ghost } = gesture;
    gesture = null;
    ghost?.remove();
    if (ghost) finish(reseat);
    if (board.hasPointerCapture(id)) board.releasePointerCapture(id);
  }

  board.addEventListener("pointerdown", event => {
    if (!event.isPrimary || event.button !== 0 || gesture) return;
    suppressClick = false;
    clear();
    const square = event.target.closest("button[data-square]");
    if (!square) return;
    const piece = square.querySelector(".chess-piece");
    gesture = {
      id: event.pointerId, from: square.dataset.square, art: square.matches(".drag-enabled") ? piece?.dataset.art : undefined,
      intent: captureIntent?.(),
      x: event.clientX, y: event.clientY, size: piece?.getBoundingClientRect().width
    };
  }, options);

  window.addEventListener("pointermove", event => {
    if (gesture?.id !== event.pointerId) return;
    if (!gesture.ghost) {
      if (Math.hypot(event.clientX - gesture.x, event.clientY - gesture.y) < 7) return;
      if (!gesture.art) { clear(); return; }
      try { board.setPointerCapture(event.pointerId); } catch { /* Window listeners still track the pointer. */ }
      suppressClick = true;
      board.classList.add("piece-dragging");
      const [type, color] = gesture.art.split("-");
      const ghost = createChessPiece(type, color);
      ghost.classList.add("pointer-piece");
      ghost.setAttribute("aria-hidden", "true");
      ghost.style.inlineSize = gesture.size + "px";
      document.body.append(ghost);
      gesture.ghost = ghost;
      gesture.floatX = gesture.x;
      gesture.floatY = gesture.y;
      gesture.lastFrame = performance.now() - 16;
      const started = gesture;
      if (!begin(started.from, started.intent)) { clear(); return; }
      if (gesture !== started) return;
      board.querySelector(`[data-square="${started.from}"]`)?.setAttribute("data-drag-origin", "");
    }
    gesture.targetX = event.clientX;
    gesture.targetY = event.clientY;
    if (reducedMotion.matches) float(performance.now());
    else if (!frame) frame = requestAnimationFrame(float);
  }, options);

  function end(event) {
    if (gesture?.id !== event.pointerId) return;
    const { from, ghost, id, x, y, intent, art } = gesture;
    const destination = event.type === "pointerup"
      ? document.elementFromPoint(event.clientX, event.clientY)?.closest("button[data-square]")
      : null;
    if (!ghost || event.type !== "pointerup") {
      clear(Boolean(ghost));
      if (!ghost && event.pointerType === "touch" && destination && board.contains(destination)) {
        const target = destination.dataset.square;
        const distance = Math.hypot(event.clientX - x, event.clientY - y);
        suppressClick = true;
        if (target === from && distance < 7) {
          forwardingTap = true;
          try { destination.click(); } finally { forwardingTap = false; }
        } else if (art && target !== from && distance >= 7 && begin(from, intent)) {
          // A browser can coalesce the final movement into pointerup.
          const accepted = drop(from, target, intent);
          finish(!accepted);
        }
      }
      return;
    }

    cancelAnimationFrame(frame);
    frame = 0;
    gesture = null;
    clearOrigin();
    if (board.hasPointerCapture(id)) board.releasePointerCapture(id);
    const accepted = destination && board.contains(destination) && drop(from, destination.dataset.square, intent);
    const reseat = !destination || !board.contains(destination) || destination.dataset.square === from;
    if (accepted || reducedMotion.matches || !ghost.animate) {
      ghost.remove();
      finish(!accepted && reseat);
      return;
    }
    const animation = ghost.animate([
      { translate: ghost.style.translate, opacity: 1 },
      { translate: `calc(${x}px - 50%) calc(${y}px - 70%)`, opacity: 0 }
    ], { duration: 110, easing: "ease-out" });
    returning = { ghost, animation };
    animation.onfinish = () => {
      if (returning?.ghost !== ghost) return;
      returning = null;
      ghost.remove();
      finish(reseat);
    };
  }

  for (const type of ["pointerup", "pointercancel"]) window.addEventListener(type, end, options);
  window.addEventListener("blur", () => clear(true), options);
  board.addEventListener("lostpointercapture", event => {
    // Touch starts with implicit capture on the piece. Its capture is lost
    // when the gesture transfers to the board.
    if (event.target === board) end(event);
  }, options);
  board.addEventListener("click", event => {
    if (!suppressClick || forwardingTap ||
        (!event.detail && !event.pointerType && !event.sourceCapabilities?.firesTouchEvents)) return;
    suppressClick = false;
    event.stopPropagation();
  }, { ...options, capture: true });
  return {
    get source() { return gesture?.art ? gesture.from : undefined; },
    get intent() { return gesture?.intent; },
    cancel: clear,
    destroy() { clear(); controller.abort(); }
  };
}
