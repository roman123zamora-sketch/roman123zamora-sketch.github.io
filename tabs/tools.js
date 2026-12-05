import { timeGroups } from "../game/time-controls.js";
import { timeControlPicker } from "../ui/time-control-picker.js";
import { toolIcon } from "../ui/tool-art.js";
import { createPositionTools } from "../game/position-tools.js";
import { parsePgn } from "../game/game-notation.js";
import { bindBoardDrag } from "../game/board-drag.js";
import { action, playHistoryStepSound, playManualStepSound, session, subscribe } from "../game/session.js";
import { bindBoardAnnotations } from "../ui/board-annotations.js";
import { addBoardFlip, bindHistoryWheel } from "../ui/board-controls.js";
import { getTheme } from "../ui/board-themes.js";
import { board } from "../ui/chessboard.js";
import { createChessPiece, pieceName, showPromotionChoices } from "../ui/chess-pieces.js";
import { createEvaluationBar } from "../ui/evaluation-bar.js";
import { createMoveClassification, describeGrade } from "../ui/move-classification.js";
import { drawMoveList } from "../ui/move-history.js";
import { currentAvatar, playerAvatar } from "../ui/player-avatar.js";
import { renderMatch } from "../ui/match-view.js";
import { createBestMoveControl } from "../ui/review-best-move.js";

const modes = [["analysis", "Analysis"], ["editor", "Board Editor"],
  ["import", "Import Game"], ["custom", "Custom Game"]];
const trash = '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M4 6h16M9 6V3h6v3m3 0-1 15H7L6 6m4 4v7m4-7v7"/></svg>';
const captureValues = { P: 1, N: 3, B: 3, R: 5, Q: 9 };
const sideName = side => side === "b" ? "Black" : "White";
const defaultContext = { variant: "chess", side: "w" };
const customFeatures = [
  ["eval", "Evaluation bar"], ["grades", "Move classifications"],
  ["undo", "Request to undo"], ["reset", "Request to reset the game"],
  ["hide", "Request to hide the evaluation bar"], ["hideGrades", "Request to hide move classifications"]
];
let customDraft;

