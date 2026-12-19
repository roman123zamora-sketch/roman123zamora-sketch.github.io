import { brokenHeart, heartIcon, lineIcon, searchIcon } from "../ui/icon-art.js";
import { glidePiece } from "../ui/piece-glide.js";
import { addBoardFlip } from "../ui/board-controls.js";
import { createPositionTools } from "../game/position-tools.js";
import { readPublishedIndex } from "../game/puzzle-pool.js";
import { bindBoardAnnotations } from "../ui/board-annotations.js";
import { bestHearts, challengeLevel, levelEntries,
  libraryEntries, openLibraryPuzzle, practiceQueue, puzzleCategories, puzzleChoice, puzzleElo, isLegalPuzzleMove, isRejectedPuzzleMove, puzzleAlternativeRequest, puzzleMaterialTargetGain, puzzleTechnique } from "../game/puzzle-library.js";
import { adaptiveBands, adaptiveLabel, adaptiveProgress, adaptiveTarget, advancePastEmptyBands, customPuzzleAvailability, normalizeCustomFilters, pickModeEntries, sameCustomFilters, topicGroups } from "../game/puzzle-modes.js";
import { loadPractice, migrateLibraryProgress, preserveLadderUnlocks, puzzleAttemptMode, resolvePuzzle, savePractice, spendPuzzleHints } from "../game/puzzle-progress.js";
import { playPositionMove, playSound, subscribe } from "../game/session.js";
import { bindBoardDrag } from "../game/board-drag.js";
import { getTheme } from "../ui/board-themes.js";
import { showPromotionChoices } from "../ui/chess-pieces.js";
import { board } from "../ui/chessboard.js";

const categories = { checkmate: "Checkmate", material: "Material" };
const colors = { w: "White", b: "Black" };


function heartDisplay(hearts) {
  return Array.from({ length: 3 }, (_, index) => heartIcon(index < hearts)).join("");
}

