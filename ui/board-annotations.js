const NS = "http://www.w3.org/2000/svg";
const file = address => address.charCodeAt(0) - 97;
const rank = address => Number(address.slice(1));
const addressAt = (x, y) => String.fromCharCode(97 + x) + y;
const cellAddress = cell => cell?.getAttribute("aria-label")?.split(",")[0];
const vector = (first, second) => {
  const length = Math.hypot(second.x - first.x, second.y - first.y);
  return { x: (second.x - first.x) / length, y: (second.y - first.y) / length };
};
const shifted = (point, direction, distance) => ({ x: point.x + direction.x * distance, y: point.y + direction.y * distance });

export function annotationRoute(from, to, isSquare = () => true, waypoints = []) {
  if (!from || !to || from === to || !isSquare(from) || !isSquare(to)) return;
  const x = file(from), y = rank(from), dx = file(to) - x, dy = rank(to) - y;
  const ax = Math.abs(dx), ay = Math.abs(dy);
  if (ax * ay === 2) {
    const longFirst = ax === 2 ? addressAt(x + dx, y) : addressAt(x, y + dy);
    const shortFirst = ax === 2 ? addressAt(x, y + dy) : addressAt(x + dx, y);
    const bend = waypoints.find(square => square === longFirst || square === shortFirst) ?? longFirst;
    return [from, bend, to];
  }
  if (dx && dy && ax !== ay) return;
  const length = Math.max(ax, ay);
  for (let step = 1; step < length; step++) {
    if (!isSquare(addressAt(x + Math.sign(dx) * step, y + Math.sign(dy) * step))) return;
  }
  return [from, to];
}

export function bindBoardAnnotations(slot, { onRightClick } = {}) {
  const controller = new AbortController();
  const arrows = new Map();
  const marked = new Set();
  const overlay = document.createElementNS(NS, "svg");
  overlay.classList.add("board-annotations");
  overlay.setAttribute("aria-hidden", "true");
  slot.after(overlay);
  const host = slot.parentElement;
  host.classList.add("annotation-host");
  let gesture;
  const cellAt = target => {
    const cell = target?.closest?.(".square:not(.cutout)");
    return cell && slot.contains(cell) ? cell : undefined;
  };

  function render() {
    const area = host.getBoundingClientRect();
    if (!area.width || !area.height) return;
    overlay.setAttribute("viewBox", `0 0 ${area.width} ${area.height}`);
    overlay.replaceChildren();
    const cells = new Map([...slot.querySelectorAll(".square:not(.cutout)")].map(cell => [cellAddress(cell), cell]));
    for (const [address, cell] of cells) cell.classList.toggle("analysis-marked", marked.has(address));
    for (const route of arrows.values()) {
      const first = cells.get(route[0]), last = cells.get(route.at(-1));
      if (!first || !last) continue;
      const points = route.map(address => {
        const cell = cells.get(address);
        if (!cell) return;
        const rect = cell.getBoundingClientRect();
        return { x: rect.left + rect.width / 2 - area.left, y: rect.top + rect.height / 2 - area.top };
      });
      if (!points[1] && points.length === 3) {
        const horizontal = file(route[1]) !== file(route[0]);
        points[1] = horizontal ? { x: points[2].x, y: points[0].y } : { x: points[0].x, y: points[2].y };
      }
      if (points.some(point => !point)) continue;
      const edge = first.getBoundingClientRect().width;
      const width = edge / 5;
      const tip = points.at(-1);
      const direction = vector(points.at(-2), tip);
      const base = shifted(tip, direction, -.3 * edge / Math.max(Math.abs(direction.x), Math.abs(direction.y)));
      const start = shifted(points[0], vector(points[0], points[1]), .3 * edge);
      const line = document.createElementNS(NS, "polyline");
      const polygon = document.createElementNS(NS, "polygon");
      const pointString = ({ x, y }) => `${x},${y}`;
      line.setAttribute("points", [start, ...points.slice(1, -1), base].map(pointString).join(" "));
      line.setAttribute("stroke-width", width);
      const normal = { x: -direction.y, y: direction.x };
      polygon.setAttribute("points", [tip, shifted(base, normal, width), shifted(base, normal, -width)].map(pointString).join(" "));
      const group = document.createElementNS(NS, "g");
      group.append(line, polygon);
      overlay.append(group);
    }
  }
  const clear = () => {
    if (!arrows.size && !marked.size) return;
    arrows.clear();
    marked.clear();
    render();
  };
  const options = { signal: controller.signal };
  slot.addEventListener("contextmenu", event => event.preventDefault(), options);
  document.addEventListener("pointerdown", event => {
    if (event.button === 0) clear();
  }, { ...options, capture: true });
  slot.addEventListener("pointerdown", event => {
    if (event.button === 2) gesture = { id: event.pointerId, from: cellAddress(cellAt(event.target)), waypoints: [] };
  }, options);
  window.addEventListener("pointermove", event => {
    if (gesture?.id !== event.pointerId) return;
    const square = cellAddress(cellAt(document.elementFromPoint(event.clientX, event.clientY)));
    if (square && !gesture.waypoints.includes(square)) gesture.waypoints.push(square);
  }, options);
  window.addEventListener("pointerup", event => {
    if (gesture?.id !== event.pointerId || event.button !== 2) return;
    const { from, waypoints } = gesture;
    gesture = undefined;
    const to = cellAddress(cellAt(document.elementFromPoint(event.clientX, event.clientY)));
    if (!from || !to) return;
    if (from === to) {
      if (!marked.delete(to) && !onRightClick?.()) marked.add(to);
    } else {
      const route = annotationRoute(from, to, address =>
        Boolean(slot.querySelector(`.square:not(.cutout)[aria-label^="${address},"]`)), waypoints);
      if (route) {
        const key = route.join("-");
        if (!arrows.delete(key)) arrows.set(key, route);
      }
    }
    render();
  }, options);
  window.addEventListener("pointercancel", () => { gesture = undefined; }, options);
  const resize = new ResizeObserver(render);
  resize.observe(host);
  const changes = new MutationObserver(render);
  changes.observe(slot, { childList: true, subtree: true });
  return {
    clear,
    destroy() { controller.abort(); resize.disconnect(); changes.disconnect(); overlay.remove(); }
  };
}