export default function tools(content, { self = false, guided = false, control = "3 | 0" } = {}) {
  if (!self && location.hash === "#tools/custom") {
    return renderMatch(content, { title: "Custom Game", custom: true });
  }
  let mode = self ? "self" : "analysis";
  const title = self ? (guided ? "Guided Play Yourself" : "Play Yourself") : "Tools";
  content.innerHTML = `
    <div class="board-layout match chess-workbench">
      <aside class="panel setup"><h1>${title}</h1>
        ${self ? '<button type="button" data-leave>← Back</button>' :
      `<div class="time-category-grid tools-mode-grid">${modes.map(([key, name]) => `
        <button type="button" class="time-card" data-tool="${key}" aria-pressed="false"><strong>${name}</strong>
        ${toolIcon(key)}</button>`).join("")}</div>`}
        ${guided ? '<div class="guided-self-time" data-time-picker></div><button class="primary" type="button" data-begin disabled>Begin Match</button><label><input type="checkbox" data-eval checked> Show evaluation bar</label><label><input type="checkbox" data-badges checked> Show move classifications</label>' : ""}
      </aside>
      <section class="board-stage" aria-label="Chessboard workspace">
        <div class="editor-toolbar" data-palette="b" hidden></div>
        <div class="board-and-eval"><div class="bot-eval" hidden aria-label="Engine estimate, in pawns">
          <div class="eval-meter" aria-hidden="true"><div class="eval-white"></div></div><output></output>
        </div><div class="board-slot"></div></div>
        <div class="editor-toolbar" data-palette="w" hidden></div>
      </section>
      <aside class="panel match-info">
        <ul class="players" aria-label="Players"></ul>
        <div class="match-record"><h2>Move history</h2>
          <form data-import hidden><textarea aria-label="Paste PGN Here" placeholder="Paste PGN Here" rows="5" required></textarea>
            <button type="submit" class="primary">Import game</button></form>
          <ol class="move-list inset" aria-label="Move history"></ol>
          <div class="action-row" data-history>
            <button data-step="-1" aria-label="Previous move">←</button><button data-step="1" aria-label="Next move">→</button>
          </div>
          <div class="action-row" data-editor hidden><button data-start>↻ Starting Position</button><button data-clear>${trash} Clear Board</button></div>
          <form class="custom-invite" data-custom hidden>
            <p class="help">Set up an untimed, unrated game. Castling is disabled in custom positions.</p>
            <label>First to move <select name="turn"><option value="w">White</option><option value="b">Black</option></select></label>
            <label>Play as <select name="hostSide"><option value="w">White</option><option value="b">Black</option></select></label>
            <fieldset class="custom-features">
              <legend>Match features</legend>
              ${customFeatures.map(([key, label]) =>
                `<label><input type="checkbox" name="${key}"> ${label}</label>`).join("")}
            </fieldset>
            <button type="submit" class="primary">Create challenge link</button>
          </form>
          <button data-best hidden>Show best move</button>
          <p class="help" data-best-status role="status"></p>
          <p class="help" data-status role="status"></p>
          <p class="help" data-grade role="status"></p>
        </div>
        ${self ? '<button type="button" data-reset>Restart game</button>' : ""}
      </aside>
    </div>
    <dialog class="promotion-dialog" aria-label="Choose a promotion piece"><form method="dialog"><div class="action-row">
      <button value="Q">Queen</button><button value="R">Rook</button><button value="B">Bishop</button>
      <button value="N">Knight</button><button value="">Cancel</button>
    </div></form></dialog>`;
  const $ = selector => content.querySelector(selector);
  const events = new AbortController();
  const worker = createPositionTools();
  const slot = $(".board-slot");
  const dialog = $("dialog");
  const status = $("[data-status]");
  const gradeLabel = $("[data-grade]");
  const boardSide = addBoardFlip(slot, draw);
  const annotations = bindBoardAnnotations(slot);
  const evaluation = createEvaluationBar($(".bot-eval"));
  const bestMove = createBestMoveControl($("[data-best]"), $("[data-best-status]"), draw);
  let [minutes, increment] = control.split("|").map(Number);
  let selectedControl = control;
  let selectedGroup = timeGroups.find(([, options]) => options.includes(control))?.[0];
  let started = !guided;
  const clock = { w: minutes * 60000, b: minutes * 60000 };
  let clockStart, clockSide, flagged;
  let initial, editor, selected, promotion, grade, dragPiece, paletteSelection;
  let importedResult;
  const layouts = { custom: customDraft?.board };
  let creatingInvite = false;
  const playerName = session.account?.username || session.profile?.name || "Guest";
  let frames = [], ply = 0, busy = false, generation = 0;
  const separate = {};
  const classifier = createMoveClassification((result, odds) => {
    grade = result;
    gradeLabel.textContent = describeGrade(result.name, odds);
    draw();
  }, () => { gradeLabel.textContent = "Move grade unavailable."; });

  for (const side of ["w", "b"]) {
    const row = document.createElement("li");
    const label = document.createElement("span");
    label.className = "match-player";
    const name = document.createElement("span");
    name.dataset.name = "";
    if (self) label.append(playerAvatar(currentAvatar()));
    label.append(name);
    const output = document.createElement("output");
    output.className = "clock";
    output.dataset.side = side;
    const captures = document.createElement("span");
    captures.className = "captures";
    row.dataset.player = side;
    row.append(label, output, captures);
    $(".players").append(row);
  }

  function updateClock() {
    const now = performance.now();
    for (const side of ["w", "b"]) {
      const remaining = self ? Math.max(0, clock[side] - (clockSide === side ? now - clockStart : 0)) : null;
      const output = $(`.clock[data-side="${side}"]`);
      if (remaining === null) { output.hidden = true; continue; }
      const seconds = Math.ceil(remaining / 1000);
      output.textContent = Math.floor(seconds / 60) + ":" + String(seconds % 60).padStart(2, "0");
      if (remaining === 0 && clockSide === side && !flagged) {
        flagged = side;
        clockSide = undefined;
        clock[side] = 0;
        status.textContent = sideName(side) + " ran out of time.";
        draw();
      }
    }
  }

  const request = input => worker.run("courseLesson", { opening: true, workbench: true, ...input });
  const editing = () => mode === "editor" || mode === "custom";
  const playable = () => ["analysis", "self"].includes(mode) && started && !busy && !flagged &&
    ply === frames.length - 1 && Boolean(Object.values(frames[ply]?.legal ?? {}).length);
  const moves = () => frames.slice(1).map((frame, index) => ({
    ...frame.move, captured: frame.move.captured ?? frames[index].state.board[frame.move.to] ??
      (frame.move.special === "enpassant" ? (frames[index].state.turn === "w" ? "bP" : "wP") : undefined), color: frames[index].state.turn, san: frame.san, number: frames[index].state.fullmove
  }));
  const positions = () => frames.map(frame => frame.state);
  const badges = () => (mode === "analysis" || mode === "import" || guided) && $("[data-badges]")?.checked !== false;

  function draw() {
    const state = editing() ? { board: editor ?? {}, turn: mode === "custom" ? $("[name=turn]").value : "w" } : frames[ply]?.state;
    if (state && !editing() && ply) state.lastMove = frames[ply].move;
    const orientation = boardSide(self ? (state?.turn ?? "w") : "w");
    const targets = playable() && selected ? Object.values(frames[ply].legal).filter(move => move.from === selected) : [];
    bestMove.update(mode === "import" && frames.length > 1 ? state : undefined, "chess");
    const shown = board(getTheme(), false, { frame: slot.firstElementChild, state: state ?? (mode === "import" ? { board: {} } : undefined),
      side: orientation, selected, targets, grade: badges() ? grade : undefined, bestMove: bestMove.move,
      select: editing() || playable() ? select : undefined,
      canDrag: square => editing() ? Boolean(editor?.[square]) : state?.board[square]?.[0] === state?.turn });
    if (shown !== slot.firstElementChild) slot.replaceChildren(shown);
    const evalOn = (mode === "analysis" || mode === "import" || guided) && $("[data-eval]")?.checked !== false && Boolean(state);
    evaluation.update(evalOn ? defaultContext : undefined, evalOn ? { positions: positions(), ply } : undefined,
      undefined, null, { orientation, outcome: mode === "import" && ply === frames.length - 1
        ? ({ "1-0": "win", "0-1": "loss", "1/2-1/2": "draw" })[importedResult] : undefined });
    const history = moves();
    drawMoveList($(".move-list"), editing() ? [] : history, ply, goto);
    const captured = { w: [], b: [] };
    for (const move of history.slice(0, ply)) if (move.captured) captured[move.color].push(move.captured);
    const points = side => captured[side].reduce((total, piece) => total + (captureValues[piece[1]] ?? 0), 0);
    for (const side of ["w", "b"]) {
      const row = $(`[data-player="${side}"]`);
      const name = self ? playerName + " · " + sideName(side) : sideName(side);
      if (row.querySelector("[data-name]").textContent !== name) row.querySelector("[data-name]").textContent = name;
      row.classList.toggle("turn", state?.turn === side && !flagged && !editing());
      const strip = row.querySelector(".captures");
      strip.replaceChildren(...captured[side].sort((a, b) => captureValues[b[1]] - captureValues[a[1]])
        .map(piece => createChessPiece(piece[1], sideName(piece[0]).toLowerCase())));
      const lead = points(side) - points(side === "w" ? "b" : "w");
      if (lead > 0) {
        const score = document.createElement("span");
        score.className = "capture-score";
        score.textContent = "+" + lead;
        score.title = `${lead} more material points captured`;
        strip.append(score);
      }
    }
    for (const button of content.querySelectorAll("[data-step]")) {
      button.disabled = busy || (button.dataset.step === "-1" ? ply === 0 : ply >= history.length);
    }
    updateClock();
  }

  function classify(sound) {
    grade = undefined;
    gradeLabel.textContent = "";
    if (badges()) classifier.update(positions(), moves(), ply, defaultContext, { sound, live: mode !== "import" });
    else classifier.update([], [], 0, defaultContext);
  }

  function goto(next, sound = true) {
    if (busy || editing()) return;
    const target = Math.max(0, Math.min(frames.length - 1, next));
    if (target === ply) return;
    const previous = ply;
    ply = target;
    selected = undefined;
    if (sound && (!badges() || !target)) playManualStepSound(moves()[target - 1], target < previous);
    classify(sound);
    draw();
  }

  async function apply(move) {
    if (!playable()) return;
    const current = ++generation;
    const playedBy = frames[ply].state.turn;
    const started = performance.now();
    busy = true;
    selected = undefined;
    draw();
    try {
      const next = { from: move.from, to: move.to, promotion: move.promotion };
      const result = await worker.run("workbenchMove", { state: frames[ply].state, move: next });
      if (!result) throw new Error("Illegal move.");
      if (generation !== current || flagged) return;
      frames = [...frames, result];
      ply = frames.length - 1;
      if (self) {
        clock[playedBy] += increment * 1000 - (clockSide === playedBy ? started - clockStart : 0);
        clockSide = Object.values(frames[ply].legal).length ? frames[ply].state.turn : undefined;
        clockStart = performance.now();
      }
      status.textContent = frames[ply].state.status === "checkmate" ? "Checkmate." :
        ["draw", "stalemate"].includes(frames[ply].state.status) ? "Draw." : "";
      playManualStepSound(move, false);
      classify(true);
    } catch {
      if (generation === current) status.textContent = "That move could not be played. Try again.";
    } finally {
      if (generation === current) { busy = false; draw(); }
    }
  }

  function drop(from, to) {
    if (from === to) return false;
    if (editing() && editor?.[from]) {
      editor[to] = editor[from];
      delete editor[from];
      selected = undefined;
      draw();
      return true;
    }
    if (!playable()) return false;
    const candidates = Object.values(frames[ply].legal).filter(move => move.from === from && move.to === to);
    if (!candidates.length) return false;
    if (candidates.some(move => move.promotion)) {
      promotion = candidates;
      showPromotionChoices(dialog, frames[ply].state.turn);
    } else void apply(candidates[0]);
    return true;
  }
  dialog.onclose = () => {
    const move = promotion?.find(option => option.promotion === dialog.returnValue);
    promotion = undefined;
    if (move) void apply(move);
  };

  function select(square) {
    if (editing() && paletteSelection) {
      editor[square] = paletteSelection;
      paletteSelection = undefined;
      draw();
      return;
    }
    if (selected && drop(selected, square)) return;
    selected = (editing() ? editor?.[square] : frames[ply]?.state.board[square]?.[0] === frames[ply]?.state.turn) ? square : undefined;
    draw();
  }
  const drag = bindBoardDrag(slot, {
    begin: square => editing() ? Boolean(editor?.[square]) : playable() && frames[ply].state.board[square]?.[0] === frames[ply].state.turn,
    drop, end() {}
  });
  bindHistoryWheel(slot, direction => !editing() && !busy && (direction < 0 ? ply > 0 : ply < frames.length - 1),
    direction => {
      playHistoryStepSound(moves()[ply + (direction > 0 ? 0 : -1)]);
      goto(ply + direction, false);
    });
  for (const button of content.querySelectorAll("[data-step]")) button.onclick = () => goto(ply + Number(button.dataset.step));

  function clearDrag() { dragPiece?.ghost?.remove(); dragPiece = undefined; }
  for (const palette of content.querySelectorAll("[data-palette]")) {
    const side = palette.dataset.palette;
    for (const type of "KQRBNP") {
      const button = document.createElement("button");
      button.type = "button";
      button.setAttribute("aria-label", sideName(side) + " " + pieceName(type));
      button.append(createChessPiece(type, sideName(side).toLowerCase(), getTheme().id));
      button.onclick = () => { paletteSelection = side + type; selected = undefined; draw(); };
      button.onpointerdown = event => {
        if (event.button !== 0 || !event.isPrimary) return;
        clearDrag();
        event.preventDefault();
        const ghost = button.firstElementChild.cloneNode(true);
        ghost.classList.add("pointer-piece");
        const width = slot.querySelector("[data-square]")?.getBoundingClientRect().width ?? 44;
        ghost.style.inlineSize = ghost.style.blockSize = width + "px";
        document.body.append(ghost);
        dragPiece = { piece: side + type, id: event.pointerId, ghost };
        ghost.style.translate = `calc(${event.clientX}px - 50%) calc(${event.clientY}px - 50%)`;
      };
      palette.append(button);
    }
    const discard = document.createElement("button");
    discard.type = "button";
    discard.dataset.trash = "";
    discard.setAttribute("aria-label", "Delete selected piece");
    discard.innerHTML = trash;
    discard.onclick = () => { if (selected) { delete editor[selected]; selected = undefined; draw(); } };
    palette.append(discard);
  }
  let editorOrigin;
  slot.addEventListener("pointerdown", event => {
    if (!editing() || event.button !== 0) return;
    const square = event.target.closest("[data-square]")?.dataset.square;
    editorOrigin = editor?.[square] ? { square, id: event.pointerId } : undefined;
  }, { signal: events.signal });
  window.addEventListener("pointermove", event => {
    if (event.pointerId === dragPiece?.id) dragPiece.ghost.style.translate =
      `calc(${event.clientX}px - 50%) calc(${event.clientY}px - 50%)`;
  }, { signal: events.signal });
  window.addEventListener("pointerup", event => {
    if (!editing()) return;
    const hit = document.elementFromPoint(event.clientX, event.clientY);
    const square = hit?.closest("[data-square]");
    if (event.pointerId === dragPiece?.id) {
      if (square && slot.contains(square)) {
        editor[square.dataset.square] = dragPiece.piece;
        paletteSelection = undefined;
      } else if (hit?.closest("button")?.closest("[data-palette]") && !hit?.closest("[data-trash]")) {
        paletteSelection = dragPiece.piece;
      }
      clearDrag();
      draw();
    } else if (event.pointerId === editorOrigin?.id && hit?.closest("[data-trash]")) {
      delete editor[editorOrigin.square];
      selected = undefined;
      draw();
    }
    editorOrigin = undefined;
  }, { signal: events.signal });
  window.addEventListener("pointercancel", clearDrag, { signal: events.signal });
  window.addEventListener("blur", clearDrag, { signal: events.signal });
  $("[data-start]").onclick = () => { editor = { ...initial?.state.board }; selected = undefined; draw(); };
  $("[data-clear]").onclick = () => { editor = {}; selected = undefined; draw(); };

  function switchMode(next) {
    generation++;
    if (dialog.open) dialog.close();
    if (editing()) layouts[mode] = editor;
    else if (!self) separate[mode] = { frames, ply };
    mode = next;
    ({ frames = next === "import" || !initial ? [] : [initial], ply = 0 } = self ? {} : separate[next] ?? {});
    if (editing()) editor = layouts[mode] ?? (initial ? { ...initial.state.board } : undefined);
    busy = false;
    selected = paletteSelection = undefined;
    status.textContent = "";
    for (const button of content.querySelectorAll("[data-tool]")) button.setAttribute("aria-pressed", String(button.dataset.tool === mode));
    for (const palette of content.querySelectorAll("[data-palette]")) palette.hidden = !editing();
    $("[data-editor]").hidden = !editing();
    $("[data-custom]").hidden = mode !== "custom";
    $("[data-history]").hidden = editing();
    $("[data-import]").hidden = mode !== "import";
    if (self) {
      clock.w = clock.b = minutes * 60000;
      flagged = undefined;
      clockSide = started && initial ? "w" : undefined;
      clockStart = performance.now();
    }
    classify(false);
    draw();
  }

  $("[data-import]").onsubmit = async event => {
    event.preventDefault();
    const current = ++generation;
    const submit = event.submitter;
    if (submit) submit.disabled = true;
    busy = true;
    status.textContent = "Reading game…";
    try {
      const { setup, line: notation, result: importedOutcome } = parsePgn(event.target.querySelector("textarea").value);
      const result = await request({ ...setup, line: notation });
      if (current !== generation) return;
      frames = Object.values(result.frames);
      importedResult = importedOutcome;
      ply = 0;
      status.textContent = "";
      classify(false);
    } catch (error) {
      if (current === generation) status.textContent = error.message;
    } finally {
      if (submit) submit.disabled = false;
      if (current === generation) { busy = false; draw(); }
    }
  };
  const inviteForm = $("[data-custom]");
  inviteForm.elements.turn.value = customDraft?.turn ?? "w";
  inviteForm.elements.hostSide.value = customDraft?.hostSide ?? "w";
  const readFeatures = () => Object.fromEntries(customFeatures.map(([key]) => [key, inviteForm.elements[key].checked]));
  for (const [key] of customFeatures) inviteForm.elements[key].checked = customDraft?.features?.[key] ?? false;
  inviteForm.elements.turn.onchange = draw;
  inviteForm.onsubmit = event => {
    event.preventDefault();
    if (creatingInvite) return;
    if (session.invite?.setup || session.match?.setup && !session.result) { location.hash = "#tools/custom"; return; }
    if (session.invite || (session.match && !session.result) || session.queue) {
      status.textContent = "Leave your current match, challenge, or search before creating a link.";
      return;
    }
    const pieces = Object.values(editor ?? {});
    if (["wK", "bK"].some(king => pieces.filter(piece => piece === king).length !== 1)) {
      status.textContent = "Place exactly one king of each color.";
      return;
    }
    if (!session.network) {
      status.textContent = "Connect to the match server to create a challenge link.";
      return;
    }
    creatingInvite = true;
    inviteForm.querySelector("button").disabled = true;
    status.textContent = "Creating challenge link…";
    action("createCustomInvite", { hostSide: inviteForm.elements.hostSide.value, features: readFeatures(),
      setup: { board: editor ?? {}, turn: inviteForm.elements.turn.value } });
  };
  const unsubscribe = subscribe((kind, data) => {
    if (!creatingInvite || !["error", "reject", "inviteRoom"].includes(kind)) return;
    creatingInvite = false;
    inviteForm.querySelector("button").disabled = false;
    if (kind !== "inviteRoom") status.textContent = data?.reason ?? (typeof data === "string" ? data : "Could not create the challenge.");
  });
  for (const button of content.querySelectorAll("[data-tool]")) button.onclick = () => {
    if (button.dataset.tool === "custom" && (session.invite?.setup || session.match?.setup && !session.result)) {
      location.hash = "#tools/custom";
    } else switchMode(button.dataset.tool);
  };
  if (self) {
    $("[data-reset]").hidden = guided;
    $("[data-reset]").onclick = () => {
      if (guided) started = false;
      switchMode("self");
      if (guided) { drawTimePicker(); $("[data-begin]").focus(); }
    };
    $("[data-leave]").onclick = () => { location.hash = guided ? "#practice" : "#chess"; };
  }
  function drawTimePicker(focus) {
    const picker = $("[data-time-picker]");
    picker.innerHTML = timeControlPicker(selectedGroup, selectedControl, { locked: started });
    const begin = $("[data-begin]");
    begin.hidden = started;
    begin.disabled = !initial;
    $("[data-reset]").hidden = !started;
    if (focus) picker.querySelector(focus)?.focus();
  }

  if (guided) {
    $("[data-time-picker]").onclick = event => {
      const button = event.target.closest("button");
      if (!button || started) return;
      const { timeGroup, time } = button.dataset;
      if (timeGroup) {
        selectedGroup = selectedGroup === timeGroup ? undefined : timeGroup;
        const choices = timeGroups.find(([name]) => name === selectedGroup)?.[1];
        if (choices && !choices.includes(selectedControl)) selectedControl = choices[0];
      } else if (time) selectedControl = time;
      [minutes, increment] = selectedControl.split("|").map(Number);
      clock.w = clock.b = minutes * 60000;
      updateClock();
      drawTimePicker(timeGroup ? `[data-time-group="${timeGroup}"]` : `[data-time="${time}"]`);
    };
    $("[data-begin]").onclick = () => {
      if (!initial || started) return;
      started = true;
      clockSide = "w";
      clockStart = performance.now();
      drawTimePicker();
      draw();
      slot.querySelector('button[data-square="e2"]')?.focus({ preventScroll: true });
    };
    drawTimePicker();
    $("[data-eval]").onchange = draw;
    $("[data-badges]").onchange = () => { classify(false); draw(); };
  }
  const interval = self ? setInterval(updateClock, 100) : null;
  switchMode(mode);
  request({}).then(result => {
    if (events.signal.aborted) return;
    initial = Object.values(result.frames)[0];
    if (self && started) { clockSide = "w"; clockStart = performance.now(); }
    if (guided) drawTimePicker();
    if (editing()) editor ??= { ...initial.state.board };
    else if (mode !== "import" && !frames.length) frames = [initial];
    draw();
  }).catch(() => { if (!events.signal.aborted) status.textContent = "The chess engine could not load."; });

  return () => {
    generation++;
    if (!self) customDraft = { board: mode === "custom" ? editor : layouts.custom,
      turn: inviteForm.elements.turn.value, hostSide: inviteForm.elements.hostSide.value, features: readFeatures() };
    events.abort();
    unsubscribe();
    clearInterval(interval);
    clearDrag();
    drag.destroy();
    annotations.destroy();
    bestMove.close();
    classifier.close();
    evaluation.close();
    worker.close();
  };
}
