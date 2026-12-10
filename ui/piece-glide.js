export function glidePiece(slot, { from, to }) {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  const source = slot.querySelector(`[data-square="${from}"]`)?.getBoundingClientRect();
  const destination = slot.querySelector(`[data-square="${to}"]`);
  const piece = destination?.querySelector(".chess-piece");
  if (!source || !piece) return;
  const { left, top } = destination.getBoundingClientRect();
  const x = source.left - left;
  const y = source.top - top;
  return piece.animate([{ translate: `${x}px ${y}px` }, { translate: "0 0" }], {
    duration: Math.max(65, Math.min(150, Math.hypot(x, y) / 3)),
    easing: "linear"
  });
}
