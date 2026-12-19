import { lineIcon } from "../ui/icon-art.js";
import { glidePiece } from "../ui/piece-glide.js";
import { starDisplay, efficiencyStars } from "../ui/training-stars.js";
import { bindBoardAnnotations } from "../ui/board-annotations.js";
import { bindBoardDrag } from "../game/board-drag.js";
import { movementTargets } from "../game/piece-movement.js";
import { createPositionTools } from "../game/position-tools.js";
import { playPositionMove, playSound } from "../game/session.js";
import { addBoardFlip } from "../ui/board-controls.js";
import { getTheme } from "../ui/board-themes.js";
import { board } from "../ui/chessboard.js";
import { showPromotionChoices } from "../ui/chess-pieces.js";
import { lessonResult, moveOptions } from "./basic-lessons.js";

export function openBasics(panel, level, chosen, progress, save, home, firstStep, onStep, bank = {}) {
  panel.classList.add("learn-in-lesson");
  panel.innerHTML = `
    <div class="learn-workspace board-layout movement-workspace">
      <header class="learn-context panel">
        <button type="button" class="icon-label-button" data-course>${lineIcon("back")}<span>Back to exercises</span></button>
        <h1 tabindex="-1"></h1><p data-description></p>
      </header>
      <section class="learn-position board-stage" aria-label="Exercise board">
        <div class="puzzle-caption"><p class="learn-turn" data-turn></p><span class="puzzle-stars" data-stars role="img"></span></div><div class="board-slot" aria-busy="true"></div>
      </section>
      <section class="learn-practice panel" aria-label="Exercises">
        <div class="movement-exercise">
          <h2 data-number></h2><p data-instruction></p>
          <p class="learn-feedback" role="status"></p>
          <div class="action-row">
            <button type="button" data-retry hidden>Try again</button>
            <button type="button" data-replay-decision hidden>Replay last decision</button>
            <button type="button" class="primary" data-replay hidden>Replay exercise</button>
            ${bank.practice && bank.next ? '<button type="button" data-next-practice>Skip exercise</button>' : ""}
          </div>
        </div>
        ${bank.bank ? "" : `<details class="academy-exercise-browser"><summary>Browse exercises</summary><div class="movement-list" role="group" aria-label="${level.title} exercises"></div></details>`}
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
  const dialog = $("dialog");
  const status = $(".learn-feedback");
  const retry = $("[data-retry]");
  const replayDecision = $("[data-replay-decision]");
  const replay = $("[data-replay]");
  const nextPractice = $("[data-next-practice]");
  const tools = createPositionTools();
  const boardSide = addBoardFlip(slot, draw);
  let lesson, index, exercise, frame, selected, placement, remaining, mate, promotion, tacticalReply, lastDecision;
  let sequenceFrames, sequencePly;
  let generation = 0, timer, advanceTimer, busy = false, finished = false;
  let movesPlayed, decisionMoves, sequenceTarget;
  const values = { P: 100, N: 320, B: 330, R: 500, Q: 900, K: 0 };
  const material = (state, side) => Object.values(state.board).reduce((sum, piece) =>
    sum + values[piece[1]] * (piece[0] === side ? 1 : -1), 0);
  const scores = progress.scores ??= {};
  const rows = new Map();
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");

  for (const entry of bank.bank ? [] : level.lessons) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "basics-lesson-row";
    const label = document.createElement("span");
    label.textContent = "Resume";
    const count = document.createElement("span");
    count.className = "movement-count";
    button.append(label);
    button.onclick = () => start(entry);
    const group = document.createElement("details");
    group.className = "puzzle-menu learn-exercise-group";
    group.name = "lesson-drills";
    const heading = document.createElement("summary");
    const title = document.createElement("span");
    title.textContent = entry.title;
    heading.append(title, count);
    const steps = document.createElement("div");
    steps.className = "puzzle-number-grid";
    entry.exercises.forEach((_, step) => {
      const choice = document.createElement("button");
      choice.type = "button";
      choice.onclick = () => start(entry, step);
      steps.append(choice);
    });
    group.append(heading, button, steps);
    $(".movement-list").append(group);
    rows.set(entry.id, { button, group, steps });
  }
  const exerciseKey = (entry, step) => entry.exercises[step].id ?? step;

  const best = (entry, step) => scores[entry.id]?.[exerciseKey(entry, step)] ?? 0;
  function updateRows() {
    const stars = $("[data-stars]");
    stars.innerHTML = starDisplay(best(lesson, index));
    stars.setAttribute("aria-label", `Personal best: ${best(lesson, index)} of 3 stars`);
    for (const entry of bank.bank ? [] : level.lessons) {
      const { button: row, group, steps } = rows.get(entry.id);
      if (entry === lesson && !group.parentElement.querySelector("details[open]")) group.open = true;
      [...steps.children].forEach((button, step) => {
        const stars = best(entry, step);
        button.innerHTML = `${step + 1} <span class="puzzle-stars">${starDisplay(stars)}</span>`;
        button.setAttribute("aria-label", `Exercise ${step + 1}, ${stars} of 3 stars`);
        if (entry === lesson && step === index) button.setAttribute("aria-current", "step");
        else button.removeAttribute("aria-current");
      });
      const complete = entry.exercises.filter((_, i) => progress[entry.id]?.includes(exerciseKey(entry, i))).length;
      group.querySelector(".movement-count").textContent = `${complete}/${entry.exercises.length}`;
      group.classList.toggle("movement-complete", complete === entry.exercises.length);
      if (entry === lesson) row.setAttribute("aria-current", "step");
      else row.removeAttribute("aria-current");
    }
  }

  function report(text, outcome = "") {
    status.textContent = text;
    status.dataset.outcome = outcome;
  }

  const playable = () => Boolean(frame && !busy && !finished && !promotion);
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
    clearTimeout(advanceTimer);
    timer = undefined;
    drag.cancel();
    promotion = undefined;
    if (dialog.open) dialog.close();
    lesson = entry;
    const first = entry.exercises.findIndex((_, i) => !progress[entry.id]?.includes(exerciseKey(entry, i)));
    index = step ?? Math.max(0, first);
    onStep?.(entry.id, index);
    exercise = entry.exercises[index];
    movesPlayed = 0;
    remaining = exercise.captures && new Set(exercise.captures);
    mate = exercise.mate;
    tacticalReply = false;
    sequenceFrames = undefined;
    sequencePly = 0;
    sequenceTarget = exercise.sequence && Math.ceil(exercise.sequence.length / 2);
    busy = true;
    finished = false;
    frame = selected = placement = null;
    retry.hidden = replay.hidden = replayDecision.hidden = true;
    if (nextPractice) {
      nextPractice.textContent = "Skip exercise";
      nextPractice.classList.remove("primary");
    }
    lastDecision = undefined;
    slot.replaceChildren();
    slot.setAttribute("aria-busy", "true");
    $("h1").textContent = entry.title;
    $("[data-description]").textContent = entry.description;
    $("[data-number]").textContent = `Exercise ${index + 1} of ${entry.exercises.length}`;
    $("[data-instruction]").textContent = exercise.instruction;
    report("");
    updateRows();

    if (exercise.placement) {
      placement = { from: new Set(exercise.placement.from), targets: { ...exercise.placement.targets } };
      frame = { state: { board: { ...exercise.placement.board }, turn: "w" } };
      busy = false;
      draw();
      return;
    }

    tools.run("courseLesson", { ...exercise.setup, workbench: true,
      line: exercise.sequence ?? exercise.setup.line }).then(result => {
      if (generation !== current) return;
      const frames = Object.values(result.frames);
      if (exercise.sequence && frames.length !== exercise.sequence.length + 1) throw new Error("Invalid course line");
      sequenceFrames = exercise.sequence ? frames : undefined;
      frame = sequenceFrames ? frames[0] : frames.at(-1);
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
    const target = sequenceTarget ?? exercise.mate ?? exercise.targetMoves ?? (
      exercise.placement?.from.length ?? exercise.solution?.length ?? 1);
    const stars = exercise.playout && !exercise.targetMoves ? 3 : efficiencyStars(movesPlayed, target);
    if (!stars) { fail("0 stars. Try a shorter solution."); return; }
    const saved = scores[lesson.id] ??= {};
    const key = exerciseKey(lesson, index);
    saved[key] = Math.max(saved[key] ?? 0, stars);
    progress[lesson.id] = [...new Set([...(progress[lesson.id] ?? []), exerciseKey(lesson, index)])];
    save();
    updateRows();
    report(text, "correct");
    draw();
    if (bank.practice) {
      replay.hidden = false;
      replay.classList.toggle("primary", !nextPractice);
      if (nextPractice) {
        nextPractice.textContent = "Next exercise";
        nextPractice.classList.add("primary");
        nextPractice.focus({ preventScroll: true });
      } else replay.focus({ preventScroll: true });
    } else if (index + 1 < lesson.exercises.length) {
      advanceTimer = setTimeout(() => start(lesson, index + 1), 1600);
    } else {
      replay.hidden = false;
      replay.focus({ preventScroll: true });
    }
  }

  function fail(text) {
    finished = true;
    busy = false;
    selected = null;
    report(text, "wrong");
    retry.hidden = false;
    replayDecision.hidden = !exercise.playout || !lastDecision;
    draw();
    retry.focus({ preventScroll: true });
  }

  function finishPlayout(player) {
    const state = frame.state;
    if (state.status === "checkmate") {
      if (state.turn !== player) complete("Checkmate. You won the ending!");
      else fail("You were checkmated. Try the position again.");
      return true;
    }
    if (["stalemate", "draw"].includes(state.status)) {
      if (exercise.playout === "draw") complete("Draw held.");
      else fail(state.status === "stalemate" ? "Stalemate. The king had no legal move and wasn’t in check." :
        `Draw. ${state.drawReason ?? "Try a different plan to keep a win possible."}`);
      return true;
    }
    if (exercise.verifiedFinish && exercise.playout === "win") {
      const material = Object.entries(state.board).filter(([, piece]) => piece[1] !== "K");
      if (material.length === 1) {
        const [[square, piece]] = material;
        if (piece[0] === player && ["Q", "R"].includes(piece[1]) &&
            (state.turn === player || !Object.values(frame.legal).some(move => move.to === square))) {
          complete("You reached a winning ending. Your heavy piece is safe and the defender has only a king.");
          return true;
        }
      }
    }
    return false;
  }

  function playSequence(intent, dragged) {
    const expected = exercise.sequence[sequencePly];
    selected = null;
    if (expected.from !== intent.from || expected.to !== intent.to ||
        (expected.promotion ?? null) !== (intent.promotion ?? null)) {
      report("That move is legal. Try the continuation that fits this exercise.", "wrong");
      draw();
      return;
    }
    movesPlayed++;
    const before = frame.state;
    frame = sequenceFrames[++sequencePly];
    playPositionMove(frame.move ?? intent, before, frame.state);
    if (sequencePly === exercise.sequence.length) {
      draw();
      if (!dragged) glidePiece(slot, intent);
      complete(exercise.feedback ?? "You found the full continuation.");
      return;
    }
    busy = true;
    draw();
    if (!dragged) glidePiece(slot, intent);
    timer = setTimeout(() => {
      timer = undefined;
      const beforeReply = frame.state;
      const reply = exercise.sequence[sequencePly];
      frame = sequenceFrames[++sequencePly];
      playPositionMove(frame.move ?? reply, beforeReply, frame.state);
      busy = false;
      if (sequencePly === exercise.sequence.length) complete(exercise.feedback ?? "You won material.");
      else { report("Find the follow-up."); draw(); }
      glidePiece(slot, reply);
    }, 150);
  }

  async function play(intent, dragged = false) {
    let verified;
    if (sequenceFrames) {
      const planned = exercise.sequence[sequencePly];
      const same = planned.from === intent.from && planned.to === intent.to &&
        (planned.promotion ?? null) === (intent.promotion ?? null);
      if (same) return playSequence(intent, dragged);
      const current = generation;
      const final = sequenceFrames.at(-1).state;
      const side = frame.state.turn;
      const remaining = Math.max(0, sequenceTarget - movesPlayed);
      const extra = remaining + 2;
      const specialMate = ["practice-castling-mate", "practice-en-passant-mate", "practice-pattern-promotion"].includes(lesson.id);
      busy = true;
      try {
        if (final.status === "checkmate" && !specialMate && remaining > 0) {
          const limit = remaining;
          const result = await tools.run("basicLessonMove", { state: frame.state, move: intent, mate: limit, bounded: true });
          if (generation !== current) return;
          if (result?.mateVerdict === "unavailable") {
            report("This line is unverified. Try another move.");
            return;
          }
          if (result?.forcesMate) {
            exercise = { ...exercise, mate: sequenceTarget };
            mate = limit;
            sequenceFrames = undefined;
            verified = result;
          }
        } else if (final.status !== "checkmate" && extra > 0) {
          const gain = material(final, side) - material(frame.state, side);
          if (gain >= 100) {
            const result = await tools.run("basicLessonMove", { state: frame.state, move: intent, materialGain: gain, moveLimit: extra });
            if (generation !== current) return;
            if (result?.materialVerdict === "unavailable") {
              report("This line is unverified. Try another move.");
              return;
            }
            const line = Object.values(result?.materialLine ?? {});
            if (line.length) {
              const prefix = exercise.sequence.slice(0, sequencePly);
              const sequence = [...prefix, ...line];
              const replay = await tools.run("courseLesson", { ...exercise.setup, workbench: true, line: sequence });
              if (generation !== current) return;
              const frames = Object.values(replay.frames);
              if (frames.length === sequence.length + 1) {
                exercise = { ...exercise, sequence };
                sequenceFrames = frames;
              }
            }
          }
        }
      } catch {
        if (generation !== current) return;
      } finally {
        if (generation === current) busy = false;
      }
      if (sequenceFrames) return playSequence(intent, dragged);
    }
    const current = generation;
    const before = frame.state;
    if (exercise.playout) { lastDecision = frame; decisionMoves = movesPlayed; }
    busy = true;
    selected = null;
    draw();
    try {
      const payload = { state: before, move: intent, ...moveOptions(exercise, mate),
        follow: tacticalReply ? undefined : exercise.follow };
      const result = verified ?? await tools.run("basicLessonMove", { ...payload, bounded: Boolean(exercise.mate) });
      if (generation !== current) return;
      if (result?.mateVerdict === "unavailable") {
        report("This line is unverified. Try another move.");
        return;
      }
      if (!result) { report("That move isn’t available here.", "wrong"); return; }

      movesPlayed++;
      if (exercise.follow) {
        if (tacticalReply) {
          if (result.move.to === exercise.follow.to && result.move.captured) {
            frame = result;
            complete(exercise.feedback);
          } else report("The target is still there. Take it before it escapes.", "wrong");
          return;
        }
        if (!result.verifiedFollow || !result.reply) {
          report("Black has a defense against that move. Look for a forcing move.", "wrong");
          return;
        }
        frame = result;
        playPositionMove(result.move, before, result.state);
        draw();
        timer = setTimeout(() => {
          timer = undefined;
          playPositionMove(result.reply.move, result.state, result.reply.state);
          frame = result.reply;
          tacticalReply = true;
          busy = false;
          report(`The defender played ${result.reply.move.san}. Take the exposed piece.`);
          draw();
        }, 150);
        return;
      }
      if (exercise.playout) {
        frame = result;
        playPositionMove(result.move, before, result.state);
        if (finishPlayout(before.turn)) return;
        if (exercise.conversion && ["Q", "R"].includes(result.move.promotion) &&
            Object.keys(result.state.board).length === 3 &&
            !Object.values(result.legal).some(move => move.to === result.move.to)) {
          complete("Safe promotion. King and queen or king and rook can force mate against the bare king.");
          return;
        }
        if (!result.reply) { report("The engine couldn’t play a reply. Try again.", "wrong"); return; }
        draw();
        timer = setTimeout(() => {
          timer = undefined;
          playPositionMove(result.reply.move, result.state, result.reply.state);
          frame = result.reply;
          busy = false;
          if (!finishPlayout(before.turn)) {
            report(`The defender played ${result.reply.move.san}.`);
            draw();
          }
        }, 150);
        return;
      }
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
          }, 150);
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
        return;
      }
      frame = result;
      playPositionMove(result.move, before, result.state);
      if (outcome === "complete" && exercise.goal !== "trade") {
        complete(exercise.feedback);
        if (!dragged) glidePiece(slot, result.move);
        return;
      }
      if (result.reply) {
        draw();
        if (!dragged) glidePiece(slot, result.move);
        timer = setTimeout(() => {
            timer = undefined;
          playPositionMove(result.reply.move, result.state, result.reply.state);
          frame = result.reply;
          if (exercise.goal === "trade") {
            complete(`You gained ${result.gain} ${result.gain === 1 ? "point" : "points"} after the recapture.`);
          } else {
            mate--;
            busy = false;
            report("Keep looking for mate.");
            draw();
            glidePiece(slot, result.reply.move);
          }
        }, 150);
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

  let promotionDragged = false;
  function drop(from, to, dragged = false) {
    if (!playable() || from === to || !canMove(from)) return false;
    const denied = exercise.deniedMove ?? (exercise.deny && { from: "e1", to: exercise.deny });
    if (denied && from === denied.from && to === denied.to &&
        !moves().some(move => move.from === from && move.to === to)) {
      complete(exercise.feedback);
      return true;
    }
    const choices = targets(from).filter(move => move.to === to);
    if (!choices.length) { playSound("illegal"); report("That move isn’t available here.", "wrong"); return false; }
    if (placement) {
      movesPlayed++;
      const pieces = frame.state.board;
      pieces[to] = pieces[from];
      delete pieces[from];
      placement.from.delete(from);
      delete placement.targets[to];
      selected = null;
      playSound("move");
      if (!placement.from.size) complete();
      else draw();
    } else if (choices[0].promotion) {
      promotion = choices;
      promotionDragged = dragged;
      showPromotionChoices(dialog, frame.state.turn);
    } else void play(choices[0], dragged);
    return true;
  }

  function select(square) {
    const friendly = frame.state.board[square]?.[0] === frame.state.turn;
    if (selected && !friendly && drop(selected, square)) return;
    selected = selected !== square && canMove(square) ? square : null;
    draw();
  }
  const drag = bindBoardDrag(slot, { begin: from => playable() && canMove(from), drop: (from, to) => drop(from, to, true), end() {} });
  dialog.onclose = () => {
    const move = promotion?.find(option => option.promotion === dialog.returnValue);
    promotion = undefined;
    if (move) void play(move, promotionDragged);
  };
  $("[data-course]").onclick = home;
  retry.onclick = () => start(lesson, index);
  replayDecision.onclick = () => {
    if (!lastDecision) return;
    frame = lastDecision;
    movesPlayed = decisionMoves;
    finished = busy = false;
    replayDecision.hidden = retry.hidden = true;
    report("");
    draw();
    slot.querySelector("button")?.focus({ preventScroll: true });
  };
  if (nextPractice) nextPractice.onclick = bank.next;
  replay.onclick = () => start(lesson, bank.bank ? index : 0);
  start(chosen, firstStep);
  $("h1").focus();

  return () => {
    generation++;
    clearTimeout(timer);
    clearTimeout(advanceTimer);
    annotations.destroy();
    drag.destroy();
    if (dialog.open) dialog.close();
    tools.close();
  };
}
