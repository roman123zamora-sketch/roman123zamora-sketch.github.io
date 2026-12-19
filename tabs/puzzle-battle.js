import { requestPuzzleBattle } from "../game/session.js";
import { bindBoardDrag } from "../game/board-drag.js";
import { bindBoardAnnotations } from "../ui/board-annotations.js";
import { getTheme } from "../ui/board-themes.js";
import { board } from "../ui/chessboard.js";
import { createChessPiece, showPromotionChoices } from "../ui/chess-pieces.js";

const timeLabel = seconds => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

export default function puzzleBattle(content) {
  content.innerHTML = `<div class="match board-layout puzzle-battle">
    <section class="board-stage board-area">
      <p class="board-turn-label" data-battle-board-label></p>
      <div class="board-and-eval">
        <div class="board-slot" data-battle-board></div>
        <div class="battle-pointer" aria-hidden="true" hidden></div>
      </div>
    </section>
    <aside class="panel puzzle-library-panel">
      <h1>Puzzle Battle</h1>
      <a href="#chess/puzzles">Back to puzzles</a>
      <p class="help" data-battle-notice role="status"></p>
      <form data-battle-create>
        <label>Players <input name="seats" type="number" min="2" max="6" value="2" required></label>
        <label>Fails <input name="fails" type="number" min="1" max="20" value="3" required></label>
        <label>Time limit <select name="seconds">${Array.from({ length: 20 }, (_, index) => (index + 1) * 30).map(seconds =>
          `<option value="${seconds}"${seconds === 180 ? " selected" : ""}>${timeLabel(seconds)}</option>`).join("")}</select></label>
        <label><input name="group" type="checkbox"> Group Pacing</label>
        <button type="submit" class="primary">Create battle</button>
      </form>
      <section data-battle-lobby hidden>
        <label>Invite link <input data-invite-link readonly></label>
        <button data-copy type="button">Copy link</button>
        <p class="help" data-lobby-count></p>
        <button data-vote type="button" class="primary">Vote to Start Game</button>
      </section>
      <p data-battle-clock role="timer" hidden></p>
      <div data-battle-players></div>
      <button type="button" data-battle-leave hidden>Leave battle</button>
    </aside>
    <dialog class="promotion-dialog" aria-labelledby="battle-promotion-title"><form method="dialog">
      <h2 id="battle-promotion-title">Promote pawn</h2><div class="action-row">
        <button value="Q">Queen</button><button value="R">Rook</button>
        <button value="B">Bishop</button><button value="N">Knight</button><button value="">Cancel</button>
      </div>
    </form></dialog>
  </div>`;

  const find = selector => content.querySelector(selector);
  const slot = find("[data-battle-board]");
  const pointerGhost = find(".battle-pointer");
  const info = find("[data-battle-board-label]");
  const notice = find("[data-battle-notice]");
  const playersList = find("[data-battle-players]");
  const promotion = find("dialog");
  const createForm = find("[data-battle-create]");
  const createButton = createForm.querySelector("button[type=submit]");
  const controller = new AbortController();
  const options = { signal: controller.signal };
  const annotations = bindBoardAnnotations(slot);
  let state;
  let selected;
  let viewed;
  let pointer;
  let promoting;
  let timer;
  let busy = false;
  let queued;
  let drawn;
  let lastRoster;
  let matchCode = location.hash.match(/^#chess\/battle\/([a-f0-9]{18})$/)?.[1];
  const hasLegal = () => Object.values(state?.legal ?? {});
  const drag = bindBoardDrag(slot, {
    begin: () => {},
    end: () => {},
    drop(move) { return tryMove(move.from, move.to); },
    captureIntent: () => state?.round
  });

  function drawBoard() {
    const current = state?.board;
    const legal = hasLegal();
    const spectator = state && state.viewing !== state.self;
    const frame = board(getTheme(), false, {
      frame: slot.firstElementChild, state: current, side: state?.side ?? current?.turn,
      selected: spectator ? null : selected,
      targets: legal.filter(move => move.from === selected),
      draggable: new Set(legal.map(move => move.from)),
      select: legal.length ? address => {
        if (selected && tryMove(selected, address)) return;
        selected = legal.some(move => move.from === address) ? address : null;
        drawBoard();
      } : undefined
    });
    if (frame !== slot.firstElementChild) slot.replaceChildren(frame);
    for (const square of slot.querySelectorAll("[data-spectator-drag]")) square.removeAttribute("data-spectator-drag");
    if (spectator) {
      annotations.show(state.annotations);
      const hand = state.pointer;
      pointerGhost.hidden = !hand;
      if (hand) {
        const area = slot.querySelector(".board").getBoundingClientRect();
        const group = slot.parentElement.getBoundingClientRect();
        pointerGhost.style.left = `${area.left - group.left + hand.x * area.width}px`;
        pointerGhost.style.top = `${area.top - group.top + hand.y * area.height}px`;
        pointerGhost.classList.toggle("pressed", hand.pressed);
        const piece = hand.from && current.board[hand.from];
        if (piece !== pointerGhost.dataset.piece) {
          pointerGhost.dataset.piece = piece ?? "";
          pointerGhost.replaceChildren(...(piece ? [createChessPiece(piece[1], piece[0] === "w" ? "white" : "black")] : []));
        }
        if (piece) slot.querySelector(`[data-square="${hand.from}"]`)?.setAttribute("data-spectator-drag", "");
      }
    } else {
      pointerGhost.hidden = true;
    }
  }

  function tryMove(from, to) {
    if (promoting || queued) return false;
    const choices = hasLegal().filter(move => move.from === from && move.to === to);
    if (!choices.length) return false;
    if (choices.some(move => move.promotion)) {
      promoting = { from, to, round: state.round, step: state.step };
      showPromotionChoices(promotion, state.board.turn);
      promotion.showModal();
    } else submitMove({ from, to });
    return true;
  }

  function submitMove(move) {
    selected = null;
    send({ command: "move", move, round: state.round, step: state.step });
  }

  promotion.addEventListener("close", () => {
    const attempt = promoting;
    promoting = undefined;
    if (attempt && state.round === attempt.round && state.step === attempt.step && /^[QRBN]$/.test(promotion.returnValue)) {
      submitMove({ from: attempt.from, to: attempt.to, promotion: promotion.returnValue });
    }
  }, options);

  function drawRoster() {
    const self = state.players.find(player => player.id === state.self);
    const canWatch = state.state === "playing" && (self.waiting || self.eliminated);
    const key = JSON.stringify([state.players, canWatch, viewed, state.winner]);
    if (key === lastRoster) return;
    lastRoster = key;
    playersList.replaceChildren();
    for (const player of state.players) {
      const panel = document.createElement("section");
      panel.className = "battle-player";
      const name = document.createElement(canWatch && !player.waiting && !player.eliminated && player.id !== state.self ? "button" : "strong");
      name.className = "battle-player-name";
      name.append(createChessPiece(player.avatar[1], player.avatar[0] === "w" ? "white" : "black"),
        document.createTextNode(player.name + (player.id === state.self ? " (you)" : "")));
      if (name instanceof HTMLButtonElement) {
        name.type = "button";
        name.setAttribute("aria-label", `Spectate ${player.name}`);
        name.setAttribute("aria-pressed", String(viewed === player.id));
        name.onclick = () => { viewed = player.id; send({ command: "poll" }); };
      }
      panel.append(name);
      if (state.state !== "playing" || player.eliminated || player.waiting) {
        const status = document.createElement("small");
        status.textContent = state.winner.includes(player.id) ? "Winner"
          : player.eliminated ? "Eliminated" : player.waiting ? "Waiting" : player.voted ? "Voted" : "";
        panel.append(status);
      }
      if (state.state !== "lobby") {
        const grid = document.createElement("div");
        grid.className = "battle-results";
        const count = Math.max(10, Math.ceil((player.results.length + Number(!player.eliminated && !player.waiting && state.state === "playing")) / 10) * 10);
        for (let index = 0; index < count; index++) {
          const cell = document.createElement("span");
          const result = player.results[index];
          if (result !== undefined) {
            cell.dataset.result = result ? "pass" : "fail";
            cell.textContent = result ? "✓" : "×";
          }
          cell.setAttribute("aria-label", `Puzzle ${index + 1}: ${result === undefined ? "pending" : result ? "solved" : "failed"}`);
          grid.append(cell);
        }
        panel.append(grid);
      }
      playersList.append(panel);
    }
  }

  function render() {
    if (!state) { drawBoard(); return; }
    createForm.hidden = true;
    const lobby = state.state === "lobby" || state.state === "starting";
    find("[data-battle-lobby]").hidden = !lobby;
    find("[data-battle-leave]").hidden = false;
    if (lobby) {
      const link = new URL(location.href);
      link.hash = `chess/battle/${state.code}`;
      find("[data-invite-link]").value = link.href;
      find("[data-lobby-count]").textContent = `${state.players.length}/${state.settings.seats} players`;
      find("[data-vote]").disabled = state.players.find(player => player.id === state.self).voted;
    }
    const clock = find("[data-battle-clock]");
    clock.hidden = lobby || !state.deadline;
    if (state.deadline) clock.textContent = timeLabel(Math.max(0, Math.ceil((state.deadline - state.now) / 1000)));
    const spectator = state.viewing !== state.self;
    const nextDrawing = `${state.viewing}/${state.round}/${state.step}/${Boolean(state.board)}/${hasLegal().length}`;
    if (drawn !== nextDrawing) {
      drawn = nextDrawing;
      selected = null;
      drag.cancel();
      annotations.clear();
    }
    info.textContent = state.board ? `Puzzle ${state.round + 1} · ${state.difficulty} Elo` : "";
    notice.textContent = state.notice || (lobby ? "Share the link and vote when everyone is ready."
      : state.state === "finished" ? "Battle complete."
      : spectator ? `Watching ${state.players.find(player => player.id === state.viewing).name}`
      : state.players.find(player => player.id === state.self).eliminated ? "Eliminated. Select a player to watch."
      : state.players.find(player => player.id === state.self).waiting ? "Waiting for the group. Select a player to watch." : "");
    drawRoster();
    drawBoard();
  }

  async function send(command) {
    if (controller.signal.aborted) return;
    if (busy) {
      if (!["poll", "create"].includes(command.command)) queued = command;
      return;
    }
    clearTimeout(timer);
    busy = true;
    const creating = command.command === "create";
    if (creating) {
      createButton.disabled = true;
      createButton.setAttribute("aria-busy", "true");
      notice.textContent = "Creating battle…";
    }
    try {
      const response = await requestPuzzleBattle({ code: matchCode, viewed, ...command }, controller.signal);
      if (controller.signal.aborted) return;
      if (command.command === "leave") { location.hash = "#chess/puzzles"; return; }
      state = response;
      const self = state.players.find(member => member.id === state.self);
      if (!self.waiting && !self.eliminated) viewed = undefined;
      matchCode = state.code;
      if (command.command === "create") history.replaceState(history.state, "", `#chess/battle/${matchCode}`);
      render();
    } catch (error) {
      if (!controller.signal.aborted) notice.textContent = error.message;
    } finally {
      busy = false;
      if (creating) {
        createButton.disabled = false;
        createButton.removeAttribute("aria-busy");
      }
      if (queued && !controller.signal.aborted) {
        const next = queued;
        queued = undefined;
        send(next);
      } else if (!controller.signal.aborted && state && state.state !== "finished" && command.command !== "leave") {
        timer = setTimeout(() => send({ command: "poll", round: state.round, step: state.step,
          pointer, annotations: state.viewing === state.self ? annotations.snapshot() : undefined }), 280);
      }
    }
  }

  createForm.elements.group.addEventListener("change", () => {
    createForm.elements.seconds.disabled = createForm.elements.group.checked;
  }, options);
  createForm.addEventListener("submit", event => {
    event.preventDefault();
    const fields = createForm.elements;
    send({ command: "create", settings: { seats: Number(fields.seats.value),
      fails: Number(fields.fails.value), seconds: Number(fields.seconds.value), group: fields.group.checked } });
  }, options);
  find("[data-vote]").addEventListener("click", () => send({ command: "vote" }), options);
  find("[data-battle-leave]").addEventListener("click", () => send({ command: "leave" }), options);
  find("[data-copy]").addEventListener("click", async () => {
    const field = find("[data-invite-link]");
    try { await navigator.clipboard.writeText(field.value); notice.textContent = "Invite link copied."; }
    catch { field.select(); }
  }, options);
  window.addEventListener("pointermove", event => {
    const area = slot.querySelector(".board")?.getBoundingClientRect();
    if (!area?.width) return;
    const x = (event.clientX - area.left) / area.width;
    const y = (event.clientY - area.top) / area.height;
    pointer = x >= 0 && x <= 1 && y >= 0 && y <= 1 ? { x, y, pressed: Boolean(event.buttons & 1), from: drag.source } : null;
  }, { ...options, passive: true });
  window.addEventListener("pointerout", event => { if (!event.relatedTarget) pointer = null; }, options);
  for (const type of ["pointerup", "pointercancel", "blur"]) window.addEventListener(type, () => {
    if (pointer) pointer = { x: pointer.x, y: pointer.y, pressed: false };
  }, options);

  render();
  if (matchCode) send({ command: "join" });
  return () => { controller.abort(); clearTimeout(timer); drag.destroy(); annotations.destroy(); };
}
