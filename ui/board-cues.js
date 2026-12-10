import { annotationRoute, arrowShape } from "./board-annotations.js";

export function drawBoardCues(teacher, overflow, cues, board, state) {
  teacher.replaceChildren();
  overflow.replaceChildren();
  overflow.hidden = true;
  if (!cues.length) return;
  const ns = "http://www.w3.org/2000/svg";
  const svg = document.createElementNS(ns, "svg");
  const area = teacher.getBoundingClientRect();
  const { width, height } = area;
  if (!width || !height) return;
  svg.setAttribute("viewBox", `0 0 ${width} ${height}`);
  const squares = new Map([...board.querySelectorAll("[data-square]")].map(cell => [cell.dataset.square, cell]));
  const edgeWidth = squares.values().next().value?.getBoundingClientRect().width ?? width / 8;
  const point = square => {
    const rect = squares.get(square).getBoundingClientRect();
    return [rect.left + rect.width / 2 - area.left, rect.top + rect.height / 2 - area.top];
  };
  const tips = document.createElement("div");
  tips.className = "opening-teacher-tips";
  tips.setAttribute("aria-label", "Move guidance");
  const placements = [];
  cues.forEach(({ move: { from, to }, color, title, reason }) => {
    let route = annotationRoute(from, to) ?? [from, to];
    if (route.length === 3 && state.board[route[1]]) {
      const alternate = annotationRoute(to, from).reverse();
      if (!state.board[alternate[1]]) route = alternate;
    }
    const points = route.map(point);
    const [tx, ty] = points.at(-1);
    svg.append(arrowShape(points.map(([x, y]) => ({ x, y })), edgeWidth, color));
    const tip = document.createElement("div");
    tip.className = "opening-teacher-tip";
    tip.style.setProperty("--cue", color);
    const label = document.createElement("strong");
    label.textContent = title;
    tip.append(label, document.createTextNode(reason));
    tips.append(tip);
    placements.push({ tip, points, tx, ty });
  });
  svg.setAttribute("aria-hidden", "true");
  teacher.append(svg, tips);
  const placed = [];
  const segments = placements.flatMap(({ points }) => points.slice(1).map((point, i) => [points[i], point]));

  function crossesArrow(rect) {
    // Reserve room for the stroke, arrowhead and bubble shadow.
    const padding = edgeWidth / 5 + 5;
    const min = [rect.left - padding, rect.top - padding];
    const max = [rect.left + rect.w + padding, rect.top + rect.h + padding];
    return segments.some(([start, end]) => {
      let enter = 0, exit = 1;
      for (const axis of [0, 1]) {
        const delta = end[axis] - start[axis];
        if (!delta) {
          if (start[axis] < min[axis] || start[axis] > max[axis]) return false;
          continue;
        }
        const a = (min[axis] - start[axis]) / delta;
        const b = (max[axis] - start[axis]) / delta;
        enter = Math.max(enter, Math.min(a, b));
        exit = Math.min(exit, Math.max(a, b));
      }
      return enter <= exit;
    });
  }

  for (const { tip, tx, ty } of placements) {
    const w = tip.offsetWidth, h = tip.offsetHeight;
    const x = tx, y = ty;
    const candidates = [];
    for (const offset of [0, .5, 1, 1.5, 2, 3, 4]) {
      const shift = offset * width / 8;
      const gap = edgeWidth / 5 + 8;
      for (const sign of [-1, 1]) {
        candidates.push([x + gap, y - h / 2 + sign * shift], [x - w - gap, y - h / 2 + sign * shift],
          [x - w / 2 + sign * shift, y - h - gap], [x - w / 2 + sign * shift, y + gap]);
      }
    }
    const distance = ({ left, top }) => Math.hypot(
      x - Math.max(left, Math.min(x, left + w)),
      y - Math.max(top, Math.min(y, top + h)));
    const best = candidates.map(([left, top]) => ({
      left: Math.max(4, Math.min(left, width - w - 4)),
      top: Math.max(4, Math.min(top, height - h - 4)), w, h
    })).sort((a, b) => distance(a) - distance(b)).find(rect =>
      w + 8 <= width && h + 8 <= height && !crossesArrow(rect) && !placed.some(other =>
        rect.left < other.left + other.w + 6 && rect.left + w + 6 > other.left &&
        rect.top < other.top + other.h + 6 && rect.top + h + 6 > other.top));
    if (best) {
      Object.assign(tip.style, { left: best.left + "px", top: best.top + "px" });
      placed.push(best);
    } else {
      overflow.hidden = false;
      overflow.append(tip);
    }
  }
}


const pieces = { K: "king", Q: "queen", R: "rook", B: "bishop", N: "knight", P: "pawn" };

export function moveCue(state, move, after) {
  const piece = pieces[state.board[move.from]?.[1]] ?? "piece";
  const victim = pieces[state.board[move.to]?.[1]];
  const castle = move.special?.startsWith("castle") || piece === "king" &&
    Math.abs(move.from.charCodeAt(0) - move.to.charCodeAt(0)) === 2;
  const enPassant = piece === "pawn" && !victim && move.from[0] !== move.to[0];
  const title = castle ? `Castle to ${move.to}` : `Move the ${piece} to ${move.to}`;
  let reason;
  if (after?.status === "checkmate" || move.san?.endsWith("#")) reason = "Gives checkmate.";
  else if (move.promotion) reason = `Promotes to a ${pieces[move.promotion]}.`;
  else if (castle) reason = "Moves the king and brings the rook into play.";
  else if (enPassant) reason = "Captures the pawn en passant.";
  else if (victim) reason = `Captures the ${victim}${after?.status === "check" || move.san?.endsWith("+") ? " with check" : ""}.`;
  else if (after?.status === "check" || move.san?.endsWith("+")) reason = "Gives check.";
  else if (piece === "pawn") reason = /^[de][45]$/.test(move.to) ? "Takes space in the center." : "Advances the pawn.";
  else if (["knight", "bishop"].includes(piece) && move.from[1] === (state.turn === "b" ? "8" : "1")) reason = `Develops the ${piece} from the back rank.`;
  else reason = `Repositions the ${piece}.`;
  return { move, color: "#176455", title, reason };
}
