import { toolIcon } from "../ui/tool-art.js";
import { glidePiece } from "../ui/piece-glide.js";
import { currentAvatar, playerAvatar } from "../ui/player-avatar.js";
import { openingFamilies } from "./opening-lines.js";
import { annotationRoute, bindBoardAnnotations } from "../ui/board-annotations.js";
import { drawMoveList } from "../ui/move-history.js";
import { addBoardFlip, bindHistoryWheel } from "../ui/board-controls.js";
import { bindBoardDrag } from "../game/board-drag.js";
import { createPositionTools } from "../game/position-tools.js";
import { playHistoryStepSound, playPositionMove, playSound } from "../game/session.js";
import { getTheme } from "../ui/board-themes.js";
import { board } from "../ui/chessboard.js";
import { showPromotionChoices } from "../ui/chess-pieces.js";
import { buildOpeningTree, moveKey } from "./opening-tree.js";

let cachedTree;
const colors = { w: "White", b: "Black" };
const cuePalette = ["#176455", "#54408c", "#8c451a", "#234e88", "#8c3359"];

export function openOpening(panel, lesson, progress, save, home, start) {
  panel.classList.add("learn-in-lesson");
  panel.innerHTML = `
    <div class="learn-workspace board-layout opening-workspace">
      <header class="learn-context panel">
        <button type="button" data-course>← Course</button>
        <h1 tabindex="-1"></h1>
        <div class="opening-sidebar"></div>
      </header>
      <section class="learn-position board-stage" aria-label="Opening board">
        <p class="learn-turn" aria-live="polite"></p>
        <div class="opening-board-wrap board-and-eval">
          <div class="board-slot" aria-busy="true"></div>
          <div class="opening-teacher"></div>
          <div class="opening-completion" hidden>
            <section class="panel opening-completion-card" role="dialog" aria-labelledby="opening-completion-title" aria-describedby="opening-completion-line">
              <span class="opening-completion-medal" aria-hidden="true">${toolIcon("completion")}</span>
              <h2 id="opening-completion-title">Opening complete!</h2>
              <p id="opening-completion-line"></p>
              <button type="button" class="primary" data-dismiss-completion>Keep studying</button>
            </section>
          </div>
        </div>
        <div class="opening-teacher-overflow" hidden></div>
        <p class="learn-feedback" role="status">Loading opening…</p>
        <div class="action-row learn-next">
          <button type="button" data-back>Back</button>
          <button type="button" data-replay>Replay</button>
          <button type="button" data-decision hidden>Back to decision</button>
          <button type="button" data-return hidden>Return to lesson</button>
          <button type="button" data-explore hidden>Explore position</button>
        </div>
      </section>
      <section class="match-info panel" aria-label="Players and move history">
        <ul class="players opening-players" aria-label="Players">
          <li data-player="b"><span class="player-name"></span><span class="help">Black</span></li>
          <li data-player="w"><span class="player-name"></span><span class="help">White</span></li>
        </ul>
        <h2>Move history</h2>
        <ol class="inset move-list opening-moves" aria-label="Opening move history"></ol>
      </section>
    </div>
    <dialog class="promotion-dialog" aria-label="Choose a promotion piece"><form method="dialog"><div class="action-row">
      <button value="Q">Queen</button><button value="R">Rook</button><button value="B">Bishop</button>
      <button value="N">Knight</button><button value="">Cancel</button>
    </div></form></dialog>`;
  const $ = selector => panel.querySelector(selector);
  const slot = $(".board-slot");
  const annotations = bindBoardAnnotations(slot);
  const boardSide = addBoardFlip(slot, render);
  const feedback = $(".learn-feedback");
  const teacher = $(".opening-teacher");
  const completion = $(".opening-completion");
  const dismissCompletion = $("[data-dismiss-completion]");
  dismissCompletion.onclick = () => {
    completion.hidden = true;
    $("[data-replay]").focus({ preventScroll: true });
  };
  completion.onkeydown = event => {
    if (event.key === "Escape") dismissCompletion.click();
  };
  const sidebar = $(".opening-sidebar");
  for (const family of openingFamilies) {
    const group = document.createElement("details");
    group.className = "puzzle-menu";
    group.open = family.id === lesson.family;
    group.dataset.family = family.id;
    const heading = document.createElement("summary");
    heading.textContent = family.title;
    group.append(heading);
    for (const line of family.lines) {
      const button = document.createElement("button");
      button.className = "learn-row";
      button.textContent = line.title;
      button.dataset.line = line.id;
      button.onclick = () => {
        if (!tree || busy || promotion.open) return;
        active = line.id;
        group.open = true;
        reset(selectedLine().jump ?? 0);
      };
      group.append(button);
    }
    sidebar.append(group);
  }
  const promotion = $("dialog");
  const tools = createPositionTools();
  let disposed = false;
  let tree, frames, selected, pending, promotionMoves, notice = "";
  let busy = true;
  let active = lesson.id;
  const stored = start === undefined ? progress[lesson.id] : null;
  const side = progress[lesson.id]?.side === "b" ? "b" : "w";
  let trail = [];
  let cueTrail = [];
  let floor = 0;
  let viewedPly;
  let exploring = null;
  const current = () => frames?.at(-1);
  const ply = () => trail.length;
  const selectedLine = () => tree.lines.get(active);

  function remember() {
    const record = { side, trail, cueTrail, floor, active, exploring };
    progress[active] = record;
    if (active !== lesson.id) progress[lesson.id] = record;
    save();
  }

  function recognition() {
    for (let index = frames.length - 1; index >= 0; index--) {
      const label = tree.positions.get(frames[index].key)?.recognition?.label;
      if (label) return label;
    }
    return "Starting position";
  }

  const root = () => tree.positions.get(current()?.key);
  const familyEdges = () => [...(root()?.edges.values() ?? [])]
    .filter(edge => edge.choices.some(choice => tree.lines.get(choice.id).family === selectedLine().family));
  const lineEdge = () => familyEdges().find(edge => edge.choices.some(choice => choice.id === active));

  function cueColors(edges) {
    const previousCue = cueTrail.at(-1);
    const currentColor = previousCue?.color;
    const continuation = currentColor && (edges.find(edge => edge.choices.some(choice => choice.id === previousCue.line)) ?? edges[0]);
    const remainder = continuation ? cuePalette.filter(color => color !== currentColor) : cuePalette;
    let next = 0;
    return new Map(edges.map(edge => [edge, edge === continuation ? currentColor : remainder[next++ % remainder.length]]));
  }

  function drawTeacher(edges, orientation) {
    teacher.replaceChildren();
    const overflow = $(".opening-teacher-overflow");
    overflow.replaceChildren();
    overflow.hidden = true;
    if (!edges.length) return;
    const ns = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(ns, "svg");
    svg.setAttribute("viewBox", "0 0 8 8");
    const point = square => {
      const file = square.charCodeAt(0) - 97;
      const rank = Number(square[1]);
      return orientation === "b" ? [7.5 - file, rank - .5] : [file + .5, 8.5 - rank];
    };
    const tips = document.createElement("div");
    tips.className = "opening-teacher-tips";
    tips.setAttribute("aria-label", "Teacher’s directions");
    const palette = cueColors(edges);
    const placements = [];
    edges.forEach(edge => {
      const color = palette.get(edge);
      const { from, to } = edge.move;
      let route = annotationRoute(from, to) ?? [from, to];
      if (route.length === 3 && current().state.board[route[1]]) {
        const alternate = annotationRoute(to, from).reverse();
        if (!current().state.board[alternate[1]]) route = alternate;
      }
      const points = route.map(point);
      const [tx, ty] = points.at(-1);
      const [lastX, lastY] = points.at(-2);
      const length = Math.hypot(tx - lastX, ty - lastY);
      const dx = (tx - lastX) / length, dy = (ty - lastY) / length;
      const endX = tx - dx * .26, endY = ty - dy * .26;
      const path = document.createElementNS(ns, "path");
      path.setAttribute("d", "M" + [...points.slice(0, -1), [endX, endY]].map(pair => pair.join(" ")).join(" L"));
      path.setAttribute("fill", "none");
      path.setAttribute("stroke-linejoin", "round");
      path.setAttribute("stroke", color);
      const head = document.createElementNS(ns, "polygon");
      head.setAttribute("points", `${tx},${ty} ${endX - dy * .18},${endY + dx * .18} ${endX + dy * .18},${endY - dx * .18}`);
      head.setAttribute("fill", color);
      svg.append(path, head);
      const tip = document.createElement("div");
      tip.className = "opening-teacher-tip";
      tip.style.setProperty("--cue", color);
      const label = document.createElement("strong");
      const next = tree.lines.get(branchChoice(edge).id);
      const move = edge.move.special?.startsWith("castle") ? `Castle to ${edge.move.to}` :
        `Move the ${edge.piece} to ${edge.move.to}`;
      label.textContent = edges.length > 1 ? `${move} · ${next.title}` : move;
      const reason = edge.reason.match(/^.*?(?:[.!?](?=\s|$)|$)/)?.[0] || edge.reason;
      tip.append(label, document.createTextNode(reason));
      tips.append(tip);
      placements.push({ tip, points, tx, ty });
    });
    svg.setAttribute("aria-hidden", "true");
    teacher.append(svg, tips);
    const { width, height } = teacher.getBoundingClientRect();
    const placed = [];
    const segments = placements.flatMap(({ points }) => points.slice(1).map((point, i) =>
      [points[i], point].map(([x, y]) => [x * width / 8, y * height / 8])));

    function crossesArrow(rect) {
      // Reserve room for the stroke, arrowhead and bubble shadow.
      const padding = Math.max(width, height) * .19 / 8 + 5;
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
      const x = tx * width / 8, y = ty * height / 8;
      const candidates = [];
      for (const offset of [0, .5, 1, 1.5, 2, 3, 4]) {
        const shift = offset * width / 8;
        const gap = Math.max(width, height) * .19 / 8 + 8;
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

  function viewPly(target) {
    completion.hidden = true;
    viewedPly = target >= ply() ? undefined : Math.max(0, target);
    selected = undefined;
    render();
  }
  bindHistoryWheel(slot, direction => !busy && !promotion.open && (direction < 0
    ? (viewedPly ?? ply()) > 0 : viewedPly !== undefined),
    direction => {
      const current = viewedPly ?? ply();
      const next = current + direction;
      const index = Math.max(current, next);
      const move = trail[index - 1];
      if (move) playHistoryStepSound({ ...move, captured: frames[index - 1]?.state.board[move.to] });
      viewPly(next);
    });

  function render() {
    $("h1").textContent = tree ? selectedLine().title : lesson.title;
    for (const selector of ["[data-back]", "[data-replay]"]) $(selector).disabled = busy;
    if (!current()) return;
    const frame = viewedPly === undefined ? current() : frames[viewedPly];
    const edge = lineEdge();
    const options = familyEdges();
    const teaching = viewedPly === undefined && !pending && exploring === null;
    const cues = teaching ? options : [];
    const interactive = viewedPly === undefined && !busy && !pending && !promotion.open &&
      (exploring !== null || options.length > 0);
    const targets = interactive && selected ? Object.values(frame.legal).filter(move => move.from === selected) : [];
    const orientation = boardSide(side);
    const frameNode = board(getTheme(), false, {
      frame: slot.firstElementChild, state: frame.state, side: orientation,
      selected, targets, select: interactive ? select : undefined,
      canDrag: interactive ? square => frame.state.board[square]?.[0] === frame.state.turn : undefined
    });
    if (slot.firstElementChild !== frameNode) slot.replaceChildren(frameNode);
    drawTeacher(cues, orientation);
    const players = $(".opening-players");
    if (players.lastElementChild.dataset.player !== orientation) players.append(players.firstElementChild);
    for (const player of panel.querySelectorAll("[data-player]")) {
      const you = player.dataset.player === side;
      const name = player.querySelector(".player-name");
      if (!name.childNodes.length) name.append(playerAvatar(you ? currentAvatar() : "guest"), you ? "You" : "Teacher");
      player.classList.toggle("turn", player.dataset.player === frame.state.turn);
    }
    for (const button of sidebar.querySelectorAll("[data-line]")) {
      if (button.dataset.line === active) button.setAttribute("aria-current", "step");
      else button.removeAttribute("aria-current");
    }
    $(".learn-turn").textContent = `${recognition()} · ${colors[frame.state.turn]} to move`;
    feedback.textContent = notice || (pending ? "That move is outside this line." :
      viewedPly !== undefined ? "Viewing move history." :
      exploring !== null ? "Explore any legal move." :
      !options.length ? "Line complete. Replay it or try another variation." : "");
    drawMoveList($(".opening-moves"), frames.slice(1).map((entry, index) => ({
      ...entry.move, san: entry.san, color: frames[index].state.turn, number: frames[index].state.fullmove
    })), viewedPly ?? ply(), viewPly);
    $("[data-back]").disabled = busy || (viewedPly !== undefined ? viewedPly === 0 : ply() === floor && !pending);
    $("[data-return]").hidden = !pending && exploring === null;
    $("[data-explore]").hidden = !pending;
    $("[data-decision]").hidden = busy || Boolean(edge) || !selectedLine().decision || exploring !== null;
  }

  function branchChoice(edge) {
    return edge.choices.find(choice => choice.id === active) ??
      edge.choices.find(choice => tree.lines.get(choice.id).family === selectedLine().family && !choice.id.endsWith("-main")) ??
      edge.choices.find(choice => tree.lines.get(choice.id).family === selectedLine().family);
  }

  function append(frame, move, edge, dragged) {
    viewedPly = undefined;
    const focus = document.activeElement;
    const choice = edge && exploring === null ? branchChoice(edge) : undefined;
    const cue = choice ? { color: cueColors(familyEdges()).get(edge), line: choice.id } : cueTrail.at(-1);
    if (choice) active = choice.id;
    playPositionMove(move, current().state, frame.state);
    trail = [...trail, move];
    cueTrail = [...cueTrail, cue ?? null];
    frames = [...frames, frame];
    selected = undefined;
    notice = "";
    remember();
    render();
    if (!dragged) glidePiece(slot, move);
    const line = selectedLine();
    const main = active.endsWith("-main");
    if (choice && choice.index === line.edges.length - 1 && (!main || !familyEdges().length)) {
      const family = openingFamilies.find(item => item.id === line.family);
      $("#opening-completion-line").textContent = main
        ? `You completed the ${family.title} lesson.`
        : `You completed ${family.title} — ${line.title}.`;
      completion.hidden = false;
      dismissCompletion.focus({ preventScroll: true });
      return;
    }
    if (slot.contains(focus)) {
      const next = lineEdge();
      const destination = next && slot.querySelector(`[data-square="${next.move.from}"]`);
      destination?.focus({ preventScroll: true });
    }
  }

  async function chooseMove(move, dragged = false) {
    const edge = familyEdges().find(option => moveKey(option.move) === moveKey(move));
    if (edge) {
      const choice = branchChoice(edge);
      const line = tree.lines.get(choice.id);
      if (choice.index === trail.length && trail.every((played, index) => moveKey(played) === moveKey(line.edges[index].move))) {
        append(line.frames[choice.index + 1], move, edge, dragged);
        return;
      }
    }
    busy = true;
    render();
    try {
      const model = await tools.run("courseLesson", { opening: true, line: [...trail, move] });
      if (disposed) return;
      const frame = Object.values(model.frames).at(-1);
      if (edge || exploring !== null) append(frame, move, edge, dragged);
      else pending = { frame, move, san: frame.san };
    } catch {
      if (!disposed) notice = "That move couldn’t be loaded. Try again.";
    } finally {
      if (!disposed) { busy = false; render(); }
    }
  }

  let promotionDragged = false;
  function drop(from, to, dragged = false) {
    if (viewedPly !== undefined || busy || pending || from === to) return false;
    const moves = Object.values(current()?.legal ?? {}).filter(move => move.from === from && move.to === to);
    if (!moves.length) {
      notice = "That piece can’t move there. Try the move shown above.";
      playSound("illegal");
      render();
      return false;
    }
    if (moves[0].promotion) {
      promotionMoves = moves;
      promotionDragged = dragged;
      showPromotionChoices(promotion, current().state.turn);
    } else void chooseMove(moves[0], dragged);
    return true;
  }

  function select(square) {
    if (selected && selected !== square && current().state.board[square]?.[0] !== current().state.turn) {
      if (drop(selected, square)) return;
    }
    selected = current().state.board[square]?.[0] === current().state.turn && selected !== square ? square : undefined;
    render();
  }

  function reset(index) {
    completion.hidden = true;
    const line = selectedLine();
    viewedPly = undefined;
    floor = index;
    trail = line.edges.slice(0, index).map(edge => edge.move);
    cueTrail = trail.map(() => null);
    frames = line.frames.slice(0, index + 1);
    pending = undefined;
    exploring = null;
    selected = undefined;
    notice = "";
    remember();
    render();
  }

  const drag = bindBoardDrag(slot, { begin: () => !busy && !pending, end() {}, drop: (from, to) => drop(from, to, true) });
  promotion.onclose = () => {
    const choice = promotionMoves?.find(move => move.promotion === promotion.returnValue);
    promotionMoves = undefined;
    if (choice && !disposed) void chooseMove(choice, promotionDragged);
    else if (!disposed) render();
  };
  $("[data-course]").onclick = home;
  $("[data-back]").onclick = () => {
    completion.hidden = true;
    if (viewedPly !== undefined) return viewPly(viewedPly - 1);
    if (pending) pending = undefined;
    else if (ply() > floor) {
      trail = trail.slice(0, -1);
      cueTrail = cueTrail.slice(0, -1);
      frames = frames.slice(0, -1);
      if (exploring !== null && ply() <= exploring) exploring = null;
    }
    selected = undefined;
    notice = "";
    remember();
    render();
  };
  $("[data-replay]").onclick = () => reset(0);
  $("[data-decision]").onclick = () => reset(selectedLine().decision);
  $("[data-return]").onclick = () => {
    pending = undefined;
    if (exploring !== null) {
      trail = trail.slice(0, exploring);
      cueTrail = cueTrail.slice(0, exploring);
      frames = frames.slice(0, exploring + 1);
      exploring = null;
    }
    notice = "";
    selected = undefined;
    remember();
    render();
  };
  $("[data-explore]").onclick = () => {
    if (!pending) return;
    const { frame, move } = pending;
    pending = undefined;
    exploring = ply();
    append(frame, move);
  };

  let width;
  const resize = new ResizeObserver(([entry]) => {
    if (width === entry.contentRect.width) return;
    width = entry.contentRect.width;
    render();
  });
  resize.observe(slot);
  render();
  (async () => {
    tree = cachedTree ??= await buildOpeningTree(tools);
    if (disposed) return;
    slot.setAttribute("aria-busy", "false");
    if (stored?.trail?.length && tree.lines.has(stored.active)) {
      try {
        active = stored.active;
        trail = stored.trail;
        cueTrail = trail.map((_, index) => cuePalette.includes(stored.cueTrail?.[index]?.color) ? stored.cueTrail[index] : null);
        floor = Math.min(trail.length, stored.floor ?? 0);
        exploring = stored.exploring ?? null;
        const model = await tools.run("courseLesson", { opening: true, line: trail });
        if (disposed) return;
        frames = Object.values(model.frames);
        busy = false;
        render();
        return;
      } catch {
        if (disposed) return;
        active = lesson.id;
      }
    }
    busy = false;
    reset(start === "decision" ? lesson.jump : 0);
  })().catch(() => {
    if (disposed) return;
    slot.setAttribute("aria-busy", "false");
    feedback.textContent = "Opening unavailable. Return to the course and try again.";
  });
  $("h1").focus();
  return () => { disposed = true; resize.disconnect(); annotations.destroy(); drag.destroy(); promotion.close(); tools.close(); };
}
