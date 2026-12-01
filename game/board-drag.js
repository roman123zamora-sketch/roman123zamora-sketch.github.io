import { createChessPiece } from "../ui/chess-pieces.js";

export function bindBoardDrag(board, { begin, end: finish, drop }) {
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
  const controller = new AbortController();
  const options = { signal: controller.signal };

  function clear(reseat = false) {
    returning?.animation.cancel();
    returning?.ghost.remove();
    if (returning) finish();
    returning = null;
    if (!gesture) return;
    cancelAnimationFrame(frame);
    frame = 0;
    const { id, ghost } = gesture;
    gesture = null;
    board.classList.remove("piece-dragging");
    ghost?.remove();
    if (ghost) finish(reseat);
    if (board.hasPointerCapture(id)) board.releasePointerCapture(id);
  }

  board.addEventListener("pointerdown", event => {
    if (!event.isPrimary || event.button !== 0 || gesture) return;
    suppressClick = false;
    clear();
    const square = event.target.closest(".drag-enabled");
    if (!square) return;
    const piece = square.querySelector(".chess-piece");
    if (!piece) return;
    const [type, color] = piece.dataset.art.split("-");
    gesture = {
      id: event.pointerId, from: square.dataset.square, type, color,
      x: event.clientX, y: event.clientY, size: piece.getBoundingClientRect().width
    };
  }, options);

  window.addEventListener("pointermove", event => {
    if (gesture?.id !== event.pointerId) return;
    if (!gesture.ghost) {
      if (Math.hypot(event.clientX - gesture.x, event.clientY - gesture.y) < 7) return;
      board.setPointerCapture(event.pointerId);
      suppressClick = true;
      board.classList.add("piece-dragging");
      const ghost = createChessPiece(gesture.type, gesture.color);
      ghost.classList.add("pointer-piece");
      ghost.setAttribute("aria-hidden", "true");
      ghost.style.inlineSize = gesture.size + "px";
      document.body.append(ghost);
      gesture.ghost = ghost;
      gesture.floatX = gesture.x;
      gesture.floatY = gesture.y;
      gesture.lastFrame = performance.now() - 16;
      if (!begin(gesture.from)) { clear(); return; }
    }
    gesture.targetX = event.clientX;
    gesture.targetY = event.clientY;
    if (reducedMotion.matches) float(performance.now());
    else if (!frame) frame = requestAnimationFrame(float);
  }, options);

  function end(event) {
    if (gesture?.id !== event.pointerId) return;
    const { from, ghost, id, x, y } = gesture;
    const destination = ghost && event.type === "pointerup"
      ? document.elementFromPoint(event.clientX, event.clientY)?.closest("[data-square]")
      : null;
    if (!ghost || event.type !== "pointerup") { clear(Boolean(ghost)); return; }

    cancelAnimationFrame(frame);
    frame = 0;
    gesture = null;
    board.classList.remove("piece-dragging");
    if (board.hasPointerCapture(id)) board.releasePointerCapture(id);
    const accepted = destination && board.contains(destination) && drop(from, destination.dataset.square);
    const reseat = !destination || !board.contains(destination) || destination.dataset.square === from;
    if (accepted || reducedMotion.matches) {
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
  board.addEventListener("lostpointercapture", event => {
    // Touch starts with implicit capture on the piece. Its capture is lost
    // when the gesture transfers to the board.
    if (event.target === board) end(event);
  }, options);
  board.addEventListener("click", event => {
    if (!suppressClick || !event.detail) return;
    suppressClick = false;
    event.stopPropagation();
  }, { ...options, capture: true });
  return {
    cancel: clear,
    destroy() { clear(); controller.abort(); }
  };
}
