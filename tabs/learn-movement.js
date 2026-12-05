import { bindBoardDrag } from "../game/board-drag.js";
import { movementLessons, movementTargets } from "../game/piece-movement.js";
import { playSound } from "../game/session.js";
import { addBoardFlip } from "../ui/board-controls.js";
import { getTheme } from "../ui/board-themes.js";
import { createChessPiece, showPromotionChoices } from "../ui/chess-pieces.js";
import { board } from "../ui/chessboard.js";

export function openMovement(panel, progress, save, home) {
  panel.classList.add("learn-in-lesson");
  panel.innerHTML = `
    <div class="learn-workspace board-layout movement-workspace">
      <header class="learn-context panel">
        <button type="button" data-course>← Course</button>
        <h1 tabindex="-1">Piece Movement</h1>
        <h2 data-piece-name></h2>
        <p data-description></p>
      </header>
      <section class="learn-position board-stage" aria-label="Movement exercise board">
        <p class="learn-turn" data-remaining></p>
        <div class="board-slot"></div>
      </section>
      <section class="learn-practice panel" aria-label="Piece exercises">
        <div class="movement-exercise">
          <h2 data-exercise></h2>
          <p data-instruction></p>
          <p class="learn-feedback" role="status"></p>
          <div class="action-row">
            <button type="button" data-reset>Try again</button>
            <button type="button" class="primary" data-next hidden>Next exercise</button>
          </div>
        </div>
        <div class="movement-list"></div>
      </section>
    </div>
    <dialog class="promotion-dialog" aria-label="Choose a promotion piece">
      <form method="dialog"><div class="action-row">
        <button value="Q">Queen</button><button value="R">Rook</button>
        <button value="B">Bishop</button><button value="N">Knight</button><button value="">Cancel</button>
      </div></form>
    </dialog>`;
  const $ = selector => panel.querySelector(selector);
  const slot = $(".board-slot");
  const status = $(".learn-feedback");
  const next = $("[data-next]");
  const dialog = $("dialog");
  const boardSide = addBoardFlip(slot, draw);
  const groups = [];
  const buttons = [];
  const completed = new Set(progress.completed ?? []);
  let piece = 0, index = 0, square, type, color, apples, used, selected, promotion;
  let exercise;
  let destroyed = false;

  for (const [pieceIndex, lesson] of movementLessons.entries()) {
    const group = document.createElement("details");
    group.className = "puzzle-menu";
    const summary = document.createElement("summary");
    summary.append(createChessPiece(lesson.type, "white"), document.createTextNode(lesson.name));
    const grid = document.createElement("div");
    grid.className = "puzzle-levels";
    buttons[pieceIndex] = lesson.exercises.map(({ title }, exerciseIndex) => {
      const button = document.createElement("button");
      button.type = "button";
      button.textContent = `${exerciseIndex + 1}. ${title}`;
      button.onclick = () => start(pieceIndex, exerciseIndex);
      grid.append(button);
      return button;
    });
    group.append(summary, grid);
    $(".movement-list").append(group);
    groups.push(group);
  }

  const id = (p, i) => movementLessons[p].type + "-" + (i + 1);
  const withinLimit = () => exercise.limit === undefined || used < exercise.limit;
  const playable = () => apples.length > 0 && withinLimit() && !promotion;
  const targets = () => movementTargets(square, type, color, apples, used === 0 ? exercise.passing : undefined);

  function draw() {
    const interactive = playable();
    const frame = board(getTheme(), false, {
      frame: slot.firstElementChild, state: { board: { [square]: color + type } },
      side: boardSide(color), apples: new Set(apples), selected,
      targets: interactive && selected ? targets() : [],
      select: interactive ? select : undefined,
      canDrag: interactive ? from => from === square : undefined
    });
    if (frame !== slot.firstElementChild) slot.replaceChildren(frame);
    const remaining = `${apples.length} ${apples.length === 1 ? "apple" : "apples"} to collect`;
    const turns = exercise.limit === undefined ? "" : ` · ${Math.max(0, exercise.limit - used)} moves left`;
    $("[data-remaining]").textContent = apples.length ? remaining + turns : "All apples collected";
    next.hidden = apples.length > 0 || (piece === movementLessons.length - 1 && index === movementLessons[piece].exercises.length - 1);
  }

  function start(p, i, restore = false) {
    drag.cancel();
    promotion = undefined;
    if (dialog.open) dialog.close();
    piece = p;
    index = i;
    const lesson = movementLessons[piece];
    exercise = lesson.exercises[index];
    color = exercise.color ?? "w";
    const saved = restore && progress.board;
    square = saved?.square ?? exercise.start;
    type = saved?.type ?? lesson.type;
    apples = saved?.apples ?? [...exercise.apples];
    used = saved?.used ?? 0;
    selected = false;
    $("[data-piece-name]").textContent = lesson.name;
    $("[data-description]").textContent = lesson.description;
    $("[data-exercise]").textContent = exercise.title;
    $("[data-instruction]").textContent = exercise.instruction;
    status.textContent = !apples.length ? "Exercise complete!" : withinLimit() ? "" : "Out of moves. Try the exercise again.";
    status.dataset.outcome = !apples.length ? "correct" : withinLimit() ? "" : "wrong";
    groups[piece].open = true;
    updateProgress();
    draw();
  }

  function updateProgress() {
    progress.piece = piece;
    progress.exercise = index;
    progress.completed = [...completed];
    progress.board = { square, type, apples, used };
    for (const [p, row] of buttons.entries()) for (const [i, button] of row.entries()) {
      const current = p === piece && i === index;
      if (current) button.setAttribute("aria-current", "step");
      else button.removeAttribute("aria-current");
      const done = completed.has(id(p, i));
      button.classList.toggle("movement-complete", done);
      button.setAttribute("aria-label", button.textContent + (done ? ", complete" : ""));
    }
    save();
  }

  function apply(move, promoted) {
    const before = slot.contains(document.activeElement);
    square = move.to;
    if (promoted) type = promoted;
    if (move.capture) apples = apples.filter(apple => apple !== move.capture);
    used++;
    selected = false;
    if (!apples.length) {
      completed.add(id(piece, index));
      status.textContent = "Exercise complete!";
      status.dataset.outcome = "correct";
      playSound("solved");
    } else if (!withinLimit()) {
      status.textContent = "Out of moves. Try the exercise again.";
      status.dataset.outcome = "wrong";
      playSound("wrong");
    } else {
      status.textContent = move.capture ? "Apple collected." : "";
      status.dataset.outcome = "";
      playSound(promoted ? "promote" : move.capture ? "capture" : "move");
    }
    updateProgress();
    draw();
    if (before) {
      ($(`button[data-square="${square}"]`) ?? (next.hidden ? $("[data-reset]") : next)).focus({ preventScroll: true });
    }
  }

  function attempt(from, to) {
    if (!playable() || from !== square || from === to) return false;
    const move = targets().find(option => option.to === to);
    if (!move) {
      status.textContent = "That piece can’t move there. Try a highlighted square.";
      status.dataset.outcome = "wrong";
      return false;
    }
    if (move.promotion) {
      promotion = move;
      showPromotionChoices(dialog, color);
    } else apply(move);
    return true;
  }

  function select(to) {
    if (to === square) {
      selected = !selected;
      draw();
    } else if (selected) attempt(square, to);
  }

  const drag = bindBoardDrag(slot, {
    begin: from => playable() && from === square,
    drop: attempt,
    end() {}
  });
  dialog.onclose = () => {
    if (destroyed) return;
    const move = promotion;
    promotion = undefined;
    if (move && ["Q", "R", "B", "N"].includes(dialog.returnValue)) apply(move, dialog.returnValue);
    else if (move) {
      selected = false;
      draw();
      $(`button[data-square="${square}"]`)?.focus({ preventScroll: true });
    }
  };
  $("[data-course]").onclick = home;
  $("[data-reset]").onclick = () => start(piece, index);
  next.onclick = () => {
    if (index + 1 < movementLessons[piece].exercises.length) start(piece, index + 1);
    else start(piece + 1, 0);
    buttons[piece][index].focus();
  };
  const restoredPiece = movementLessons[progress.piece] ? progress.piece : 0;
  const restoredExercise = movementLessons[restoredPiece].exercises[progress.exercise] ? progress.exercise : 0;
  start(restoredPiece, restoredExercise, restoredPiece === progress.piece && restoredExercise === progress.exercise);
  $("h1").focus();

  return () => {
    destroyed = true;
    drag.destroy();
    if (dialog.open) dialog.close();
  };
}
