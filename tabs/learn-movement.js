import { lineIcon } from "../ui/icon-art.js";
import { starDisplay, efficiencyStars } from "../ui/training-stars.js";
import { bindBoardAnnotations } from "../ui/board-annotations.js";
import { bindBoardDrag } from "../game/board-drag.js";
import { movementLessons, movementTargets, shortestAppleRoute } from "../game/piece-movement.js";
import { playPositionMove, playSound } from "../game/session.js";
import { addBoardFlip } from "../ui/board-controls.js";
import { getTheme } from "../ui/board-themes.js";
import { createChessPiece, showPromotionChoices } from "../ui/chess-pieces.js";
import { board } from "../ui/chessboard.js";

export function movementExerciseId(piece, index) {
  return piece.type + "-" + (piece.type === "P" ? [1, 4, 6, 7][index] : index + 1);
}

export function openMovement(panel, progress, save, home, firstPiece, firstStep, onStep, options = {}) {
  panel.classList.add("learn-in-lesson");
  panel.innerHTML = `
    <div class="learn-workspace board-layout movement-workspace">
      <header class="learn-context panel">
        <button type="button" class="icon-label-button" data-course>${lineIcon("back")}<span>Back to exercises</span></button>
        <h1 tabindex="-1">Piece Movement</h1>
        <h2 data-piece-name></h2>
        <p data-description></p>
      </header>
      <section class="learn-position board-stage" aria-label="Movement exercise board">
        <div class="puzzle-caption"><p class="learn-turn" data-remaining></p><span class="puzzle-stars" data-stars role="img"></span></div>
        <div class="board-slot"></div>
      </section>
      <section class="learn-practice panel" aria-label="Piece exercises">
        <div class="movement-exercise">
          <h2 data-exercise></h2>
          <p data-instruction></p>
          <p class="learn-feedback" role="status"></p><button type="button" data-retry hidden>Try again</button>

        </div>
        <details class="academy-exercise-browser" ${options.bank ? "hidden" : ""}><summary>Browse piece exercises</summary><div class="movement-list" role="group" aria-label="Piece exercise list"></div></details>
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
  const annotations = bindBoardAnnotations(slot);
  const status = $(".learn-feedback");
  const dialog = $("dialog");
  const boardSide = addBoardFlip(slot, draw);
  const buttons = [];
  const completed = new Set(progress.completed ?? []);
  let piece = 0, index = 0, square, type, color, apples, selected, promotion;
  let exercise, movesPlayed, target;
  const scores = progress.scores ??= {};
  let destroyed = false;

  let advanceTimer;
  const id = (p, i) => movementExerciseId(movementLessons[p], i);
  const nextUnfinished = p => movementLessons[p].exercises.findIndex((_, i) => !completed.has(id(p, i)));

  for (const [p, lesson] of movementLessons.entries()) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "movement-piece";
    const label = document.createElement("span");
    label.textContent = lesson.name;
    const count = document.createElement("span");
    count.className = "movement-count";
    button.append(createChessPiece(lesson.type, "white"), label, count);
    button.onclick = () => start(p, Math.max(0, nextUnfinished(p)));
    $(".movement-list").append(button);
    buttons.push(button);
  }

  function following(p, i) {
    if (i + 1 < movementLessons[p].exercises.length) return [p, i + 1];
    if (p + 1 < movementLessons.length) return [p + 1, Math.max(0, nextUnfinished(p + 1))];
    return undefined;
  }

  const playable = () => apples.length > 0 && !promotion;
  const targets = () => movementTargets(square, type, color, apples);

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
    const best = scores[id(piece, index)] ?? 0;
    const stars = $("[data-stars]");
    stars.innerHTML = starDisplay(best);
    stars.setAttribute("aria-label", `Personal best: ${best} of 3 stars`);
    $("[data-remaining]").textContent = apples.length ? remaining : "All apples collected";
  }

  function start(p, i, restore = false) {
    onStep?.(p, i);
    clearTimeout(advanceTimer);
    drag.cancel();
    promotion = undefined;
    if (dialog.open) dialog.close();
    piece = p;
    index = i;
    const lesson = movementLessons[piece];
    exercise = lesson.exercises[index];
    color = exercise.color ?? "w";
    const saved = restore && progress.board;
    target = shortestAppleRoute(exercise.start, lesson.type, color, exercise.apples);
    movesPlayed = saved?.movesPlayed ?? 0;
    $("[data-retry]").hidden = true;
    square = saved?.square ?? exercise.start;
    type = saved?.type ?? lesson.type;
    apples = saved?.apples ?? [...exercise.apples];
    selected = false;
    $("[data-piece-name]").textContent = lesson.name;
    $("[data-description]").textContent = lesson.description;
    $("[data-exercise]").textContent = `Exercise ${index + 1} of ${lesson.exercises.length}`;
    $("[data-instruction]").textContent = exercise.instruction;
    status.textContent = !apples.length ? "Exercise complete!" : "";
    status.dataset.outcome = !apples.length ? "correct" : "";
    updateProgress();
    draw();
  }

  function updateProgress() {
    progress.piece = piece;
    progress.exercise = index;
    progress.completed = [...completed];
    progress.board = { square, type, apples, movesPlayed };
    for (const [p, button] of buttons.entries()) {
      const lesson = movementLessons[p];
      const total = lesson.exercises.length;
      const done = lesson.exercises.filter((_, i) => completed.has(id(p, i))).length;
      if (p === piece) button.setAttribute("aria-current", "step");
      else button.removeAttribute("aria-current");
      button.classList.toggle("movement-complete", done === total);
      button.querySelector(".movement-count").textContent = `${done}/${total}`;
      button.setAttribute("aria-label", `${lesson.name}, ${done} of ${total} complete`);
    }
    save();
  }

  function apply(move, promoted) {
    const before = slot.contains(document.activeElement);
    movesPlayed++;
    square = move.to;
    if (promoted) type = promoted;
    if (move.capture) apples = apples.filter(apple => apple !== move.capture);
    selected = false;
    playPositionMove({ captured: move.capture, promotion: promoted });
    if (!apples.length) {
      const stars = efficiencyStars(movesPlayed, target);
      if (!stars) {
        status.textContent = "0 stars. Try a shorter route.";
        status.dataset.outcome = "wrong";
        $("[data-retry]").hidden = false;
        delete progress.board;
        save();
        draw();
        return;
      }
      const key = id(piece, index);
      scores[key] = Math.max(scores[key] ?? 0, stars);
      completed.add(key);
      status.textContent = "Exercise complete!";
      status.dataset.outcome = "correct";
      const next = following(piece, index);
      if (next) advanceTimer = setTimeout(() => {
        const restoreFocus = document.activeElement === buttons[piece];
        start(...next);
        if (restoreFocus) buttons[piece].focus({ preventScroll: true });
      }, 600);
    } else {
      status.textContent = move.capture ? "Apple collected." : "";
      status.dataset.outcome = "";
    }
    updateProgress();
    draw();
    if (before) {
      ($(`button[data-square="${square}"]`) ?? buttons[piece]).focus({ preventScroll: true });
    }
  }

  function attempt(from, to) {
    if (!playable() || from !== square || from === to) return false;
    const move = targets().find(option => option.to === to);
    if (!move) {
      playSound("illegal");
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
  $("[data-retry]").onclick = () => start(piece, index);
  if (progress.version !== 2 && movementLessons[progress.piece]?.type === "P") {
    const translated = [0, 0, 0, 1, 1, 2, 3][progress.exercise] ?? 0;
    if (![0, 3, 5, 6].includes(progress.exercise)) delete progress.board;
    progress.exercise = translated;
  }
  progress.version = 2;
  const restoredPiece = movementLessons[progress.piece] ? progress.piece : 0;
  const restoredExercise = movementLessons[restoredPiece].exercises[progress.exercise] ? progress.exercise : 0;
  const resume = restoredPiece === progress.piece && restoredExercise === progress.exercise;
  const next = resume && progress.board?.apples?.length === 0 && following(restoredPiece, restoredExercise);
  if (movementLessons[firstPiece]?.exercises[firstStep]) start(firstPiece, firstStep);
  else if (movementLessons[firstPiece] && (firstPiece !== restoredPiece || !resume || !progress.board?.apples?.length)) start(firstPiece, Math.max(0, nextUnfinished(firstPiece)));
  else if (next) start(...next);
  else start(restoredPiece, restoredExercise, resume);
  $("h1").focus();

  return () => {
    destroyed = true;
    clearTimeout(advanceTimer);
    annotations.destroy();
    drag.destroy();
    if (dialog.open) dialog.close();
  };
}
