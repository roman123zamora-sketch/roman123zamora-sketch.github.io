import { createPositionTools } from "./position-tools.js";

// The display is in pawn units. One pawn equals 100 centipawns.
export const evaluationLimit = 1000;

export function whiteFill(score) {
  if (score?.kind === "mate" || score?.kind === "result") return score.side === "w" ? 100 : 0;
  if (score?.kind !== "cp" || !Number.isFinite(score.value)) return 50;
  return 50 + 50 * Math.max(-1, Math.min(1, score.value / evaluationLimit));
}

export function terminalScore(state, outcome, playerSide) {
  if (state?.status === "checkmate") {
    return { kind: "mate", side: state.turn === "w" ? "b" : "w", terminal: true };
  }
  if (state?.status === "stalemate" || state?.status === "draw" || outcome === "draw") {
    return { kind: "draw", terminal: true };
  }
  if ((outcome === "win" || outcome === "loss") && (playerSide === "w" || playerSide === "b")) {
    return { kind: "result", side: outcome === "win" ? playerSide : playerSide === "w" ? "b" : "w", terminal: true };
  }
  if ((outcome && outcome !== "*") || state?.terminal) return { kind: "ended", terminal: true };
}

const completedEval = score => score?.kind === "cp" && score.depth === 0 ? undefined : score;
const orderedEntries = object => Object.entries(object ?? {}).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0);

function positionKey({ board, turn, halfmove, fullmove, analysis }) {
  return JSON.stringify([
    orderedEntries(board), turn, halfmove ?? 0, fullmove ?? 1, orderedEntries(analysis.castling),
    analysis.ep ?? null, orderedEntries(analysis.positions)
  ]);
}

export function createEvaluationCalculator(createTools = createPositionTools) {
  const cache = new Map();
  const quick = {};
  const deep = {};
  let generation = 0;

  function remember(key, entry) {
    if (!entry.score) return;
    const saved = cache.get(key);
    if (saved?.refined && !entry.refined) return;
    cache.delete(key);
    cache.set(key, entry);
    if (cache.size > 128) cache.delete(cache.keys().next().value);
  }

  async function search(state, key, refine, current) {
    const lane = refine ? deep : quick;
    while (lane.active && current === generation) {
      if (lane.key === key) return lane.job;
      await lane.active;
    }
    if (current !== generation) return;
    const { board, turn, halfmove, fullmove, analysis } = state;
    const worker = lane.tools ??= createTools();
    const job = worker.run(refine ? "analysisDeep" : "analysis",
      { board, turn, halfmove, fullmove, ...analysis });
    const settled = job.catch(() => {});
    Object.assign(lane, { key, job, active: settled });
    try { return await job; }
    catch (error) {
      if (lane.tools === worker) {
        worker.close();
        lane.tools = undefined;
      }
      throw error;
    } finally {
      if (lane.active === settled) lane.active = lane.job = lane.key = undefined;
    }
  }

  return {
    cancel() { generation++; },
    async evaluate(state, publish, onError, previousState, onChange) {
      const current = ++generation;
      const key = positionKey(state);
      let { score, refined } = cache.get(key) ?? {};
      publish(score);
      try {
        if (!score) {
          score = completedEval(await search(state, key, false, current));
          remember(key, { score });
          if (current !== generation) return;
          if (score) publish(score);
        }
        if (!refined && !score?.terminal) {
          const deeper = completedEval(await search(state, key, true, current));
          if (deeper) {
            if (!score || deeper.terminal || (!score.terminal && (deeper.depth ?? 0) >= (score.depth ?? 0))) score = deeper;
            remember(key, { score, refined: !!deeper.terminal || score === deeper && (deeper.depth ?? 0) > 0 });
          }
          if (current !== generation) return;
          if (deeper) publish(score);
        }
        if (current !== generation) return;
        if (!score) { onError(); return; }
        if (previousState?.analysis && onChange) {
          const previousKey = positionKey(previousState);
          const saved = cache.get(previousKey);
          const upgraded = saved?.refined ? undefined : completedEval(await search(previousState, previousKey, true, current));
          const useUpgrade = upgraded && (!saved?.score || upgraded.terminal ||
            (upgraded.depth ?? 0) >= (saved.score.depth ?? 0));
          const previous = useUpgrade ? upgraded : saved?.score;
          if (current !== generation || !previous) return;
          if (useUpgrade) remember(previousKey, { score: previous, refined: !!previous.terminal || previous.depth > 0 });
          onChange(score, previous);
        }
      } catch {
        if (current === generation && !score) onError();
      }
    },
    close() {
      generation++;
      for (const lane of [quick, deep]) {
        lane.tools?.close();
        lane.tools = lane.active = lane.job = lane.key = undefined;
      }
    }
  };
}
