import { glidePiece } from "../ui/piece-glide.js";
import { starDisplay } from "../ui/training-stars.js";
import { addBoardFlip } from "../ui/board-controls.js";
import { createPositionTools } from "../game/position-tools.js";
import { readPublishedIndex } from "../game/puzzle-pool.js";
import { bindBoardAnnotations } from "../ui/board-annotations.js";
import { bestStars, challengeLevel, puzzleLevel, highestUnlocked, levelEntries, levelLabel, levelLock, levelProgress, levels, solvesToUnlock,
  libraryEntries, openLibraryPuzzle, practiceQueue, puzzleCategories, puzzleChoice, puzzleElo, isLegalPuzzleMove, puzzlesPerCategory, puzzleTechnique } from "../game/puzzle-library.js";
import { loadPractice, migrateLibraryProgress, preserveLadderUnlocks, resolvePuzzle, savePractice } from "../game/puzzle-progress.js";
import { playPositionMove, playSound, subscribe } from "../game/session.js";
import { bindBoardDrag } from "../game/board-drag.js";
import { getTheme } from "../ui/board-themes.js";
import { showPromotionChoices } from "../ui/chess-pieces.js";
import { board } from "../ui/chessboard.js";

const categories = { checkmate: "Checkmate", material: "Material" };
const colors = { w: "White", b: "Black" };