export default function puzzles(content, { embedded = false } = {}) {
  content.innerHTML = `
    <div class="match board-layout puzzle-library-layout${embedded ? " embedded-puzzles" : ""}">
      <section class="board-area board-stage puzzle-play" aria-label="Puzzle board">
        <div class="puzzle-caption"><p class="puzzle-turn board-turn-label" role="status" tabindex="-1"></p><span class="puzzle-hearts puzzle-heart-icons" role="img" hidden></span></div>
        <div class="board-and-eval">
          <div class="board-slot puzzle-board-slot"></div>
          <span class="puzzle-heart-break puzzle-heart-icons" aria-hidden="true" hidden>
            ${brokenHeart}
          </span>
        </div>
        <div class="puzzle-game-controls">
          <div class="action-row">
            <button type="button" class="icon-label-button" data-hint>${searchIcon}<span>Hint</span></button>
            <button type="button" data-solution>See solution</button>
            <button type="button" data-skip>Skip</button>
          </div>
        </div>
        <p class="puzzle-message" role="status"></p>
        <p class="puzzle-previous-lesson help" aria-live="polite" hidden></p>
        <div class="action-row puzzle-result-actions" hidden>
          <button type="button" data-practice>Keep Practicing</button>
        </div>
      </section>
      <aside class="panel puzzle-library-panel">
        <h1>Puzzles</h1>
        <div class="puzzle-picker">
          <div class="puzzle-mode-buttons" role="group" aria-label="Puzzle mode">
            ${[["adaptive", "Adaptive"], ["custom", "Custom"], ["challenge", "Challenge"], ["battle", "Puzzle Battle"]].map(([id, title]) =>
              `<button class="icon-label-button" type="button" data-mode="${id}">${lineIcon(id === "custom" ? "tools" : id)}<span>${title}</span></button>`).join("")}
          </div>
          <section data-mode-panel="adaptive">
            <p class="help" data-adaptive-range></p>
            <div class="adaptive-meter">
              <progress data-adaptive-streak max="${adaptiveTarget}" value="0" aria-label="Progress toward the next rating range"></progress>
              <output data-adaptive-points aria-live="polite"></output>
            </div>
            <p class="help">A 3-heart solve adds two points. A 2-heart solve adds one. Reach six without a 0- or 1-heart result.</p>
            <button type="button" class="primary" data-start-adaptive>Play Adaptive</button>
          </section>
          <form data-mode-panel="custom" hidden aria-describedby="custom-puzzle-availability">
            <div class="puzzle-filter-heading"><strong>Filter</strong><button type="button" data-select-topics>Select all</button></div>
            <div class="puzzle-topic-filter" aria-label="Puzzle type filters">
              ${Object.entries(topicGroups).map(([group, topics]) => `<fieldset><legend>${group}</legend>${Object.entries(topics).map(([id, label]) =>
                `<label><input name="topic" type="checkbox" value="${id}"> <span>${label}</span><span class="puzzle-topic-count" data-topic-count="${id}" hidden><span aria-hidden="true"></span><span class="puzzle-topic-count-description"></span></span></label>`).join("")}</fieldset>`).join("")}
            </div>
            <div class="puzzle-rating-inputs">
              <label>Min Elo <input name="min" type="number" min="100" max="3000" value="100" required></label>
              <label>Max Elo <input name="max" type="number" min="100" max="3000" value="3000" required></label>
            </div>
            <p class="help">Match any selected topic. Leave all topics unchecked to include all puzzles.</p>
            <p class="help" id="custom-puzzle-availability" role="status"></p>
            <button type="submit" class="primary">Play</button>
          </form>
          <section data-mode-panel="challenge" hidden>
            <p class="help" data-challenge-progress></p>
            <div data-challenge-grid></div>
          </section>
          <section data-mode-panel="battle" hidden>
            <a class="primary" href="#chess/battle">Create a Puzzle Battle</a>
          </section>
          <button type="button" data-retry hidden>Retry loading puzzles</button>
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
  const hintLabel = hint.querySelector("span");
  const solution = content.querySelector("[data-solution]");
  const layout = content.querySelector(".puzzle-library-layout");
  const picker = content.querySelector(".puzzle-picker");
  const pickerNotice = picker.querySelector(".picker-notice");
  const retry = picker.querySelector("[data-retry]");
  const modeButtons = [...picker.querySelectorAll("[data-mode]")];
  const modePanels = [...picker.querySelectorAll("[data-mode-panel]")];
  const customForm = picker.querySelector("form");
  const customButton = customForm.querySelector("[type=submit]");
  const customAvailability = customForm.querySelector("#custom-puzzle-availability");
  const customCounts = [...customForm.querySelectorAll("[data-topic-count]")];
  const topicInputs = [...customForm.querySelectorAll("[name=topic]")];
  const toggleTopics = customForm.querySelector("[data-select-topics]");
  const formatCount = new Intl.NumberFormat();
  const challengeGrid = picker.querySelector("[data-challenge-grid]");
  const turn = content.querySelector(".puzzle-turn");
  const heartLabel = content.querySelector(".puzzle-hearts");
  let mode = practice.active ? puzzleAttemptMode(practice.active) : practice.lastMode ?? "adaptive";
  if (practice.custom) {
    const { min, max, topics } = practice.custom;
    customForm.elements.min.value = min;
    customForm.elements.max.value = max;
    for (const checkbox of customForm.querySelectorAll("[name=topic]")) checkbox.checked = topics.includes(checkbox.value);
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
  let previousLesson = "";
  const lesson = content.querySelector(".puzzle-previous-lesson");
  let nextChoice;
  const resultActions = content.querySelector(".puzzle-result-actions");
  const practiceButton = resultActions.querySelector("[data-practice]");
  let advanceTimer;
  let heartTimer;
  const heartBreak = content.querySelector(".puzzle-heart-break");
  const heartHalves = [...heartBreak.querySelectorAll("path")];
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
    if (hintStep && active.hint === 2 && !hintDialogue.has(hintStep)) {
      hintDialogue.set(hintStep, null);
      const resolver = puzzleTools ??= createPositionTools({ puzzleOnly: true });
      const hintPosition = currentPosition(active);
      const payload = {
        state: hintPosition,
        history: active.puzzle.origin.history,
        origin: active.puzzle.exactSolutions ? active.puzzle.origin : undefined,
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
      resolver.run("moveReason", { state: hintPosition, move: hintMove }).then(dialogue => {
        present(dialogue);
        if (isCurrent()) return resolver.run("moveReason", payload).then(advice => {
          if (advice?.reason || !dialogue) present(advice);
        });
        hintDialogue.delete(hintStep);
      }).catch(() => {
        if (!hintDialogue.get(hintStep)) hintDialogue.delete(hintStep);
      });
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
      hintOrigin: hintMove && active.hint === 1 ? hintMove.from : undefined,
      bestMove: hintMove && active.hint === 2 ? { ...hintMove, dialogue: hintDialogue.get(hintStep) } : undefined
    });
    if (nextFrame !== slot.firstElementChild) slot.replaceChildren(nextFrame);
    if (focused) slot.querySelector(`[data-square="${focused}"]`)?.focus({ preventScroll: true });

    for (const entry of content.querySelectorAll("[data-rating]")) {
      const category = entry.dataset.rating;
      entry.textContent = puzzleElo(entries, practice, category);
    }
    const playMode = active ? puzzleAttemptMode(active) : finished?.mode;
    content.querySelector(".puzzle-difficulty").textContent = puzzle
      ? puzzle.challenge ? "Challenge" : playMode === "adaptive"
        ? `${adaptiveLabel(active?.band ?? finished?.band ?? adaptiveBands[adaptiveProgress(practice).band])} Elo`
        : `${puzzle.difficulty} Elo` : "";
    lesson.textContent = previousLesson;
    lesson.hidden = !previousLesson;
    heartLabel.hidden = !puzzle;
    heartLabel.setAttribute("aria-label", `${hearts} of 3 hearts ${outcome === "solved" ? "earned" : "remaining"}`);
    heartLabel.innerHTML = heartDisplay(hearts);
    const side = transition ? position.turn : puzzle?.side;
    const turnText = side ? `${colors[side]} to move` : "";
    if (turn.textContent !== turnText) turn.textContent = turnText;
    turn.dataset.side = side ?? "";
    resultActions.hidden = !nextChoice || generating;
    practiceButton.hidden = !nextChoice?.canPractice;
    practiceButton.textContent = "Next puzzle";
    status.textContent = message;
    status.dataset.outcome = outcome ?? "";
    status.classList.toggle("is-loading", generating);
    slot.setAttribute("aria-busy", String(generating || checkingMove));
    hint.disabled = !canMove() || active?.hint === 2;
    hintLabel.textContent = active?.hint === 1 ? "Show Move" : "Hint";
    solution.disabled = !puzzle || Boolean(transition || generating || checkingMove || promotion || checkingSavedPuzzle);
    solution.textContent = showSolution ? "Playing solution…" : "See solution";
    skip.disabled = !active || Boolean(transition || generating || checkingMove || promotion || checkingSavedPuzzle);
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
      if (advancePastEmptyBands(entries, practice)) savePractice(practice);
      migrateLibraryProgress(entries, practice);
      if (legacy) preserveLadderUnlocks(legacy, practice);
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
    for (const button of modeButtons) button.setAttribute("aria-pressed", String(button.dataset.mode === mode));
    for (const panel of modePanels) panel.hidden = panel.dataset.modePanel !== mode;
    const progress = adaptiveProgress(practice);
    picker.querySelector("[data-adaptive-range]").textContent = `${adaptiveLabel(adaptiveBands[progress.band])} Elo`;
    const topBand = progress.band === adaptiveBands.length - 1;
    picker.querySelector("[data-adaptive-streak]").value = topBand ? adaptiveTarget : progress.streak;
    const points = picker.querySelector("[data-adaptive-points]");
    const label = topBand ? "Highest range" : `${progress.streak}/${adaptiveTarget}`;
    if (points.value !== label) points.value = label;
    const adaptiveButton = picker.querySelector("[data-start-adaptive]");
    adaptiveButton.textContent = playable() && puzzleAttemptMode(playable()) === "adaptive" ? "Continue Adaptive" : "Play Adaptive";
    adaptiveButton.disabled = generating || checkingSavedPuzzle;
    if (mode === "custom") renderCustomFilters();
    retry.hidden = !libraryFailed;
    retry.disabled = generating;
    picker.setAttribute("aria-busy", String(generating));
    if (mode !== "challenge") return;
    const focused = document.activeElement?.dataset.puzzle;
    const challenges = levelEntries(entries, challengeLevel);
    const completed = challenges.filter(entry => bestHearts(practice.libraryProgress, entry.id) > 0).length;
    picker.querySelector("[data-challenge-progress]").textContent = `${completed}/${challenges.length} completed`;
    challengeGrid.replaceChildren();
    let group;
    for (const [index, puzzle] of challenges.entries()) {
      if ([0, 10, 25, 40].includes(index)) {
        const label = index === 0 ? "Easy" : index === 10 ? "Medium" : index === 25 ? "Hard" : "Elite";
        const heading = document.createElement("h2");
        heading.className = "challenge-heading";
        heading.textContent = label;
        group = document.createElement("div");
        group.className = "puzzle-number-grid";
        group.setAttribute("aria-label", label);
        challengeGrid.append(heading, group);
      }
      const earned = bestHearts(practice.libraryProgress, puzzle.id);
      const button = document.createElement("button");
      button.type = "button";
      button.dataset.puzzle = puzzle.id;
      button.disabled = generating || checkingSavedPuzzle;
      if (puzzle.id === (practice.active ?? finished)?.puzzle.id) button.setAttribute("aria-current", "true");
      button.setAttribute("aria-label", `Puzzle ${index + 1}, ${earned === undefined ? "unplayed" : `${earned} of 3 hearts`}`);
      const mark = document.createElement("span");
      mark.setAttribute("aria-hidden", "true");
      mark.className = "puzzle-heart-icons";
      mark.innerHTML = heartDisplay(earned ?? 0);
      button.append(document.createTextNode(String(index + 1)), mark);
      group.append(button);
      if (focused === puzzle.id && !button.disabled) button.focus({ preventScroll: true });
    }
  }

  function nextEntries(playMode, puzzleId, afterId) {
    if (playMode !== "challenge") return pickModeEntries(entries, practice, playMode, afterId);
    return puzzleId ? levelEntries(entries, challengeLevel).filter(entry => entry.id === puzzleId)
      : practiceQueue(entries, practice, undefined, challengeLevel, afterId);
  }

  async function startPuzzle(playMode, { automatic = false, puzzleId, afterId = finished?.puzzle.id } = {}) {
    if (checkingSavedPuzzle || generating || transition || promotion || checkingMove) return;
    const request = ++generation;
    if (!automatic) {
      mode = playMode;
      previousLesson = "";
    }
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
      const playableEntries = nextEntries(playMode, puzzleId, afterId);
      for (const entry of playableEntries) {
        const puzzle = await openLibraryPuzzle(entry);
        if (disposed || request !== generation) return;
        if (!puzzle) continue;
        resolvePuzzle(practice, practice.active, "abandoned");
        practice.seen ??= {};
        const unfamiliar = !practice.seen[puzzle.id] && bestHearts(practice.libraryProgress, puzzle.id) === undefined;
        practice.active = { id: crypto.randomUUID(), puzzle, mode: playMode, unfamiliar, step: 0, hearts: 3, hintsUsed: 0, heartHints: true };
        if (playMode === "adaptive") practice.active.band = adaptiveBands[adaptiveProgress(practice).band];
        if (playMode === "custom") (practice.customSeen ??= {})[puzzle.id] = true;
        practice.seen[puzzle.id] = Date.now();
        practice.lastMode = playMode;
        practice.lastPuzzleId = puzzle.id;
        savePractice(practice);
        finished = null;
        opened = true;
        const personalBest = bestHearts(practice.libraryProgress, puzzle.id);
        message = !puzzleId && personalBest > 0 ? `Personal best: ${personalBest} ${personalBest === 1 ? "heart" : "hearts"}.` : "";
        break;
      }
      if (!opened) message = libraryFailed ? "Couldn’t load the puzzle library. Try again."
        : !playableEntries.length && playMode === "custom" ? "No fresh puzzles match these filters."
        : !playableEntries.length && playMode === "challenge" ? "Three hearts on every Challenge puzzle."
        : "Couldn’t load a puzzle. Try again.";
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
          modeButtons.find(button => button.dataset.mode === playMode)?.focus({ preventScroll: true });
        }
      }
    }
  }

  const heartBreakDuration = 500;
  function animateHeartBreak() {
    clearTimeout(heartTimer);
    heartBreak.hidden = false;
    const duration = heartBreakDuration;
    heartBreak.getAnimations({ subtree: true }).forEach(animation => animation.cancel());
    if (!matchMedia("(prefers-reduced-motion: reduce)").matches) {
      heartBreak.animate([
        { opacity: 1, scale: ".88", offset: 0 },
        { opacity: 1, scale: "1", offset: .18 },
        { opacity: 1, scale: "1", offset: .6 },
        { opacity: 0, scale: "1", offset: 1 }
      ], { duration, easing: "ease-out" });
      heartHalves.forEach((half, index) => {
        const direction = index === 0 ? -1 : 1;
        half.animate([
          { transform: "none", offset: 0 },
          { transform: `translateX(${direction * 13}%) rotate(${direction * 8}deg)`, offset: .36 },
          { transform: `translate(${direction * 24}%, 16%) rotate(${direction * 12}deg)`, offset: 1 }
        ], { duration, easing: "ease-out" });
      });
    }
    heartTimer = setTimeout(() => { heartBreak.hidden = true; }, duration);
  }

  function finishPuzzle(active, step) {
    const playMode = puzzleAttemptMode(active);
    pauseAttemptClock(false);
    const previousBand = adaptiveProgress(practice).band;
    const earned = resolvePuzzle(practice, active, "solved");
    const advanced = playMode === "adaptive" && adaptiveProgress(practice).band > previousBand;
    if (advanced) {
      advancePastEmptyBands(entries, practice);
      savePractice(practice);
    }
    finished = { puzzle: active.puzzle, mode: playMode, band: active.band, hearts: active.hearts, position: step.position };
    outcome = "solved";
    message = `Solved. ${earned} ${earned === 1 ? "heart" : "hearts"} this attempt.`;
    const technique = puzzleTechnique(active.puzzle);
    if (active.puzzle.challenge && active.puzzle.explanation) {
      previousLesson = active.puzzle.explanation;
    } else if (technique) message += ` ${technique}`;
    if (advanced) message += ` Next up: ${adaptiveLabel(adaptiveBands[adaptiveProgress(practice).band])} Elo.`;
    const canPractice = nextEntries(playMode, undefined, active.puzzle.id).length > 0;
    if (!canPractice && playMode === "challenge") message += " Three hearts on every Challenge puzzle.";
    if (!canPractice && playMode === "custom") message += " No fresh puzzles match these filters.";
    nextChoice = canPractice ? { playMode, canPractice } : undefined;
    if (canPractice) {
      advanceTimer = setTimeout(() => {
        advanceTimer = undefined;
        startPuzzle(playMode, { automatic: true, afterId: active.puzzle.id });
      }, playMode === "adaptive" ? 1150 : 0);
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
      const playMode = puzzleAttemptMode(active);
      finished = { puzzle: active.puzzle, mode: playMode, band: active.band, hearts: 0, position: currentPosition(active) };
      resolvePuzzle(practice, active, "failed");
      const canPractice = nextEntries(playMode, undefined, active.puzzle.id).length > 0;
      nextChoice = canPractice ? { playMode, canPractice } : undefined;
      outcome = "failed";
      message = `${reason} Out of hearts.`;
      if (playMode === "custom" && canPractice) {
        advanceTimer = setTimeout(() => {
          advanceTimer = undefined;
          startPuzzle(playMode, { automatic: true, afterId: active.puzzle.id });
        }, heartBreakDuration);
      } else if (playMode === "custom") message += " No fresh puzzles match these filters.";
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
    outcome = null;
    previousLesson = "";
    selected = null;
    let accepted = puzzleChoice(step, move);
    const puzzle = active.puzzle;
    if (puzzle.category === "material" && accepted !== step) accepted = undefined;
    const rejected = isRejectedPuzzleMove(step, move);
    if (!accepted && rejected) {
      incorrectMove(active, move.from, "Incorrect move.");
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
        proof = await puzzleTools.run("puzzleAlternative", puzzleAlternativeRequest(puzzle, stepIndex, move));
      } catch {
        puzzleTools?.close();
        puzzleTools = undefined;
      }
      if (disposed || generation !== request || playable() !== active || active.step !== stepIndex) return;
      checkingMove = false;
      if (proof?.status !== "wrong" && proof?.status !== "verified") {
        message = "This line is unverified. Try another move.";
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
        materialTargetGain: puzzleMaterialTargetGain(puzzle),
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
      selected = from;
      render();
      return true;
    },
    end() {},
    drop: choose
  });
  hint.addEventListener("click", () => {
    if (!canMove()) return;
    const active = playable();
    active.hint = Math.min(2, (active.hint ?? 0) + 1);
    selected = null;
    const charge = spendPuzzleHints(active);
    const { from, to } = active.puzzle.steps[active.step].move;
    message = `${active.hint === 1 ? `Move the piece on ${from}.` : `Move from ${from} to ${to}.`}`;
    if (charge) animateHeartBreak();
    savePractice(practice);
    render();
  }, listeners);
  solution.addEventListener("click", () => {
    if (transition || checkingMove || promotion || generating || checkingSavedPuzzle) return;
    const active = playable();
    const puzzle = active?.puzzle ?? finished?.puzzle;
    if (!puzzle) return;
    if (active && !active.solutionCharged) {
      active.solutionCharged = true;
      spendPuzzleHints(active, 2);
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
    const playMode = puzzleAttemptMode(active);
    finished = { puzzle: active.puzzle, mode: playMode, band: active.band, hearts: active.hearts, position: currentPosition(active) };
    resolvePuzzle(practice, active, "skipped");
    startPuzzle(playMode);
  }, listeners);
  practiceButton.addEventListener("click", () => {
    if (nextChoice?.canPractice) startPuzzle(nextChoice.playMode);
  }, listeners);
  retry.addEventListener("click", () => {
    libraryFailed = false;
    renderLibrary();
    loadLibrary().catch(() => { libraryFailed = true; renderLibrary(); });
  }, listeners);
  picker.addEventListener("click", event => {
    const modeButton = event.target.closest("[data-mode]");
    if (modeButton) {
      mode = modeButton.dataset.mode;
      pickerNotice.textContent = "";
      renderLibrary();
      return;
    }
    const button = event.target.closest("[data-puzzle]");
    if (button && !button.disabled) startPuzzle("challenge", { puzzleId: button.dataset.puzzle });
    if (event.target.closest("[data-start-adaptive]")) {
      if (playable() && puzzleAttemptMode(playable()) === "adaptive") turn.focus({ preventScroll: true });
      else startPuzzle("adaptive");
    }
  }, listeners);
  function customDraft() {
    const min = customForm.elements.min.valueAsNumber;
    const max = customForm.elements.max.valueAsNumber;
    if (!Number.isInteger(min) || !Number.isInteger(max) || min < 100 || max > 3000 || min > max) return null;
    return normalizeCustomFilters({ min, max, topics: topicInputs.filter(input => input.checked).map(input => input.value) });
  }

  function resumesCustom(filters) {
    const active = playable();
    return Boolean(active && puzzleAttemptMode(active) === "custom" && sameCustomFilters(filters, practice.custom));
  }

  function renderCustomFilters() {
    const draft = customDraft();
    const resume = draft && resumesCustom(draft);
    const availability = draft && entries.length ? customPuzzleAvailability(entries, draft, practice.customSeen) : null;
    const display = figure => formatCount.format(figure);
    for (const count of customCounts) {
      count.hidden = !availability;
      if (!availability) continue;
      const value = availability.byTopic.get(count.dataset.topicCount) ?? 0;
      const label = display(value);
      if (count.firstElementChild.textContent !== label) count.firstElementChild.textContent = label;
      const description = `${label} published ${value === 1 ? "match" : "matches"} in this Elo range`;
      if (count.lastElementChild.textContent !== description) {
        count.lastElementChild.textContent = description;
        count.title = description;
      }
    }
    const countMessage = !draft ? "Enter an Elo range from 100 to 3000. The minimum cannot exceed the maximum."
      : libraryFailed ? "Couldn’t load the puzzle counts. Retry the library."
      : !availability ? "Loading puzzle counts…"
      : !availability.matching ? "No published puzzles match. Try another topic or a wider Elo range."
      : !availability.fresh && !resume ? `You’ve started all ${display(availability.matching)} matching ${availability.matching === 1 ? "puzzle" : "puzzles"}. Try another topic or a wider Elo range.`
      : `${display(availability.fresh)} unplayed of ${display(availability.matching)} matching ${availability.matching === 1 ? "puzzle" : "puzzles"}.`;
    const description = resume ? `Saved puzzle ready to continue. ${countMessage}` : countMessage;
    if (customAvailability.textContent !== description) customAvailability.textContent = description;
    customButton.textContent = resume ? "Continue Custom" : "Play";
    customButton.disabled = generating || checkingSavedPuzzle || (!resume && !availability?.fresh);
  }

  function syncTopicToggle() {
    const all = topicInputs.every(input => input.checked);
    toggleTopics.textContent = all ? "Unselect all" : "Select all";
    toggleTopics.setAttribute("aria-pressed", String(all));
    if (mode === "custom") renderCustomFilters();
  }
  toggleTopics.addEventListener("click", () => {
    const checked = !topicInputs.every(input => input.checked);
    for (const input of topicInputs) input.checked = checked;
    syncTopicToggle();
  }, listeners);
  customForm.addEventListener("input", syncTopicToggle, listeners);
  syncTopicToggle();
  customForm.addEventListener("submit", event => {
    event.preventDefault();
    const draft = customDraft();
    if (!draft || customButton.disabled) return;
    if (resumesCustom(draft)) {
      const bounds = turn.getBoundingClientRect();
      if (bounds.top < 0 || bounds.bottom > innerHeight) turn.scrollIntoView({ block: "center" });
      turn.focus({ preventScroll: true });
      return;
    }
    practice.custom = draft;
    pickerNotice.textContent = "";
    savePractice(practice);
    startPuzzle("custom");
  }, listeners);
  const unsubscribe = subscribe(kind => {
    if (kind === "profile" || kind === "catalog") render();
  });
  startAttemptClock();
  render();
  renderLibrary();
  loadLibrary().then(() => {
    if (!disposed && embedded && !libraryFailed && !playable()) {
      const playMode = practice.lastMode ?? "adaptive";
      return startPuzzle(playMode, { automatic: true, afterId: practice.lastPuzzleId });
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
