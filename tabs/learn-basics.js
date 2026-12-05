import { bindBoardDrag } from "../game/board-drag.js";
import { movementTargets } from "../game/piece-movement.js";
import { createPositionTools } from "../game/position-tools.js";
import { playPositionMove, playSound } from "../game/session.js";
import { addBoardFlip } from "../ui/board-controls.js";
import { getTheme } from "../ui/board-themes.js";
import { board } from "../ui/chessboard.js";
import { showPromotionChoices } from "../ui/chess-pieces.js";
import { lessonResult, moveOptions } from "./basic-lessons.js";

export function openBasics(panel, level, chosen, progress, save, home) {
  panel.classList.add("learn-in-lesson");
  panel.innerHTML = `
    <div class="learn-workspace board-layout movement-workspace">
      <header class="learn-context panel">
        <button type="button" data-course>← Course</button>
        <h1 tabindex="-1"></h1><p data-description></p>
      </header>
      <section class="learn-position board-stage" aria-label="Lesson board">
        <p class="learn-turn" data-turn></p><div class="board-slot" aria-busy="true"></div>
      </section>
      <section class="learn-practice panel" aria-label="Lesson exercises">
        <div class="movement-exercise">
          <h2 data-number></h2><p data-instruction></p>
          <div class="action-row learn-answers" role="group" aria-label="Answers"></div>
          <p class="learn-feedback" role="status"></p>
          <div class="action-row">
            <button type="button" data-retry hidden>Try again</button>
            <button type="button" class="primary" data-next hidden>Continue</button>
          </div>
        </div>
        <div class="movement-list" aria-label="${level.title} lessons"></div>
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
  const dialog = $("dialog");
  const status = $(".learn-feedback");
  const retry = $("[data-retry]");
  const next = $("[data-next]");
  const answers = $(".learn-answers");
  const tools = createPositionTools();
  const boardSide = addBoardFlip(slot, draw);
  let lesson, index, exercise, frame, selected, placement, remaining, mate, promotion;
  let generation = 0, timer, busy = false, finished = false;
  const rows = new Map();
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");

  for (const entry of level.lessons) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "basics-lesson-row";
    const label = document.createElement("span");
    label.textContent = entry.title;
    const count = document.createElement("span");
    count.className = "movement-count";
    button.append(label, count);
    button.onclick = () => start(entry);
    $(".movement-list").append(button);
    rows.set(entry.id, button);
  }
  function updateRows() {
    for (const entry of level.lessons) {
      const row = rows.get(entry.id);
      const complete = progress[entry.id]?.length ?? 0;
      row.querySelector(".movement-count").textContent = `${complete}/${entry.exercises.length}`;
      row.classList.toggle("movement-complete", complete === entry.exercises.length);
      if (entry === lesson) row.setAttribute("aria-current", "step");
      else row.removeAttribute("aria-current");
    }
  }

  function report(text, outcome = "") {
    status.textContent = text;
    status.dataset.outcome = outcome;
  }

  const playable = () => Boolean(frame && !busy && !finished && !promotion && !exercise.question);
  const moves = () => Object.values(frame?.legal ?? {});
  function targets(from) {
    if (placement) {
      return movementTargets(from, frame.state.board[from][1], "w", Object.keys(frame.state.board))
        .filter(move => placement.targets[move.to] === frame.state.board[from]);
    }
    return moves().filter(move => move.from === from);
  }
  const canMove = square => placement ? placement.from.has(square) : frame.state.board[square]?.[0] === frame.state.turn;

  function draw() {
    if (!frame) return;
    const interactive = playable();
    const orientation = exercise.black ? "b" : "w";
    const view = board(getTheme(), false, {
      frame: slot.firstElementChild, state: frame.state, side: boardSide(orientation),
      selected, apples: placement ? new Set(Object.keys(placement.targets)) : undefined,
      marks: remaining, targets: interactive && selected ? targets(selected) : [],
      select: interactive ? select : undefined, canDrag: interactive ? canMove : undefined
    });
    if (view !== slot.firstElementChild) slot.replaceChildren(view);
    slot.setAttribute("aria-busy", String(busy));
    $("[data-turn]").textContent = placement ? "Place the white pieces" :
      frame.state.status === "checkmate" ? "Checkmate" : frame.state.status === "stalemate" ? "Stalemate" :
      (frame.state.turn === "b" ? "Black" : "White") + " to move";
  }

  function start(entry, step) {
    const current = ++generation;
    clearTimeout(timer);
    timer = undefined;
    drag.cancel();
    promotion = undefined;
    if (dialog.open) dialog.close();
    lesson = entry;
    const first = entry.exercises.findIndex((_, i) => !progress[entry.id]?.includes(i));
    index = step ?? Math.max(0, first);
    exercise = entry.exercises[index];
    remaining = exercise.captures && new Set(exercise.captures);
    mate = exercise.mate;
    busy = true;
    finished = false;
    frame = selected = placement = null;
    retry.hidden = next.hidden = true;
    slot.replaceChildren();
    slot.setAttribute("aria-busy", "true");
    $("h1").textContent = entry.title;
    $("[data-description]").textContent = entry.description;
    $("[data-number]").textContent = `Exercise ${index + 1} of ${entry.exercises.length}`;
    $("[data-instruction]").textContent = exercise.instruction;
    answers.replaceChildren();
    report("");
    updateRows();

    if (exercise.placement) {
      placement = { from: new Set(exercise.placement.from), targets: { ...exercise.placement.targets } };
      frame = { state: { board: { ...exercise.placement.board }, turn: "w" } };
      busy = false;
      draw();
      return;
    }

    tools.run("courseLesson", { ...exercise.setup, workbench: true }).then(result => {
      if (generation !== current) return;
      frame = Object.values(result.frames).at(-1);
      if (exercise.question) {
        for (const option of exercise.question.choices) {
          const button = document.createElement("button");
          button.type = "button";
          button.textContent = option;
          button.onclick = () => {
            if (finished) return;
            if (option === exercise.question.answer) complete(exercise.feedback);
            else { report("Look again at what the king can do.", "wrong"); playSound("wrong"); }
          };
          answers.append(button);
        }
      }
      if (exercise.spawn && !reduced.matches) {
        draw();
        for (const [file, name] of [..."abcdefgh"].entries()) {
          for (const rank of [2, 7]) {
            const pawn = slot.querySelector(`[data-square="${name}${rank}"] .chess-piece`);
            pawn?.animate([
              { transform: "scale(.3)", opacity: 0, offset: 0 },
              { transform: "scale(1.19)", opacity: 1, offset: .46 },
              { transform: "scale(.91)", opacity: 1, offset: .69 },
              { transform: "scale(1.04)", opacity: 1, offset: .86 },
              { transform: "scale(1)", opacity: 1, offset: 1 }
            ], { duration: 440, delay: file * 65, fill: "backwards", easing: "ease-out" });
          }
        }
        timer = setTimeout(() => { timer = undefined; busy = false; draw(); }, 895);
      } else { busy = false; draw(); }
    }).catch(() => {
      if (generation !== current) return;
      report("This exercise couldn’t load. Try again.", "wrong");
      retry.hidden = false;
    });
  }

  function complete(text = "Exercise complete!") {
    finished = true;
    busy = false;
    selected = null;
    progress[lesson.id] = [...new Set([...(progress[lesson.id] ?? []), index])];
    save();
    updateRows();
    report(text, "correct");
    playSound("solved");
    for (const button of answers.children) button.disabled = true;
    next.hidden = index + 1 >= lesson.exercises.length;
    draw();
    if (!next.hidden) next.focus({ preventScroll: true });
  }

  function fail(text) {
    finished = true;
    busy = false;
    selected = null;
    report(text, "wrong");
    playSound("wrong");
    retry.hidden = false;
    draw();
    retry.focus({ preventScroll: true });
  }

  async function play(intent) {
    const current = generation;
    const before = frame.state;
    busy = true;
    selected = null;
    draw();
    try {
      const result = await tools.run("basicLessonMove", { state: before, move: intent, ...moveOptions(exercise, mate) });
      if (generation !== current) return;
      if (!result) { report("That move isn’t available here.", "wrong"); return; }
      if (exercise.goal === "combat") {
        frame = result;
        remaining.delete(result.move.to);
        playPositionMove(result.move, before, result.state);
        if (result.reply) {
          draw();
          timer = setTimeout(() => {
            timer = undefined;
            playPositionMove(result.reply.move, result.state, result.reply.state);
            frame = result.reply;
            fail(`Black played ${result.reply.move.san} and won material. Try keeping your pieces protected.`);
          }, 420);
          return;
        }
        if (!remaining.size) { complete(); return; }
        if (!result.continue) { fail("Black is in check or the game is over. Try a route that keeps the exercise going."); return; }
        frame = result.continue;
        report(result.move.captured ? "Piece captured." : "");
        return;
      }
      const outcome = lessonResult(exercise, before, result);
      if (outcome === "retry") {
        report(exercise.mate ? "That move doesn’t force mate in the moves left. Try another move." : "That move is legal. Look for a move that meets the goal.", "wrong");
        playSound("wrong");
        return;
      }
      frame = result;
      playPositionMove(result.move, before, result.state);
      if (outcome === "complete" && exercise.goal !== "trade") { complete(); return; }
      if (result.reply) {
        draw();
        timer = setTimeout(() => {
            timer = undefined;
          playPositionMove(result.reply.move, result.state, result.reply.state);
          frame = result.reply;
          if (exercise.goal === "trade") {
            complete(`You gained ${result.gain} ${result.gain === 1 ? "point" : "points"} after the recapture.`);
          } else {
            mate--;
            busy = false;
            report(`Black played ${result.reply.move.san}. Find mate in ${mate}.`);
            draw();
          }
        }, 420);
      } else if (exercise.goal === "trade") {
        complete(`You gained ${result.gain} ${result.gain === 1 ? "point" : "points"}.`);
      } else {
        frame = result.continue;
        report("Black waits. Continue preparing to castle.");
      }
    } catch {
      if (generation === current) report("The move couldn’t be checked. Try it again.", "wrong");
    } finally {
      if (generation === current && !timer) {
        busy = false;
        draw();
      }
    }
  }

  function drop(from, to) {
    if (!playable() || from === to || !canMove(from)) return false;
    if (exercise.deny && frame.state.board[from] === "wK" && from === "e1" && to === exercise.deny &&
        !moves().some(move => move.from === from && move.to === to)) {
      complete(exercise.feedback);
      return true;
    }
    const choices = targets(from).filter(move => move.to === to);
    if (!choices.length) { report("That move isn’t available here.", "wrong"); return false; }
    if (placement) {
      const pieces = frame.state.board;
      pieces[to] = pieces[from];
      delete pieces[from];
      placement.from.delete(from);
      delete placement.targets[to];
      selected = null;
      if (!placement.from.size) complete();
      else { playSound("move"); draw(); }
    } else if (choices[0].promotion) {
      promotion = choices;
      showPromotionChoices(dialog, frame.state.turn);
    } else void play(choices[0]);
    return true;
  }

  function select(square) {
    if (selected && selected !== square && drop(selected, square)) return;
    selected = selected !== square && canMove(square) ? square : null;
    draw();
  }
  const drag = bindBoardDrag(slot, { begin: from => playable() && canMove(from), drop, end() {} });
  dialog.onclose = () => {
    const move = promotion?.find(option => option.promotion === dialog.returnValue);
    promotion = undefined;
    if (move) void play(move);
  };
  $("[data-course]").onclick = home;
  retry.onclick = () => start(lesson, index);
  next.onclick = () => start(lesson, index + 1);
  start(chosen);
  $("h1").focus();

  return () => {
    generation++;
    clearTimeout(timer);
    drag.destroy();
    if (dialog.open) dialog.close();
    tools.close();
  };
}
