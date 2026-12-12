import { openingDecisions, openingLines } from "./opening-lines.js";

const pieceNames = { P: "pawn", N: "knight", B: "bishop", R: "rook", Q: "queen", K: "king" };
export const moveKey = move => move.from + move.to + (move.promotion ?? "");

export async function buildOpeningTree(tools) {
  const lines = new Map();
  const positions = new Map();
  function position(key) {
    if (!positions.has(key)) positions.set(key, { edges: new Map() });
    return positions.get(key);
  }
  for (const lesson of openingLines) {
    const { frames: data } = await tools.run("courseLesson", { opening: true, line: lesson.edges.map(edge => edge.san),
      guidance: lesson.edges.map(edge => edge.reason.match(/\b[a-h][1-8]\b/g) ?? []) });
    const frames = Object.values(data);
    const edges = lesson.edges.map(({ reason }, index) => {
      const before = frames[index];
      const after = frames[index + 1];
      const { move, san } = after;
      const piece = pieceNames[before.state.board[move.from][1]];
      const attack = new Set(Object.values(after.attacks[move.to] ?? {}));
      const namedSquares = reason.match(/\b[a-h][1-8]\b/g) ?? [];
      const immediate = /attack|pressure|control|defend|support|pin/i.test(reason) && !/currently block/i.test(reason) ?
        namedSquares.filter(square => attack.has(square)) : [];
      const plan = /prepare|future|possible route/i.test(reason) ? namedSquares.filter(square => !immediate.includes(square)) : [];
      const instruction = move.special?.startsWith("castle") ?
        `Move your king to ${move.to} to castle.` :
        `Move your ${piece} to ${move.to}.`;
      return { move, san, piece, reason, instruction, immediate, plan, dialogue: after.dialogue };
    });
    const compiled = { ...lesson, frames, edges };
    lines.set(lesson.id, compiled);
    for (const [index, edge] of edges.entries()) {
      const root = position(frames[index].key);
      const key = moveKey(edge.move);
      if (!root.edges.has(key)) root.edges.set(key, { ...edge, choices: [] });
      root.edges.get(key).choices.push({ id: lesson.id, index });
      const comparison = openingDecisions.get(edges.slice(0, index).map(item => item.san).join(" "));
      if (comparison) root.comparison = comparison;
    }
    for (const [ply, label] of Object.entries(lesson.recognition)) {
      const root = position(frames[ply].key);
      if (!root.recognition || Number(ply) >= root.recognition.ply) root.recognition = { label, ply: Number(ply) };
    }
  }
  return { lines, positions };
}
