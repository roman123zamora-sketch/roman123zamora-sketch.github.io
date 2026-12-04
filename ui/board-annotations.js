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
    const cell = target?.closest?.(".square");
    return cell && slot.contains(cell) ? cell : undefined;
  };

  let cells = new Map();
  let preview;

  function drawRoute(route, area, group = document.createElementNS(NS, "g")) {
    const first = cells.get(route[0]), last = cells.get(route.at(-1));
    if (!first || !last) return;
    const points = route.map(address => {
      const rect = cells.get(address)?.getBoundingClientRect();
      if (rect) return { x: rect.left + rect.width / 2 - area.left, y: rect.top + rect.height / 2 - area.top };
    });
    if (!points[1] && points.length === 3) {
      const horizontal = file(route[1]) !== file(route[0]);
      points[1] = horizontal ? { x: points[2].x, y: points[0].y } : { x: points[0].x, y: points[2].y };
    }
    if (points.some(point => !point)) return;
    const edge = first.getBoundingClientRect().width;
    const width = edge / 5;
    const tip = points.at(-1);
    const direction = vector(points.at(-2), tip);
    const base = shifted(tip, direction, -.3 * edge / Math.max(Math.abs(direction.x), Math.abs(direction.y)));
    const start = shifted(points[0], vector(points[0], points[1]), .3 * edge);
    if (!group.firstChild) {
      group.append(document.createElementNS(NS, "polyline"), document.createElementNS(NS, "polygon"));
    }
    const [line, polygon] = group.children;
    const pointString = ({ x, y }) => `${x},${y}`;
    line.setAttribute("points", [start, ...points.slice(1, -1), base].map(pointString).join(" "));
    line.setAttribute("stroke-width", width);
    const normal = { x: -direction.y, y: direction.x };
    polygon.setAttribute("points", [tip, shifted(base, normal, width), shifted(base, normal, -width)].map(pointString).join(" "));
    if (group.parentNode !== overlay) overlay.append(group);
    return group;
  }

  function routeTo(to) {
    if (!gesture) return;
    return annotationRoute(gesture.from, to, address => cells.has(address), gesture.waypoints);
  }

  function renderPreview(area = host.getBoundingClientRect()) {
    const route = routeTo(gesture?.to);
    if (!route || !area.width || !area.height) {
      preview?.remove();
      return;
    }
    preview = drawRoute(route, area, preview);
    if (preview) {
      preview.classList.add("annotation-preview");
    }
  }

  function render() {
    const area = host.getBoundingClientRect();
    if (!area.width || !area.height) return;
    overlay.setAttribute("viewBox", `0 0 ${area.width} ${area.height}`);
    overlay.replaceChildren();
    cells = new Map([...slot.querySelectorAll(".square")].map(cell => [cellAddress(cell), cell]));
    for (const [address, cell] of cells) cell.classList.toggle("analysis-marked", marked.has(address));
    for (const route of arrows.values()) drawRoute(route, area);
    if (gesture) renderPreview(area);
  }

  function cancelGesture() {
    const pointer = gesture?.id;
    gesture = undefined;
    if (pointer !== undefined && slot.hasPointerCapture(pointer)) slot.releasePointerCapture(pointer);
    preview?.remove();
    preview = undefined;
  }

  const clear = () => {
    cancelGesture();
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
    const from = event.button === 2 && cellAddress(cellAt(event.target));
    if (!from) return;
    event.preventDefault();
    cancelGesture();
    gesture = { id: event.pointerId, from, to: from, waypoints: [] };
    try { slot.setPointerCapture(event.pointerId); } catch { /* Window listeners still track the drag. */ }
  }, options);
  window.addEventListener("pointermove", event => {
    if (gesture?.id !== event.pointerId) return;
    if (!(event.buttons & 2)) { cancelGesture(); return; }
    const square = cellAddress(cellAt(document.elementFromPoint(event.clientX, event.clientY)));
    if (square === gesture.to) return;
    gesture.to = square;
    // Returning to the origin lets the player choose a fresh knight approach
    // within the same drag. Each endpoint still decides the shape from scratch.
    if (square === gesture.from) gesture.waypoints.length = 0;
    else if (square && !gesture.waypoints.includes(square)) gesture.waypoints.push(square);
    renderPreview();
  }, options);
  window.addEventListener("pointerup", event => {
    if (gesture?.id !== event.pointerId || event.button !== 2) return;
    const { from } = gesture;
    const to = cellAddress(cellAt(document.elementFromPoint(event.clientX, event.clientY)));
    const route = routeTo(to);
    cancelGesture();
    if (!to) return;
    if (from === to) {
      if (!marked.delete(to) && !onRightClick?.()) marked.add(to);
    } else if (route) {
      const key = route.join("-");
      if (!arrows.delete(key)) arrows.set(key, route);
    }
    render();
  }, options);
  window.addEventListener("pointercancel", event => {
    if (gesture?.id === event.pointerId) cancelGesture();
  }, options);
  slot.addEventListener("lostpointercapture", event => {
    if (gesture?.id === event.pointerId) cancelGesture();
  }, options);
  window.addEventListener("blur", cancelGesture, options);
  const resize = new ResizeObserver(render);
  resize.observe(host);
  const changes = new MutationObserver(render);
  changes.observe(slot, { childList: true, subtree: true });
  render();
  return {
    clear,
    destroy() { cancelGesture(); controller.abort(); resize.disconnect(); changes.disconnect(); overlay.remove(); }
  };
}
