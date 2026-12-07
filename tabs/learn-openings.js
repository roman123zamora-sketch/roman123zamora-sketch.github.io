import { bindBoardAnnotations } from "../ui/board-annotations.js";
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

export function openOpening(panel, lesson, progress, save, home, start) {
  panel.classList.add("learn-in-lesson");
  panel.innerHTML = `
    <div class="learn-workspace board-layout opening-workspace">
      <header class="learn-context panel">
        <button type="button" data-course>← Course</button>
        <h1 tabindex="-1"></h1>
        <label>Play as <select data-side><option value="w">Play White</option>
          <option value="b">Play Black</option><option value="both">Play both sides</option></select></label>
        <p class="learn-task"></p>
      </header>
      <section class="learn-position board-stage" aria-label="Opening board">
        <p class="learn-turn"></p><div class="board-slot" aria-busy="true"></div>
        <details class="opening-notation" hidden><summary>Move notation</summary>
          <ol class="inset move-list opening-moves" aria-label="Opening move history"></ol>
        </details>
      </section>
      <section class="learn-practice panel" aria-label="Opening controls">
        <div class="opening-explanation"><h2>Why that move?</h2><p class="learn-feedback" role="status">Loading opening…</p></div>
        <div class="opening-choices" hidden><h2>Other moves here</h2><p class="help opening-comparison"></p></div>
        <p class="help opening-cue-note" hidden></p>
        <div class="action-row opening-continue">
          <button class="primary" type="button" data-reply hidden></button>
          <button type="button" data-return hidden>Return to lesson</button>
          <button type="button" data-explore hidden>Explore position</button>
        </div>
        <div class="action-row learn-next">
          <button type="button" data-back>Back</button>
          <button type="button" data-replay>Replay</button>
          <button type="button" data-hint>Show hint</button>
        </div>
        <label class="opening-branch" hidden>Try another move <select data-branch></select></label>
        <button type="button" data-decision hidden>Go back to the key move</button>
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
  const modeControl = $("[data-side]");
  const promotion = $("dialog");
  const tools = createPositionTools();
  let disposed = false;
  let tree, frames, selected, pending, promotionMoves, notice = "", hint = 0;
  let busy = true;
  let active = lesson.id;
  const stored = start === undefined ? progress[lesson.id] : null;
  let side = progress[lesson.id]?.side ?? "both";
  let trail = [];
  let floor = 0;
  let viewedPly;
  let exploring = null;
  const current = () => frames?.at(-1);
  const ply = () => trail.length;
  const selectedLine = () => tree.lines.get(active);

  function remember() {
    const record = { side, trail, floor, active, exploring };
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
  function lineEdge() {
    const node = root();
    for (const edge of node?.edges.values() ?? []) {
      if (edge.choices.some(choice => choice.id === active)) return edge;
    }
  }

  function viewPly(target) {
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
    modeControl.value = side;
    for (const selector of ["[data-back]", "[data-replay]", "[data-hint]"]) $(selector).disabled = busy;
    if (!current()) return;
    const frame = viewedPly === undefined ? current() : frames[viewedPly];
    const edge = lineEdge();
    const reply = !busy && !pending && exploring === null && edge && side !== "both" && side !== frame.state.turn;
    const humanTurn = side === "both" || side === frame.state.turn;
    const interactive = viewedPly === undefined && !busy && !pending && !promotion.open &&
      (exploring !== null || (humanTurn && root()?.edges.size));
    const legal = Object.values(frame.legal);
    const targets = interactive && selected ? legal.filter(move => move.from === selected) : [];
    const last = trail.at(-1);
    const previous = frames.at(-2);
    const past = last && tree.positions.get(previous?.key)?.edges.get(moveKey(last));
    const endpointPlan = !edge && selectedLine().plan;
    const showLastCue = hint && past;
    const fromTo = hint && edge ? [edge.move.from, edge.move.to] : [];
    const marks = new Set(fromTo);
    const frameNode = board(getTheme(), false, {
      frame: slot.firstElementChild, state: frame.state, side: boardSide(side === "b" ? "b" : "w"),
      selected, targets, marks, select: interactive ? select : undefined,
      canDrag: interactive ? square => frame.state.board[square]?.[0] === frame.state.turn : undefined
    });
    if (slot.firstElementChild !== frameNode) slot.replaceChildren(frameNode);
    const immediate = showLastCue ? past.immediate : [];
    const plans = hint ? endpointPlan || (showLastCue ? past.plan : []) : [];
    for (const cell of frameNode.querySelectorAll(".square")) {
      const square = cell.getAttribute("aria-label")?.split(",")[0];
      cell.classList.toggle("opening-immediate", immediate.includes(square));
      cell.classList.toggle("opening-plan", plans.includes(square));
    }

    const status = frame.state.status;
    $(".learn-turn").textContent = `${recognition()} · ${["checkmate", "stalemate", "draw"].includes(status)
      ? ({ checkmate: "Checkmate", stalemate: "Stalemate", draw: "Draw" })[status] : colors[frame.state.turn] + " to move"}`;
    $(".learn-task").textContent = viewedPly !== undefined ? "Viewing move history. Scroll forward to return to the lesson." : pending ? "You can play that move, but it is outside this lesson." :
      exploring !== null ? "Try any legal move from here." :
      edge ? reply ? `${colors[frame.state.turn]} will move the ${edge.piece} to ${edge.move.to}.` : edge.instruction :
      root()?.edges.size ? "Choose another move to keep going." : "You finished this line.";
    feedback.textContent = notice || (past ? past.reason : "Play the move to see why it helps.");
    $(".opening-explanation h2").hidden = Boolean(notice) || !past;
    $(".opening-notation").hidden = frames.length < 2;
    drawMoveList($(".opening-moves"), frames.slice(1).map((entry, index) => ({
      ...entry.move, san: entry.san, color: frames[index].state.turn, number: frames[index].state.fullmove
    })), viewedPly ?? ply(), viewPly);
    $(".opening-comparison").textContent = root()?.comparison ?? "";
    $(".opening-choices").hidden = !root()?.comparison;
    const cueNote = $(".opening-cue-note");
    cueNote.textContent = hint ? [
      fromTo.length ? `Start on ${fromTo[0]}. Move to ${fromTo[1]}.` : "",
      immediate.length ? `Squares this move affects: ${immediate.join(", ")}.` : "",
      plans.length ? `Squares to watch later: ${plans.join(", ")}.` : ""
    ].filter(Boolean).join(" ") : "";
    cueNote.hidden = !cueNote.textContent;
    $("[data-reply]").hidden = !reply || viewedPly !== undefined;
    $("[data-reply]").textContent = `Play ${colors[frame.state.turn]}’s reply`;
    $("[data-back]").disabled = busy || (viewedPly !== undefined ? viewedPly === 0 : ply() === floor && !pending);
    $("[data-hint]").disabled = busy || !(edge || past || endpointPlan);
    $("[data-hint]").setAttribute("aria-pressed", String(Boolean(hint)));
    $("[data-return]").hidden = !pending && exploring === null;
    $("[data-explore]").hidden = !pending;
    $("[data-decision]").hidden = busy || Boolean(edge) || !selectedLine().decision || exploring !== null;
    renderBranches(edge);
  }

  function renderBranches(preferred) {
    const select = $("[data-branch]");
    const branches = [...(root()?.edges.values() ?? [])].filter(edge => edge !== preferred);
    const key = branches.map(edge => moveKey(edge.move)).join("|") + active;
    select.parentElement.hidden = busy || pending || exploring !== null || branches.length === 0;
    if (select.dataset.key === key) return;
    select.dataset.key = key;
    select.replaceChildren(new Option("Choose a move", ""));
    for (const edge of branches) {
      const line = tree.lines.get(branchChoice(edge).id);
      select.add(new Option(`${edge.piece[0].toUpperCase() + edge.piece.slice(1)} from ${edge.move.from} to ${edge.move.to} · ${line.title}`, moveKey(edge.move)));
    }
  }

  function branchChoice(edge) {
    return edge.choices.find(choice => choice.id === active) ??
      edge.choices.find(choice => !choice.id.endsWith("-main")) ?? edge.choices[0];
  }

  function append(frame, move, edge) {
    viewedPly = undefined;
    const focus = document.activeElement;
    const replyButton = $("[data-reply]");
    if (edge && exploring === null) active = branchChoice(edge).id;
    playPositionMove(move, current().state, frame.state);
    trail = [...trail, move];
    frames = [...frames, frame];
    selected = undefined;
    notice = "";
    hint = 0;
    remember();
    render();
    if (slot.contains(focus) || focus === replyButton) {
      const next = lineEdge();
      const destination = next && slot.querySelector(`[data-square="${next.move.from}"]`);
      const control = !replyButton.hidden ? replyButton : destination;
      control?.focus({ preventScroll: true });
    }
  }

  async function chooseMove(move, automatic = false) {
    const edge = root()?.edges.get(moveKey(move));
    if (edge) {
      const choice = branchChoice(edge);
      const line = tree.lines.get(choice.id);
      if (choice.index === trail.length && trail.every((played, index) => moveKey(played) === moveKey(line.edges[index].move))) {
        append(line.frames[choice.index + 1], move, edge);
        return;
      }
    }
    if (automatic && !edge) return;
    busy = true;
    render();
    try {
      const model = await tools.run("courseLesson", { opening: true, line: [...trail, move] });
      if (disposed) return;
      const frame = Object.values(model.frames).at(-1);
      if (edge || exploring !== null) append(frame, move, edge);
      else pending = { frame, move, san: frame.san };
    } catch {
      if (!disposed) notice = "That move couldn’t be loaded. Try again.";
    } finally {
      if (!disposed) { busy = false; render(); }
    }
  }

  function drop(from, to) {
    if (viewedPly !== undefined || busy || pending || from === to) return false;
    const moves = Object.values(current()?.legal ?? {}).filter(move => move.from === from && move.to === to);
    if (!moves.length) {
      notice = "That piece can’t move there. Try the move shown above.";
      playSound("wrong");
      render();
      return false;
    }
    if (moves[0].promotion) {
      promotionMoves = moves;
      showPromotionChoices(promotion, current().state.turn);
    } else void chooseMove(moves[0]);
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
    const line = selectedLine();
    viewedPly = undefined;
    floor = index;
    trail = line.edges.slice(0, index).map(edge => edge.move);
    frames = line.frames.slice(0, index + 1);
    pending = undefined;
    exploring = null;
    selected = undefined;
    notice = "";
    hint = 0;
    remember();
    render();
  }

  const drag = bindBoardDrag(slot, { begin: () => !busy && !pending, end() {}, drop });
  promotion.onclose = () => {
    const choice = promotionMoves?.find(move => move.promotion === promotion.returnValue);
    promotionMoves = undefined;
    if (choice && !disposed) void chooseMove(choice);
    else if (!disposed) render();
  };
  $("[data-course]").onclick = home;
  modeControl.onchange = () => { side = modeControl.value; selected = undefined; if (tree && frames) remember(); render(); };
  $("[data-reply]").onclick = () => { const edge = lineEdge(); if (edge) void chooseMove(edge.move, true); };
  $("[data-branch]").onchange = event => {
    const edge = root()?.edges.get(event.target.value);
    if (!edge) return;
    active = branchChoice(edge).id;
    selected = undefined;
    hint = 0;
    remember();
    render();
  };
  $("[data-back]").onclick = () => {
    if (viewedPly !== undefined) return viewPly(viewedPly - 1);
    if (pending) pending = undefined;
    else if (ply() > floor) {
      trail = trail.slice(0, -1);
      frames = frames.slice(0, -1);
      if (exploring !== null && ply() <= exploring) exploring = null;
    }
    selected = undefined;
    notice = "";
    hint = 0;
    remember();
    render();
  };
  $("[data-replay]").onclick = () => reset(0);
  $("[data-decision]").onclick = () => reset(selectedLine().decision);
  $("[data-hint]").onclick = () => {
    hint = !hint;
    notice = "";
    render();
  };
  $("[data-return]").onclick = () => {
    pending = undefined;
    if (exploring !== null) {
      trail = trail.slice(0, exploring);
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

  render();
  (async () => {
    tree = cachedTree ??= await buildOpeningTree(tools);
    if (disposed) return;
    busy = false;
    slot.setAttribute("aria-busy", "false");
    if (stored?.trail?.length && tree.lines.has(stored.active)) {
      try {
        active = stored.active;
        trail = stored.trail;
        floor = Math.min(trail.length, stored.floor ?? 0);
        exploring = stored.exploring ?? null;
        const model = await tools.run("courseLesson", { opening: true, line: trail });
        if (disposed) return;
        frames = Object.values(model.frames);
        render();
        return;
      } catch {
        if (disposed) return;
        active = lesson.id;
      }
    }
    reset(start === "decision" ? lesson.jump : 0);
  })().catch(() => {
    if (disposed) return;
    slot.setAttribute("aria-busy", "false");
    feedback.textContent = "The opening couldn’t load. Return to the course and try again.";
  });
  $("h1").focus();
  return () => { disposed = true; annotations.destroy(); drag.destroy(); promotion.close(); tools.close(); };
}
