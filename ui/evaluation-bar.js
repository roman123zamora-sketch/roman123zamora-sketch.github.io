import { hasLiveCoaching, winningOdds } from "../game/winning-odds.js";
import { createEvaluationCalculator, terminalScore, whiteFill } from "../game/evaluation-calculator.js";

export function createEvaluationBar(element) {
  const meter = element.querySelector(".eval-meter");
  const white = element.querySelector(".eval-white");
  meter.title = "Position scale: −10.0 to +10.0 pawns (−1,000 to +1,000 centipawns). Midpoint: equal.";
  meter.insertAdjacentHTML("beforeend", '<span class="eval-scale-start">+10</span><span class="eval-scale-end">−10</span>');
  const caption = element.querySelector("output");
  caption.innerHTML = '<span class="eval-score" data-side="b"></span><span class="eval-score" data-side="w"></span>';
  const whiteScore = caption.querySelector('[data-side="w"]');
  const blackScore = caption.querySelector('[data-side="b"]');
  const calculator = createEvaluationCalculator();
  let context;
  let frame;
  let terminal;
  let preview = false;
  let oddsContext;

  function display(score, pendingLabel = "Analyzing position") {
    const mate = score?.kind === "mate";
    if (score || pendingLabel === "Evaluation unavailable" || pendingLabel === "Waiting for position") {
      white.style.setProperty("--eval-white-share", whiteFill(score) + "%");
    }
    element.setAttribute("aria-busy", String(!score && pendingLabel === "Analyzing position"));
    const format = value => Math.abs(value) < .5 ? "0.00" :
      (value > 0 ? "+" : "−") + (Math.abs(value) / 100).toFixed(2);
    for (const [side, name, label] of [["w", "White", whiteScore], ["b", "Black", blackScore]]) {
      if (!score) {
        label.textContent = pendingLabel === "Analyzing position" ? "…" : "—";
        label.title = pendingLabel;
      } else if (mate) {
        const wins = score.side === side;
        label.textContent = score.terminal ? (wins ? "Win" : "Lost") : (wins ? "" : "−") + `M${score.moves}`;
        label.title = score.terminal ? `Checkmate. ${wins ? name + " wins" : name + " loses"}.` :
          `${name} evaluation: ${label.textContent}`;
      } else if (score.kind === "result") {
        label.textContent = score.side === side ? "Win" : "Lost";
        label.title = score.side === side ? `${name} won the game` : `${name} lost the game`;
      } else if (score.kind !== "cp") {
        label.textContent = score.kind === "draw" ? "Draw" : "—";
        label.title = score.kind === "draw" ? "Game drawn" : "Game ended";
      } else {
        label.textContent = format(side === "w" ? score.value : -score.value);
        label.title = `${name} evaluation: ${label.textContent} pawns`;
      }
      const odds = winningOdds(score, {
        ...oddsContext, side,
        rating: side === "w" ? oddsContext?.rating : oddsContext?.opponent,
        opponent: side === "w" ? oddsContext?.opponent : oddsContext?.rating
      });
      if (!score?.terminal && Number.isInteger(score?.depth) && score.depth > 0) label.title += ` · Search depth: ${score.depth} half-moves`;
      if (odds) {
        const percent = value => Math.round(value * 100) + "%";
        label.title += ` · Model estimate: win ${percent(odds.win)}, draw ${percent(odds.draw)}, loss ${percent(odds.loss)}.`;
      }
      label.setAttribute("aria-label", label.title);
    }
  }

  return {
    update(match, review, onChange, history = null, { outcome, projected = false, orientation = match?.side, teacherEval = false } = {}) {
      const state = history ? history.state : review?.positions[review.ply] ?? match?.state;
      const eligible = Boolean(match?.variant === "chess" && (!match.guidedChallenge?.hidden || (review && match.setup)) &&
        (review || hasLiveCoaching(match) || (teacherEval && match.mode === "bot") || match.mode === "guidedOnline" || match.setup && match.guidedChallenge?.features?.eval));
      element.hidden = !eligible;
      if (!eligible) {
        if (context !== undefined) calculator.close();
        context = frame = undefined;
        return;
      }

      oddsContext = { rating: match.ratings?.w ?? 1500, opponent: match.ratings?.b ?? 1500,
        pace: match.baseSeconds < 180 ? "bullet" : match.baseSeconds < 600 ? "blitz" : match.baseSeconds ? "rapid" : "classical" };
      // Orientation is presentation state and can change without a new analysis.
      element.toggleAttribute("data-flipped", orientation === "b");
      meter.classList.toggle("white-on-top", orientation === "b");
      const nextContext = match.matchId ?? match;
      if (nextContext !== context) {
        white.style.setProperty("--eval-white-share", "50%");
      }
      const end = terminalScore(state, outcome, match.side);
      const endKey = end ? end.kind + (end.side ?? "") : undefined;
      if (context === nextContext && frame === state && terminal === endKey && preview === projected) return;
      context = nextContext;
      frame = state;
      terminal = endKey;
      preview = projected;
      calculator.cancel();
      if (end) { display(end); return; }
      if (projected) { display(null, "Waiting for confirmed move"); return; }
      if (!state?.analysis) { display(null, "Waiting for position"); return; }

      void calculator.evaluate(state, display, () => display(null, "Evaluation unavailable"),
        review?.ply ? review.positions[review.ply - 1] : undefined, onChange);
    },
    close() {
      calculator.close();
      context = frame = undefined;
    }
  };
}
