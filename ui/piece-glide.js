const activeGlides = new WeakMap();

export function glidePiece(slot, { from, to }) {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches || from === to) return;
  const source = slot.querySelector(`[data-square="${from}"]`)?.getBoundingClientRect();
  const destination = slot.querySelector(`[data-square="${to}"]`);
  const piece = destination?.querySelector(".chess-piece");
  if (!source?.width || !piece?.animate) return;
  const target = destination.getBoundingClientRect();
  const x = source.left + source.width / 2 - target.left - target.width / 2;
  const y = source.top + source.height / 2 - target.top - target.height / 2;
  activeGlides.get(piece)?.cancel();
  const animation = piece.animate([{ translate: `${x}px ${y}px` }, { translate: "0px 0px" }], {
    duration: Math.min(186, 83 + 15 * Math.hypot(x, y) / source.width),
    easing: "cubic-bezier(.20,.64,.28,1)"
  });
  activeGlides.set(piece, animation);
  const clean = () => { if (activeGlides.get(piece) === animation) activeGlides.delete(piece); };
  animation.addEventListener("finish", clean, { once: true });
  animation.addEventListener("cancel", clean, { once: true });
  return animation;
}
