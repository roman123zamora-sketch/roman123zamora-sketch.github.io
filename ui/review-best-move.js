import { createPositionTools } from "../game/position-tools.js";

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
    button.textContent = initialLabel;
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
      if (response.move) {
        const resolver = tools ??= createPositionTools();
        const payload = {
          state, move: response.move, deep: true, recommended: true,
          mate: bestEval?.kind === "mate" && bestEval.side === state.turn ? bestEval.moves : undefined
        };
        const instruction = await resolver.run("moveReason", { ...payload, instructionOnly: true });
        if (current !== request) return;
        if (instruction) {
          move = { ...response.move, dialogue: instruction };
          if (staged) button.textContent = "Show Destination";
          status.textContent = staged ? "Move the highlighted piece." : "";
          redraw();
          const advice = await resolver.run("moveReason", payload);
          if (current !== request) return;
          if (advice) move = { ...response.move, dialogue: advice };
        }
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
