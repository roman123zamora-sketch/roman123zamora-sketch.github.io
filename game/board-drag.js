import { createChessPiece } from "../ui/chess-pieces.js";

const settleEase = "cubic-bezier(.18,.72,.28,1)";
const threshold = type => type === "touch" ? 9 : type === "pen" ? 5 : 6;
const pixelOffset = (x, y) => `calc(${x}px - 50%) calc(${y}px - 50%)`;

export function bindBoardDrag(board, { begin, end: finish, drop, captureIntent }) {
  let gesture;
  let returning;
  let frame = 0;
  let hover;
  let suppressClick = false;
  let forwardingTap = false;
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  const controller = new AbortController();
  const options = { signal: controller.signal };

  const ownSquare = (x, y) => {
    const square = document.elementFromPoint(x, y)?.closest("button[data-square]");
    return square && board.contains(square) ? square : null;
  };

  function clearHover() {
    hover?.removeAttribute("data-drag-over");
    hover = null;
  }

  function paint(g) {
    if (!g.ghost) return;
    // Paint the latest sample once per frame. No trailing spring behind a
    // precise mouse drop; the lifted touch preview still uses the fingertip.
    g.ghost.style.translate = pixelOffset(g.targetX + g.offsetX, g.targetY + g.offsetY);
    const square = ownSquare(g.targetX, g.targetY);
    const target = square?.dataset.square === g.from ? null : square;
    if (target !== hover) {
      clearHover();
      hover = target;
      hover?.setAttribute("data-drag-over", "");
    }
  }

  function float() {
    frame = 0;
    if (gesture) paint(gesture);
  }

  function stopFrame() {
    if (frame) cancelAnimationFrame(frame);
    frame = 0;
  }

  function clearOrigin() {
    clearHover();
    board.querySelector("[data-drag-origin]")?.removeAttribute("data-drag-origin");
    board.classList.remove("piece-dragging");
  }

  function finishReturn() {
    const active = returning;
    if (!active) return;
    returning = null;
    active.animation.cancel();
    active.ghost.remove();
    finish(active.reseat);
  }

  function clear(reseat = false) {
    finishReturn();
    clearOrigin();
    if (!gesture) return;
    stopFrame();
    const active = gesture;
    gesture = null;
    active.ghost?.remove();
    if (board.hasPointerCapture(active.id)) board.releasePointerCapture(active.id);
    if (active.started) finish(reseat);
  }

  board.addEventListener("pointerdown", event => {
    if (!event.isPrimary || event.button !== 0 || gesture) return;
    suppressClick = false;
    clear();
    const square = event.target.closest("button[data-square]");
    if (!square) return;
    const piece = square.querySelector(".chess-piece");
    const rect = piece?.getBoundingClientRect();
    const touch = event.pointerType === "touch";
    gesture = {
      id: event.pointerId, from: square.dataset.square,
      art: square.matches(".drag-enabled") ? piece?.dataset.art : undefined,
      artTheme: piece?.dataset.artTheme, intent: captureIntent?.(),
      x: event.clientX, y: event.clientY, size: rect?.width ?? 0,
      targetX: event.clientX, targetY: event.clientY,
      offsetX: touch || !rect ? 0 : rect.left + rect.width / 2 - event.clientX,
      offsetY: touch ? -Math.min(24, (rect?.height ?? 0) * .28) :
        rect ? rect.top + rect.height / 2 - event.clientY : 0
    };
  }, options);

  window.addEventListener("pointermove", event => {
    const active = gesture;
    if (active?.id !== event.pointerId) return;
    active.targetX = event.clientX;
    active.targetY = event.clientY;
    if (!active.ghost) {
      if (Math.hypot(event.clientX - active.x, event.clientY - active.y) < threshold(event.pointerType)) return;
      if (!active.art) { clear(); return; }
      suppressClick = true;
      active.started = true;
      if (!begin(active.from, active.intent)) { clear(); return; }
      if (gesture !== active) return;
      try { board.setPointerCapture(event.pointerId); } catch { /* Window listeners still track the pointer. */ }
      const [type, color] = active.art.split("-");
      const ghost = createChessPiece(type, color, active.artTheme);
      ghost.classList.add("pointer-piece", "drag-ghost");
      ghost.setAttribute("aria-hidden", "true");
      ghost.style.inlineSize = active.size + "px";
      active.ghost = ghost;
      paint(active);
      document.body.append(ghost);
      board.classList.add("piece-dragging");
      board.querySelector(`[data-square="${active.from}"]`)?.setAttribute("data-drag-origin", "");
    } else if (!frame) frame = requestAnimationFrame(float);
  }, options);

  function end(event) {
    const active = gesture;
    if (active?.id !== event.pointerId) return;
    const { from, ghost, id, x, y, intent, art } = active;
    const destination = event.type === "pointerup" ? ownSquare(event.clientX, event.clientY) : null;
    if (!ghost || event.type !== "pointerup") {
      clear(Boolean(ghost));
      if (!ghost && event.pointerType === "touch" && destination) {
        const target = destination.dataset.square;
        const distance = Math.hypot(event.clientX - x, event.clientY - y);
        suppressClick = true;
        if (target === from && distance < threshold(event.pointerType)) {
          forwardingTap = true;
          try { destination.click(); } finally { forwardingTap = false; }
        } else if (art && target !== from && distance >= threshold(event.pointerType) && begin(from, intent)) {
          // A browser can coalesce the final movement into pointerup.
          const accepted = drop(from, target, intent);
          finish(!accepted);
        }
      }
      return;
    }

    stopFrame();
    gesture = null;
    clearOrigin();
    if (board.hasPointerCapture(id)) board.releasePointerCapture(id);
    const accepted = destination && drop(from, destination.dataset.square, intent);
    const reseat = !destination || destination.dataset.square === from;
    const origin = board.querySelector(`[data-square="${from}"]`)?.getBoundingClientRect();
    if (accepted || reducedMotion.matches || !ghost.animate || !origin?.width) {
      ghost.remove();
      finish(!accepted && reseat);
      return;
    }
    const translate = pixelOffset(origin.left + origin.width / 2, origin.top + origin.height / 2);
    ghost.classList.remove("drag-ghost");
    const animation = ghost.animate([
      { translate: ghost.style.translate, scale: 1.04, opacity: 1 },
      { translate, scale: 1, opacity: 1, offset: .8 },
      { translate, scale: 1, opacity: 0 }
    ], { duration: 155, easing: settleEase, fill: "forwards" });
    returning = { ghost, animation, reseat };
    animation.onfinish = () => {
      if (returning?.ghost === ghost) finishReturn();
    };
  }

  for (const type of ["pointerup", "pointercancel"]) window.addEventListener(type, end, options);
  window.addEventListener("blur", () => clear(true), options);
  window.addEventListener("keydown", event => { if (event.key === "Escape") clear(true); }, options);
  document.addEventListener("visibilitychange", () => { if (document.hidden) clear(true); }, options);
  board.addEventListener("lostpointercapture", event => {
    // Touch initially owns implicit capture on the square, not the board.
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