export default function puzzles(content, { embedded = false } = {}) {
  content.innerHTML = `
    <div class="match board-layout puzzle-library-layout${embedded ? " embedded-puzzles" : ""}">
      <section class="board-area board-stage puzzle-play" aria-label="Puzzle board">
        <div class="puzzle-caption"><p class="puzzle-turn board-turn-label" role="status" tabindex="-1"></p><span class="puzzle-best puzzle-stars" role="img" hidden></span></div>
        <p class="puzzle-objective" hidden></p>
        <div class="board-and-eval">
          <div class="board-slot puzzle-board-slot"></div>
          <span class="puzzle-heart-break" aria-hidden="true" hidden>💔</span>
        </div>
        <div class="puzzle-game-controls">
          <p class="puzzle-hearts"></p>
          <div class="action-row">
            <button type="button" data-hint>Hint</button>
            <button type="button" data-solution>See solution</button>
            <button type="button" data-skip>Skip</button>
          </div>
        </div>
        <p class="puzzle-message" role="status"></p>
        <div class="action-row puzzle-result-actions" hidden>
          <button type="button" data-practice>Keep Practicing</button>
          <button type="button" class="primary" data-next-level>Try Next Level</button>
        </div>
      </section>
      <aside class="panel puzzle-library-panel">
        <h1>Puzzles</h1>
        <p class="help puzzle-intro">Choose a puzzle type and difficulty tier.</p>
        <div class="puzzle-picker" aria-label="Puzzle types">
          ${puzzleCategories.map(category => `
            <details class="puzzle-menu" name="puzzle-types" data-category="${category}">
              <summary>${categories[category]}</summary>
              <div class="puzzle-levels"></div>
            </details>`).join("")}
          <button type="button" data-retry hidden>Retry loading levels</button>
          <p class="help picker-notice" role="status"></p>
        </div>
      </aside>
      <aside class="panel puzzle-progress-panel" aria-label="Puzzle progress">
        <h2>Puzzle progress</h2>
        <dl class="puzzle-stats">
          ${puzzleCategories.map(category => `<div>
            <dt>${categories[category]} Puzzle Elo</dt><dd data-rating="${category}"></dd>
          </div>`).join("")}
        </dl>
        <p class="help puzzle-difficulty"></p>
      </aside>
      <dialog class="promotion-dialog" aria-labelledby="puzzle-promotion-title">
        <form method="dialog"><h2 id="puzzle-promotion-title">Promote pawn</h2><div class="action-row">
          <button value="Q">Queen</button><button value="R">Rook</button>
          <button value="B">Bishop</button><button value="N">Knight</button>
          <button value="">Cancel</button>
        </div></form>
      </dialog>
    </div>`;

  const practice = loadPractice();
  const slot = content.querySelector(".puzzle-board-slot");
  const annotations = bindBoardAnnotations(slot);
  const boardSide = addBoardFlip(slot, render);
  const dialog = content.querySelector("dialog");
  const status = content.querySelector(".puzzle-message");
  const skip = content.querySelector("[data-skip]");
  const hint = content.querySelector("[data-hint]");
  const solution = content.querySelector("[data-solution]");
  const layout = content.querySelector(".puzzle-library-layout");
  const picker = content.querySelector(".puzzle-picker");
  const pickerNotice = picker.querySelector(".picker-notice");
  const retry = picker.querySelector("[data-retry]");
  const menus = Array.from(picker.querySelectorAll(".puzzle-menu"));
  const turn = content.querySelector(".puzzle-turn");
  const best = content.querySelector(".puzzle-best");
  const expanded = new Set();
  const lastCategory = practice.active?.puzzle.category ?? practice.lastCategory;
  if (lastCategory) {
    const current = menus.find(menu => menu.dataset.category === lastCategory);
    if (current) current.open = true;
  }
  let entries = [];
  let libraryFailed = false;
  const controller = new AbortController();
  const listeners = { signal: controller.signal };
  let selected;
  let promotion;
  let puzzleTools = createPositionTools({ puzzleOnly: true });
  let checkingMove = false;
  const verifiedAlternatives = new WeakMap();
  const hintDialogue = new WeakMap();
  let generation = 0;
  let disposed = false;
  let generating = false;

  let showSolution = false;
  let transition;
  let wrong;
  let wrongTimer;
  let animationPosition;
  let finished;
  let nextChoice;
  const resultActions = content.querySelector(".puzzle-result-actions");
  const nextButton = resultActions.querySelector("[data-next-level]");
  const practiceButton = resultActions.querySelector("[data-practice]");
  let advanceTimer;
  let heartTimer;
  const heartBreak = content.querySelector(".puzzle-heart-break");
  let checkingSavedPuzzle = Boolean(practice.active);
  const playable = () => practice.active;
  let message = "";
  let outcome;

  function currentPosition(active) {
    return active.step === 0 ? active.puzzle.origin : active.puzzle.steps[active.step - 1].position;
  }

  function legalFrom(from) {
    const active = playable();
    return Object.values(active?.puzzle.steps[active.step]?.legal ?? {})
      .filter(move => move.from === from);
  }

  function canMove() {
    return playable() && !checkingSavedPuzzle && !generating && !transition && !promotion && !checkingMove && !wrong;
  }

  function render() {
    const active = playable();
    const puzzle = active?.puzzle ?? finished?.puzzle;
    layout.dataset.idle = String(!puzzle);
    const hearts = active?.hearts ?? finished?.hearts ?? 0;
    const position = animationPosition ?? (active ? currentPosition(active) : finished?.position);
    const hintStep = !showSolution && active?.hint && active.puzzle.steps[active.step];
    const hintMove = hintStep?.move;
    if (hintStep && !hintDialogue.has(hintStep)) {
      hintDialogue.set(hintStep, null);
      const resolver = puzzleTools ??= createPositionTools({ puzzleOnly: true });
      const payload = {
        history: active.puzzle.origin.history,
        prefix: active.puzzle.line.slice(0, active.step * 2),
        move: hintMove, deep: true,
        mate: active.puzzle.category === "checkmate" ? active.puzzle.steps.length - active.step : undefined,
        material: active.puzzle.category === "material" ? active.puzzle.gain : undefined
      };
      const isCurrent = () => !disposed && playable() === active &&
        active.puzzle.steps[active.step] === hintStep && !showSolution;
      const present = dialogue => {
        if (!dialogue) return;
        hintDialogue.set(hintStep, dialogue);
        if (isCurrent() && active.hint === 2) render();
      };
      resolver.run("moveReason", { ...payload, instructionOnly: true }).then(instruction => {
        present(instruction);
        if (instruction && isCurrent()) return resolver.run("moveReason", payload).then(present);
        if (instruction) hintDialogue.delete(hintStep);
      }).catch(() => { hintDialogue.delete(hintStep); });
    }
    const focused = slot.contains(document.activeElement) ? document.activeElement.dataset.square : null;
    const theme = getTheme();
    const draggable = canMove() ? new Set(Object.values(active.puzzle.steps[active.step].legal ?? {})
      .filter(move => position.board[move.from]?.[0] === puzzle.side).map(move => move.from)) : null;
    const nextFrame = board(theme, false, {
      frame: slot.firstElementChild,
      state: position ?? { board: {} },
      side: boardSide(puzzle?.side),
      selected,
      targets: selected && active ? legalFrom(selected) : [],
      select: draggable ? select : undefined,
      canDrag: draggable ? square => draggable.has(square) : undefined,
      wrong,
      marks: hintMove && active.hint === 1 ? new Set([hintMove.from]) : undefined,
      bestMove: hintMove && active.hint === 2 ? { ...hintMove, dialogue: hintDialogue.get(hintStep) } : undefined
    });
    if (nextFrame !== slot.firstElementChild) slot.replaceChildren(nextFrame);
    if (focused) slot.querySelector(`[data-square="${focused}"]`)?.focus({ preventScroll: true });

    for (const entry of content.querySelectorAll("[data-rating]")) {
      const category = entry.dataset.rating;
      entry.textContent = puzzleElo(entries, practice, category);
    }
    content.querySelector(".puzzle-difficulty").textContent = puzzle
      ? (puzzle.challenge ? "Challenge" : `Elo tier ${levelLabel(levels[puzzleLevel(puzzle)])}`) : "";
    const objective = content.querySelector(".puzzle-objective");
    objective.hidden = !active;
    if (active) objective.textContent = puzzle.category === "checkmate"
      ? "Find Mate" : "Win Material";
    const heartLabel = content.querySelector(".puzzle-hearts");
    heartLabel.style.visibility = puzzle ? "visible" : "hidden";
    heartLabel.setAttribute("aria-label", `${hearts} of 3 hearts remaining`);
    heartLabel.innerHTML = `<span aria-hidden="true">${"♥".repeat(hearts)}${"♡".repeat(3 - hearts)}</span>`;
    const side = transition ? position.turn : puzzle?.side;
    const turnText = side ? `${colors[side]} to move` : "";
    if (turn.textContent !== turnText) turn.textContent = turnText;
    turn.dataset.side = side ?? "";
    const stars = puzzle && bestStars(practice.libraryProgress, puzzle.id);
    best.hidden = !puzzle;
    best.innerHTML = starDisplay(stars);
    best.setAttribute("aria-label", stars === undefined ? "No saved score" : `Personal best: ${stars} of 3 stars`);
    resultActions.hidden = !nextChoice || generating;
    nextButton.hidden = !nextChoice?.canAdvance;
    practiceButton.hidden = !nextChoice?.canPractice;
    practiceButton.textContent = "Next puzzle";
    status.textContent = message;
    status.dataset.outcome = outcome ?? "";
    status.classList.toggle("is-loading", generating);
    slot.setAttribute("aria-busy", String(generating));
    hint.disabled = !canMove() || active?.hint === 2;
    hint.textContent = active?.hint === 1 ? "Show destination" : "Hint";
    solution.disabled = !puzzle || Boolean(transition || generating);
    solution.textContent = showSolution ? "Playing solution…" : "See solution";
    skip.disabled = !active || Boolean(transition || generating);
  }

  let attemptStarted;

  function startAttemptClock() {
    if (practice.active && !practice.active.finishing && !generating && !document.hidden && attemptStarted == null) {
      practice.active.elapsedMs ??= 0;
      attemptStarted = performance.now();
    }
  }

  function pauseAttemptClock(persist = true) {
    if (attemptStarted == null || !practice.active) return;
    practice.active.elapsedMs += performance.now() - attemptStarted;
    attemptStarted = undefined;
    if (persist) savePractice(practice);
  }

  document.addEventListener("visibilitychange", () => {
    if (document.hidden) pauseAttemptClock();
    else startAttemptClock();
  }, listeners);
  window.addEventListener("pagehide", pauseAttemptClock, listeners);
  window.addEventListener("pageshow", startAttemptClock, listeners);

  function stopAnimation() {
    clearTimeout(transition);
    clearTimeout(wrongTimer);
    clearTimeout(advanceTimer);
    clearTimeout(heartTimer);
    advanceTimer = undefined;
    heartBreak.hidden = true;
    transition = undefined;
    wrong = null;
    animationPosition = null;
    selected = null;
    promotion = null;
    if (dialog.open) dialog.close();
    drag.cancel();
  }

  async function loadLibrary() {
    const [library, legacy] = await Promise.all([
      libraryEntries(), practice.ladder13Migrated ? undefined : readPublishedIndex("legacy-ladder")
    ]);
    entries = library;
    if (disposed) return;
    libraryFailed = entries.length === 0;
    if (!libraryFailed) {
      migrateLibraryProgress(entries, practice);
      if (legacy) preserveLadderUnlocks(legacy, practice);
      if (practice.active) expanded.add(`${practice.active.puzzle.category}-${puzzleLevel(practice.active.puzzle)}`);
      const saved = practice.active;
      const entry = saved && entries.find(candidate => candidate.id === saved.puzzle.id);
      if (saved && !entry) {
        practice.active = null;
        savePractice(practice);
      }
      if (entry && entry.revision !== saved.puzzle.revision) {
        const audited = await openLibraryPuzzle(entry);
        if (disposed) return;
        if (practice.active === saved && audited) {
          saved.puzzle = audited;
          saved.step = 0;
          saved.hint = 0;
          message = "This puzzle was updated. Start again with your remaining hearts.";
          savePractice(practice);
        }
      } else if (entry && entry.difficulty !== saved.puzzle.difficulty) {
        saved.puzzle.difficulty = entry.difficulty;
        savePractice(practice);
      }
    }
    checkingSavedPuzzle = false;
    renderLibrary();
    render();
  }

  function renderLibrary() {
    const focused = document.activeElement;
    const focusTier = focused.closest("[data-level]");
    const focusedId = focused.dataset.puzzle;
    const focusCategory = focusTier?.closest("[data-category]")?.dataset.category;
    const focusLevel = focusTier?.dataset.level;
    const selectedPuzzle = (practice.active ?? finished)?.puzzle.id;
    retry.hidden = !libraryFailed;
    retry.disabled = generating;
    picker.setAttribute("aria-busy", String(generating));
    for (const menu of menus) {
      const category = menu.dataset.category;
      const list = menu.querySelector(".puzzle-levels");
      for (const row of list.querySelectorAll("[data-level]")) {
        const key = `${category}-${row.dataset.level}`;
        if (row.open) expanded.add(key);
        else expanded.delete(key);
      }
      list.replaceChildren();
      if (libraryFailed || !entries.length) {
        list.textContent = libraryFailed ? "Tiers couldn’t load." : "Loading tiers…";
        continue;
      }
      const unlocked = highestUnlocked(entries, practice, category);
      for (const [index, level] of [...levels, null].entries()) {
        const challenge = index === challengeLevel;
        const puzzles = levelEntries(entries, index, category);
        const { count } = levelProgress(entries, practice.libraryProgress, index, category);
        const locked = !challenge && index > unlocked;
        const row = document.createElement("details");
        row.className = "puzzle-tier";
        row.dataset.level = index;
        row.open = expanded.has(`${category}-${index}`);
        const summary = document.createElement("summary");
        const heading = document.createElement("strong");
        heading.textContent = challenge ? "Challenge" : levelLabel(level);
        const tally = document.createElement("span");
        tally.className = "level-tally";
        tally.textContent = `${count}/${puzzles.length} completed`;
        const state = document.createElement("small");
        state.textContent = [locked ? "Locked" : "Unlocked",
          puzzles.length >= solvesToUnlock && index < levels.length - 1 && index >= unlocked ?
            `${Math.min(count, solvesToUnlock)}/${solvesToUnlock} to unlock the next tier` : ""].filter(Boolean).join(" · ");
        if (puzzles.length < puzzlesPerCategory) {
          state.textContent += ` · ${puzzles.length} of ${puzzlesPerCategory} verified`;
        }
        if (challenge) state.textContent = `${puzzles.length} of ${puzzlesPerCategory} verified · No prerequisites`;
        summary.append(heading, tally, state);
        row.append(summary);
        if (challenge && !puzzles.length) {
          const notice = document.createElement("p");
          notice.className = "help";
          notice.textContent = "No verified Challenge puzzles yet.";
          row.append(notice);
        }
        for (const start of [0, 20]) {
          const grid = document.createElement("div");
          grid.className = "puzzle-number-grid";
          for (const [offset, puzzle] of puzzles.slice(start, start + (start === 0 ? 20 : 5)).entries()) {
            const number = start + offset + 1;
            const stars = bestStars(practice.libraryProgress, puzzle.id);
            const button = document.createElement("button");
            button.type = "button";
            button.dataset.puzzle = puzzle.id;
            button.disabled = generating || locked;
            if (puzzle.id === selectedPuzzle) button.setAttribute("aria-current", "true");
            button.setAttribute("aria-label", `Puzzle ${number}, ${stars === undefined ? "unplayed" : `${stars} ${stars === 1 ? "star" : "stars"}`}`);
            const mark = document.createElement("span");
            mark.setAttribute("aria-hidden", "true");
            mark.className = "puzzle-stars";
            mark.innerHTML = starDisplay(stars);
            button.append(document.createTextNode(number), mark);
            grid.append(button);
          }
          row.append(grid);
        }
        list.append(row);
        if (focusCategory === category && focusLevel === String(index)) {
          const button = [...row.querySelectorAll("[data-puzzle]")].find(item => item.dataset.puzzle === focusedId && !item.disabled);
          (button ?? summary).focus({ preventScroll: true });
        }
      }
    }
  }

  async function startPuzzle(category, level, { automatic = false, puzzleId, afterId = finished?.puzzle.id } = {}) {
    if (checkingSavedPuzzle || generating || transition || promotion || checkingMove) return;
    const request = ++generation;
    nextChoice = undefined;
    generating = true;
    pauseAttemptClock();
    stopAnimation();
    showSolution = false;
    outcome = null;
    message = "Loading a verified puzzle…";
    let opened = false;
    const restoreSelector = picker.contains(document.activeElement) &&
      document.activeElement.matches("[data-puzzle]");
    pickerNotice.textContent = automatic ? "" : "Loading puzzle…";
    renderLibrary();
    render();
    try {
      if (!entries.length) await loadLibrary();
      if (disposed || request !== generation) return;
      if (level === undefined || levelLock(entries, practice, level, category)) {
        message = libraryFailed ? "Couldn’t load the puzzle library. Try again." : "Choose an unlocked level.";
        return;
      }
      const playableEntries = puzzleId ? levelEntries(entries, level, category).filter(entry => entry.id === puzzleId)
        : practiceQueue(entries, practice, category, level, afterId);
      for (const entry of playableEntries) {
        const puzzle = await openLibraryPuzzle(entry);
        if (disposed || request !== generation) return;
        if (!puzzle) continue;
        resolvePuzzle(practice, practice.active, "abandoned");
        practice.seen ??= {};
        practice.active = { id: crypto.randomUUID(), puzzle, step: 0, hearts: 3, hintsUsed: 0 };
        const key = `${category}-${level}`;
        expanded.add(key);
        const row = menus.find(menu => menu.dataset.category === category)?.querySelector(`[data-level="${level}"]`);
        if (row) row.open = true;
        practice.seen[puzzle.id] = Date.now();
        practice.lastLevel = level;
        practice.lastPuzzleId = puzzle.id;
        practice.lastCategory = category;
        const selectedMenu = menus.find(menu => menu.dataset.category === category);
        if (selectedMenu && (!automatic || !menus.some(menu => menu.open))) selectedMenu.open = true;
        savePractice(practice);
        finished = null;
        opened = true;
        const personalBest = bestStars(practice.libraryProgress, puzzle.id);
        message = !puzzleId && personalBest > 0 ? `Improve your ${personalBest}-star best.` : "";
        break;
      }
      if (!opened) message = !puzzleId && !playableEntries.length && levelEntries(entries, level, category).length
        ? "Three stars on every puzzle in this tier." : "Couldn’t load a puzzle. Try again.";
    } catch (error) {
      if (!disposed) {
        console.error("Puzzle library unavailable.", error);
        message = "Couldn’t load the puzzle library. Try again.";
      }
    } finally {
      if (!disposed && request === generation) {
        generating = false;
        startAttemptClock();
        renderLibrary();
        render();
        pickerNotice.textContent = opened || automatic ? "" : message;
        if (opened) {
          if (!automatic && (turn.getBoundingClientRect().top < 0 ||
              turn.getBoundingClientRect().bottom > innerHeight)) {
            turn.scrollIntoView({ block: "center" });
          }
          (automatic ? slot.querySelector("button.square") : turn)?.focus({ preventScroll: true });
        } else if (restoreSelector) {
          const menu = menus.find(item => item.dataset.category === category);
          const levelButton = menu?.querySelector(`[data-level="${level}"] > summary`);
          (levelButton ?? menu?.querySelector("summary"))?.focus({ preventScroll: true });
        }
      }
    }
  }

  function animateHeartBreak() {
    clearTimeout(heartTimer);
    heartBreak.hidden = false;
    heartBreak.getAnimations().forEach(animation => animation.cancel());
    if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
      heartBreak.animate([
        { opacity: 1, scale: ".88", offset: 0 },
        { opacity: 1, scale: "1", offset: .16 },
        { opacity: 1, scale: "1", offset: .58 },
        { opacity: 0, scale: "1.08", offset: 1 }
      ], { duration: 440, easing: "ease-out" });
    }
    heartTimer = setTimeout(() => { heartBreak.hidden = true; }, 440);
  }

  function finishPuzzle(active, step) {
    const { category } = active.puzzle;
    const level = puzzleLevel(active.puzzle);
    const hasNext = level < levels.length - 1;
    const nextWasLocked = hasNext && levelLock(entries, practice, level + 1, category);
    pauseAttemptClock(false);
    const stars = resolvePuzzle(practice, active, "solved");
    finished = { puzzle: active.puzzle, hearts: active.hearts, position: step.position };
    outcome = "solved";
    message = `Solved. ${stars} ${stars === 1 ? "star" : "stars"} this attempt.`;
    const technique = puzzleTechnique(active.puzzle);
    if (technique) message += ` ${technique}`;
    const canPractice = practiceQueue(entries, practice, category, level, active.puzzle.id).length > 0;
    const canAdvance = hasNext && !levelLock(entries, practice, level + 1, category);
    if (nextWasLocked && canAdvance) message += " Next tier unlocked.";
    if (!canPractice) message += " Three stars on every puzzle in this tier.";
    if (canPractice || canAdvance) nextChoice = { category, level, canPractice, canAdvance };
    if (canPractice) {
      advanceTimer = setTimeout(() => {
        advanceTimer = undefined;
        startPuzzle(category, level, { automatic: true, afterId: active.puzzle.id });
      }, 1150);
    }
    renderLibrary();
    render();
  }

  function incorrectMove(active, from, reason) {
    wrong = from;
    clearTimeout(wrongTimer);
    outcome = "wrong";
    message = reason;
    active.hearts--;
    animateHeartBreak();
    playSound("wrong");
    if (!active.hearts) {
      pauseAttemptClock(false);
      finished = { puzzle: active.puzzle, hearts: 0, position: currentPosition(active) };
      resolvePuzzle(practice, active, "failed");
      const { category, id } = active.puzzle;
      const level = puzzleLevel(active.puzzle);
      const canPractice = practiceQueue(entries, practice, category, level, id).length > 0;
      nextChoice = canPractice ? { category, level, canPractice } : undefined;
      outcome = "failed";
      message = `${reason} Out of hearts. 0 stars this attempt.`;
      renderLibrary();
    } else savePractice(practice);
    wrongTimer = setTimeout(() => { wrong = null; render(); }, 350);
    render();
  }

  async function attempt(move) {
    if (!canMove()) return;
    const active = playable();
    const stepIndex = active.step;
    let step = active.puzzle.steps[stepIndex];
    if (!isLegalPuzzleMove(step, move)) return;
    selected = null;
    let accepted = puzzleChoice(step, move);
    if (!accepted && active.puzzle.challenge) {
      if (Object.values(step.rejected ?? {}).some(rejected => rejected.from === move.from &&
          rejected.to === move.to && (rejected.promotion ?? null) === (move.promotion ?? null))) {
        incorrectMove(active, move.from, "Incorrect move.");
      } else {
        message = "Couldn’t verify that line. No heart lost.";
        render();
      }
      return;
    }
    if (!accepted) {
      const key = move.from + move.to + (move.promotion ?? "");
      const verified = verifiedAlternatives.get(step) ?? new Set();
      if (verified.has(key)) {
        incorrectMove(active, move.from, "Incorrect move.");
        return;
      }
      const request = generation;
      checkingMove = true;
      message = "Checking this line…";
      render();
      let proof;
      try {
        puzzleTools ??= createPositionTools({ puzzleOnly: true });
        proof = await puzzleTools.run("puzzleAlternative", {
          category: active.puzzle.category, gain: active.puzzle.gain,
          history: active.puzzle.origin.history,
          prefix: active.puzzle.line.slice(0, stepIndex * 2),
          remaining: active.puzzle.steps.length - stepIndex,
          move
        });
      } catch {
        puzzleTools?.close();
        puzzleTools = undefined;
      }
      if (disposed || generation !== request || playable() !== active || active.step !== stepIndex) return;
      checkingMove = false;
      if (proof?.status !== "wrong" && proof?.status !== "verified") {
        message = "Couldn’t verify that line. No heart lost.";
        render();
        return;
      }
      if (proof.status === "wrong") {
        verified.add(key);
        verifiedAlternatives.set(step, verified);
      }
      accepted = proof.branch;
    }
    if (!accepted) {
      incorrectMove(active, move.from, "Incorrect move.");
      return;
    }
    if (accepted.steps) {
      const { puzzle } = active;
      active.puzzle = {
        ...puzzle,
        steps: [...puzzle.steps.slice(0, active.step), ...accepted.steps],
        line: [...puzzle.line.slice(0, active.step * 2), ...accepted.line]
      };
      step = accepted.steps[0];
    }
    clearTimeout(wrongTimer);
    wrong = null;
    const finalStep = active.step + 1 === active.puzzle.steps.length;
    playPositionMove(move, currentPosition(active), step.afterMove ?? step.position, finalStep ? "solved" : undefined);
    active.step++;
    active.hint = 0;
    if (active.step === active.puzzle.steps.length) {
      finishPuzzle(active, step);
      return;
    }
    outcome = "correct";
    message = "Correct. Find the next move.";
    savePractice(practice);
    if (step.afterMove && !matchMedia("(prefers-reduced-motion: reduce)").matches) {
      animationPosition = step.afterMove;
      transition = setTimeout(() => {
        animationPosition = null;
        transition = undefined;
        playPositionMove(step.response, step.afterMove, step.position);
        render();
      }, 220);
    } else if (step.response) {
      playPositionMove(step.response, step.afterMove, step.position);
    }
    render();
  }

  function choose(from, to) {
    if (!canMove() || from === to) return false;
    const moves = legalFrom(from).filter(move => move.to === to);
    if (!moves.length) {
      selected = null;
      message = "That move is illegal. Try another square.";
      render();
      return false;
    }
    if (moves.some(move => move.promotion)) {
      promotion = { moves, active: playable(), step: playable().step };
      showPromotionChoices(dialog, currentPosition(playable()).turn);
    } else attempt(moves[0]);
    return true;
  }

  function select(square) {
    if (!canMove()) return;
    const active = playable();
    const position = currentPosition(active);
    if (position.board[square]?.[0] === active.puzzle.side) {
      selected = selected === square ? null : square;
      render();
    } else if (selected) choose(selected, square);
  }

  dialog.addEventListener("close", () => {
    const pending = promotion;
    promotion = null;
    if (!pending || pending.active !== playable() || pending.step !== playable()?.step) return;
    const move = pending.moves.find(choice => choice.promotion === dialog.returnValue);
    if (move) void attempt(move);
  }, listeners);
  const drag = bindBoardDrag(slot, {
    begin(from) {
      if (!canMove()) return false;
      slot.querySelector(`[data-square="${from}"]`)?.classList.add("drag-source");
      return true;
    },
    end() { slot.querySelector(".drag-source")?.classList.remove("drag-source"); },
    drop: choose
  });
  hint.addEventListener("click", () => {
    if (!canMove()) return;
    const active = playable();
    active.hint = Math.min(2, (active.hint ?? 0) + 1);
    active.hintsUsed = (active.hintsUsed ?? 0) + 1;
    const { from, to } = active.puzzle.steps[active.step].move;
    message = `${active.hint === 1 ? `Move the piece on ${from}.` : `Move from ${from} to ${to}.`}`;
    if (active.hintsUsed === 4) message += " This attempt can no longer earn stars.";
    savePractice(practice);
    render();
  }, listeners);
  solution.addEventListener("click", () => {
    if (transition || checkingMove || promotion || generating) return;
    const active = playable();
    const puzzle = active?.puzzle ?? finished?.puzzle;
    if (!puzzle) return;
    if (active && !active.solutionCharged) {
      active.solutionCharged = true;
      active.hintsUsed = (active.hintsUsed ?? 0) + 2;
      savePractice(practice);
    }
    clearTimeout(advanceTimer);
    advanceTimer = undefined;
    showSolution = true;
    selected = null;
    message = "";
    outcome = null;
    animationPosition = puzzle.origin;
    const moves = puzzle.steps.flatMap(step => [
      [step.move, step.afterMove ?? step.position],
      ...(step.response && step.afterMove ? [[step.response, step.position]] : [])
    ]);
    let ply = 0;
    function advance() {
      if (ply === moves.length) {
        showSolution = false;
        transition = undefined;
        animationPosition = null;
        render();
      } else {
        const [move, position] = moves[ply++];
        playPositionMove(move, animationPosition, position);
        animationPosition = position;
        render();
        const glide = glidePiece(slot, move);
        transition = setTimeout(advance, 1000 + (glide?.effect.getTiming().duration ?? 0));
      }
    }
    transition = setTimeout(advance, 1000);
    render();
  }, listeners);
  skip.addEventListener("click", () => {
    const active = playable();
    if (!active || transition || generating || checkingMove || promotion) return;
    pauseAttemptClock(false);
    finished = { puzzle: active.puzzle, hearts: active.hearts, position: currentPosition(active) };
    resolvePuzzle(practice, active, "skipped");
    const { category } = active.puzzle;
    const level = puzzleLevel(active.puzzle);
    startPuzzle(category, level);
  }, listeners);
  practiceButton.addEventListener("click", () => {
    if (nextChoice?.canPractice) startPuzzle(nextChoice.category, nextChoice.level);
  }, listeners);
  nextButton.addEventListener("click", () => {
    if (nextChoice?.canAdvance) startPuzzle(nextChoice.category, nextChoice.level + 1);
  }, listeners);
  retry.addEventListener("click", () => {
    libraryFailed = false;
    renderLibrary();
    loadLibrary().then(() => {
      if (!disposed && !libraryFailed) menus[0].querySelector("summary").focus();
    });
  }, listeners);
  picker.addEventListener("click", event => {
    const button = event.target.closest("[data-puzzle]");
    if (button && !button.disabled) startPuzzle(button.closest("[data-category]").dataset.category, Number(button.closest("[data-level]").dataset.level), { puzzleId: button.dataset.puzzle });
  }, listeners);
  const unsubscribe = subscribe(kind => {
    if (kind === "profile" || kind === "catalog") render();
  });
  startAttemptClock();
  render();
  renderLibrary();
  loadLibrary().then(() => {
    if (!disposed && embedded && !libraryFailed && !playable()) {
      const category = practice.lastCategory ?? "checkmate";
      return startPuzzle(category, practice.lastLevel === challengeLevel ? challengeLevel : Math.min(practice.lastLevel ?? 0, highestUnlocked(entries, practice, category)), { automatic: true, afterId: practice.lastPuzzleId });
    }
  }).catch(error => {
    if (disposed) return;
    console.error("Puzzle library unavailable.", error);
    checkingSavedPuzzle = false;
    libraryFailed = true;
    render();
    renderLibrary();
  });
  return () => {
    pauseAttemptClock();
    disposed = true;
    generation++;
    controller.abort();
    puzzleTools?.close();
    stopAnimation();
    drag.destroy();
    annotations.destroy();
    unsubscribe();
  };
}
