import { bestMoveCharm } from "./best-move-charm.js";
import { createPositionTools } from "../game/position-tools.js";

export const bestMoveButton =
  `<button type="button" data-best-move class="icon-label-button best-move-button" hidden><span class="best-move-charm" aria-hidden="true">${bestMoveCharm}</span><span>Best Move</span></button>`;

const colors = { w: "White", b: "Black" };
const pieces = { Q: "queen", R: "rook", B: "bishop", N: "knight" };

export function createBestMoveControl(button, status, redraw, { staged = false } = {}) {
  let tools;
  let state;
  let variant;
  let recommendation;
  let bestEval;
  let request = 0;
  let move;
  let revealed = false;
  const initialLabel = button.textContent;

  function update(position, mode, reviewedBest, evaluation) {
    bestEval = evaluation;
    if (state === position && variant === mode) {
      recommendation = reviewedBest;
      return;
    }
    request++;
    if (button.hasAttribute("aria-busy")) {
      tools?.close();
      tools = undefined;
    }
    state = position;
    variant = mode;
    recommendation = reviewedBest;
    move = undefined;
    revealed = false;
    if (staged) button.textContent = initialLabel;
    button.hidden = !position;
    button.disabled = false;
    button.removeAttribute("aria-busy");
    status.textContent = "";
  }

  async function show() {
    if (!state || button.disabled) return;
    if (staged && move) {
      revealed = true;
      button.disabled = true;
      status.textContent = "";
      redraw();
      return;
    }
    const current = ++request;
    button.disabled = true;
    button.setAttribute("aria-busy", "true");
    status.textContent = "Finding the best move…";
    try {
      const response = recommendation ? { move: recommendation } :
        await (tools ??= createPositionTools()).run("bestMove", { variant, state });
      if (current !== request) return;
      if (response?.move) {
        const resolver = tools ??= createPositionTools();
        const payload = {
          state, move: response.move, deep: true, recommended: true,
          mate: bestEval?.kind === "mate" && bestEval.side === state.turn ? bestEval.moves : undefined
        };
        const dialogue = await resolver.run("moveReason", { state, move: response.move }).catch(() => undefined);
        if (current !== request) return;
        move = { ...response.move, dialogue };
        if (staged) button.textContent = "Show Destination";
        status.textContent = staged ? "Move the highlighted piece." : "";
        redraw();
        const advice = await resolver.run("moveReason", payload).catch(() => undefined);
        if (current !== request) return;
        if (advice?.reason || (!dialogue && advice)) move = { ...response.move, dialogue: advice };
      }
      const side = colors[state.turn];
      status.textContent = move
        ? staged ? "Move the highlighted piece." : `${side}’s best move: ${move.from} → ${move.to}${move.promotion ? `, promote to ${pieces[move.promotion]}` : ""}`
        : `No move is available for ${side} in this position.`;
      if (staged && move) button.textContent = "Show Destination";
      redraw();
    } catch {
      if (current === request) status.textContent = "Best move unavailable. Try again.";
    } finally {
      if (current === request) {
        button.disabled = false;
        button.removeAttribute("aria-busy");
      }
    }
  }

  button.addEventListener("click", show);
  return {
    update,
    get move() { return !staged || revealed ? move : undefined; },
    get origin() { return staged && !revealed ? move?.from : undefined; },
    close() {
      update(undefined, undefined);
      tools?.close();
      tools = undefined;
    }
  };
}
