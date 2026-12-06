const position = (board, extra = {}) => ({ board: { a1: "wK", h8: "bK", ...board }, ...extra });
const castle = (board = {}, rights = { wK: true, wQ: true }) =>
  ({ board: { e1: "wK", a1: "wR", h1: "wR", e8: "bK", a7: "bP", b7: "bP", g7: "bP", h7: "bP", ...board }, castling: rights });
const move = (from, to) => ({ from, to });

const placements = [
  ["R", ["a3", "h3"], ["a1", "h1"]],
  ["N", ["d2", "e2"], ["b1", "g1"]],
  ["B", ["d2", "e2"], ["c1", "f1"]],
  ["Q", ["d3"], ["d1"]],
  ["K", ["e2"], ["e1"]]
];
const placed = {};
const setupExercises = placements.map(([type, from, to]) => {
  const board = { ...placed };
  const targets = Object.fromEntries(to.map(square => [square, "w" + type]));
  from.forEach((square, i) => {
    board[square] = "w" + type;
    placed[to[i]] = "w" + type;
    placed[to[i][0] + "8"] = "b" + type;
    board[to[i][0] + "8"] = "b" + type;
  });
  return { placement: { board, from, targets },
    instruction: "Use Black’s pieces as a guide. Move the new white pieces onto the apples on rank 1.",
    solution: from.map((square, i) => move(square, to[i])) };
});

export const basicLevels = [
  { id: "fundamentals", title: "Fundamentals", lessons: [
    { id: "capture", title: "Capture", description: "A piece captures by landing on an opponent’s square. Before you take, look for what can take you back.", exercises: [
      { setup: position({ a2: "wR", a5: "bN" }), instruction: "Take the black knight with your rook.", goal: "capture", solution: [move("a2", "a5")] },
      { setup: position({ c3: "wN", d5: "bB", e6: "bP", e2: "bR" }), instruction: "The pawn guards the bishop. Take the undefended piece instead.", goal: "safeCapture", solution: [move("c3", "e2")] },
      { setup: position({ h8: undefined, e8: "bK", d4: "wQ", d7: "bN", c8: "bB", g4: "bR" }), instruction: "Find the capture that wins material. Look past the first piece you can take.", goal: "safeCapture", solution: [move("d4", "g4")] }
    ] },
    { id: "protection", title: "Protection", description: "A defender is a piece that can take back if a friendly piece is captured. You can defend with a pawn, a jumping knight, or a piece along a clear line.", exercises: [
      { setup: position({ h8: undefined, g8: "bK", d4: "wB", c2: "wP", h4: "bR" }), instruction: "Move your pawn so it protects the bishop on d4.", goal: "protect", target: "d4", solution: [move("c2", "c3")] },
      { setup: position({ d5: "wB", b1: "wN", d8: "bR", h7: "bP" }), instruction: "Keep the bishop on d5 and use your knight to defend it. In a real game, you could also move the bishop to safety.", goal: "protect", target: "d5", defenderType: "N", feedback: "If Black takes with …Rxd5, Nxd5 wins a rook for a bishop. Black can also decline the trade.", solution: [move("b1", "c3")] },
      { setup: position({ d4: "wN", a2: "wR", f5: "bP" }), instruction: "Use your rook to guard the knight on d4 from a distance.", goal: "protect", target: "d4", solution: [move("a2", "d2")] },
      { setup: position({ d3: "wP", b1: "wB", d8: "bR", c2: "wN" }), instruction: "Move the piece blocking your own bishop’s line so the bishop protects d3.", goal: "uncover", target: "d3", defender: "b1", solution: [move("c2", "e3")] },
      { setup: { board: { e2: "wK", d4: "wR", d8: "bR", h8: "bK" } }, instruction: "Move the king close enough to guard the rook without entering check.", goal: "protect", target: "d4", solution: [move("e2", "e3")] },
      { setup: position({ h8: undefined, g8: "bK", b2: "wQ", d5: "wN", d8: "bR" }), instruction: "Use the queen to defend the knight on d5.", goal: "protect", target: "d5", solution: [move("b2", "e5")] }
    ] },
    { id: "combat", title: "Combat", description: "Take the marked pieces without leaving yours hanging. Black only replies if it can win material. If that happens, you can retry the position.", exercises: [
      { setup: position({ d4: "wR", d6: "bN", g6: "bP" }), instruction: "Collect the knight and the pawn with your rook.", goal: "combat", captures: ["d6", "g6"], solution: [move("d4", "d6"), move("d6", "g6")] },
      { setup: position({ c3: "wN", d5: "bB", e4: "bP", e2: "bR" }), instruction: "Take the rook and bishop. Find a route that avoids the pawn’s attack.", goal: "combat", captures: ["e2", "d5"], solution: [move("c3", "e2"),move("e2", "c3"),move("c3", "d5")] },
      { setup: position({ a2: "wR", c3: "wB", a6: "bN", e5: "bP" }), instruction: "Use both your rook and bishop. Capture both marked pieces while keeping yours safe.", goal: "combat", captures: ["a6", "e5"], solution: [move("a2", "a6"),move("c3", "e5")] }
    ] },
    { id: "check", title: "Check", description: "A king is in check when an enemy piece attacks its square. A check demands an immediate reply.", exercises: [
      { setup: position({ a2: "wR" }), instruction: "Move your rook to give check along a rank.", goal: "check", solution: [move("a2", "a8")] },
      { setup: position({ f3: "wN", d8: "bR", h8: undefined, g6: "bK" }), instruction: "Jump your knight to give check to the king on g6.", goal: "check", solution: [move("f3", "e5")] },
      { setup: position({ a8: "wR", c8: "wB" }), instruction: "Move the bishop out of the rook’s way to give discovered check.", goal: "check", solution: [move("c8", "d7")] }
    ] },
    { id: "escape-check", title: "Escape Check", description: "Escape check by moving the king, taking the attacker, or blocking the attack. A knight’s check cannot be blocked.", exercises: [
      { setup: { board: { e1: "wK", e8: "bR", h8: "bK" } }, instruction: "Move the king away from the rook’s file.", goal: "king", solution: [move("e1", "d1")] },
      { setup: { board: { e1: "wK", e2: "bR", f3: "wB", h8: "bK" } }, instruction: "Use the bishop to take the checking rook.", goal: "take", target: "e2", solution: [move("f3", "e2")] },
      { setup: { board: { e1: "wK", e8: "bR", b5: "wB", h8: "bK" } }, instruction: "Put the bishop between the rook and king.", goal: "land", target: "e2", solution: [move("b5", "e2")] }
    ] },
    { id: "checkmate", title: "Checkmate", description: "Checkmate ends the game. The king is in check and has no legal move, capture, or block to escape.", exercises: [
      { setup: position({ a2: "wR", f7: "bP", g7: "bP", h7: "bP" }), instruction: "Find mate in one with the rook. The pawns block the king’s escape.", goal: "mate", solution: [move("a2", "a8")] },
      { setup: { board: { f6: "wK", g6: "wQ", h8: "bK" } }, instruction: "Find mate in one by putting the queen next to the king with protection.", goal: "mate", solution: [move("g6", "g7")] },
      { setup: position({ a7: "wR", b2: "wR" }), instruction: "Find a rook move that gives mate while the other rook guards the escape squares.", goal: "mate", solution: [move("b2", "b8")] }
    ] }
  ] },
  { id: "intermediate", title: "Intermediate", lessons: [
    { id: "board-setup", title: "Board Setup", description: "The back rank is rook, knight, bishop, queen, king, bishop, knight, rook. The queen starts on her own color. Pawns go on the rank in front.", exercises: [
      ...setupExercises,
      { setup: {}, spawn: true, goal: "pawn", instruction: "Watch the pawns take their places, then make any legal move with a white pawn.", solution: [move("e2", "e4")] }
    ] },
    { id: "castling", title: "Castling", description: "Move the king two squares toward its rook. Neither piece may have moved, the path must be clear, and the king cannot start in check, cross check, or land in check.", exercises: [
      { setup: { line: ["e4", "e5", "Nf3", "Nc6", "Bc4", "Nf6"] }, goal: "castleK", instruction: "Castle kingside by moving the king to g1.", solution: [move("e1", "g1")] },
      { setup: { line: ["d4", "d5", "Nc3", "Nf6", "Bf4", "e6", "Qd2", "Be7"] }, goal: "castleQ", instruction: "Castle queenside by moving the king to c1.", solution: [move("e1", "c1")] },
      { setup: castle({ e2: "wP", f1: "wB", g1: "wN" }), goal: "castleK", idle: true, instruction: "Black waits. Move the pawn, knight, and bishop out of the way, then castle kingside.", solution: [move("e2", "e3"),move("g1", "f3"),move("f1", "e2"),move("e1", "g1")] },
      { setup: castle({ e7: "bR" }), deny: "g1", instruction: "Try to castle while the rook on e7 gives check.", feedback: "The king cannot castle while in check." },
      { setup: castle({ f8: "bR" }), deny: "g1", instruction: "Try to castle across f1. Look down the f-file first.", feedback: "The rook attacks f1, so the king cannot cross that square." },
      { setup: castle({ g8: "bR", g7: undefined }), deny: "g1", instruction: "Try to castle onto g1.", feedback: "The rook attacks g1, so the king cannot land there." },
      { setup: castle({}, {}), deny: "g1", instruction: "The king has already moved and come back. Try to castle.", feedback: "Moving the king loses castling rights on both sides, even if it returns." },
      { setup: castle({}, { wQ: true }), deny: "g1", instruction: "The h1 rook has already moved and come back. Try to castle toward it.", feedback: "Moving the rook loses castling rights on its side. The other side can still be available." },
      { setup: castle({ f8: "bR", f3: "bP", e2: "wP", g2: "wP" }), goal: "castleK", idle: true, instruction: "Capture on f3 with the e-pawn. The g-pawn defends it and it blocks the rook’s line. Then castle.", solution: [move("e2", "f3"),move("e1", "g1")] },
      { setup: castle({ f8: "bR", f3: "bP", e2: "wP", g2: "wP", g1: "wN", f1: "wB" }), goal: "castleK", idle: true, instruction: "Black waits. Block the rook’s line, clear the king’s path, then castle.", solution: [move("e2", "f3"),move("g1", "h3"),move("f1", "e2"),move("e1", "g1")] }
    ] },
    { id: "en-passant", title: "En Passant", description: "After a pawn moves two squares beside yours, you can capture it as if it had moved only one square. This is available only on the very next move.", exercises: [
      { setup: position({ e5: "wP", d7: "bP" }, { turn: "b", line: [move("d7", "d5")] }), goal: "enpassant", instruction: "Black just moved from d7 to d5. Capture that pawn by landing on d6.", solution: [move("e5", "d6")] },
      { setup: position({ d4: "bP", e2: "wP" }, { line: [move("e2", "e4")] }), goal: "enpassant", black: true, instruction: "Play Black. White just moved from e2 to e4. Capture en passant on e3.", solution: [move("d4", "e3")] },
      { setup: position({ e5: "wP", d7: "bP" }, { turn: "b", line: [move("d7","d5"),move("a1","a2"),move("h8","h7")] }),
        question: { choices: ["Yes", "No"], answer: "No" }, instruction: "White made another move after ...d5. Can White still capture en passant?", feedback: "The chance expired when White moved its king." }
    ] },
    { id: "stalemate", title: "Stalemate", description: "Stalemate is a draw. The player to move has no legal move, and their king is safe from check.", exercises: [
      { setup: { board: { f6: "wK", f7: "wQ", h8: "bK" }, turn: "b" }, question: { choices: ["Checkmate", "Stalemate"], answer: "Stalemate" },
        instruction: "Black has no legal moves. Is this checkmate or stalemate?", feedback: "The king is safe where it stands, so the result is stalemate." },
      { setup: { board: { f6: "wK", g6: "wQ", h8: "bK" } }, goal: "stalemate", instruction: "Move the queen so the black king has no legal moves and is out of check.", solution: [move("g6", "f7")] },
      { setup: { board: { f6: "wK", g7: "wQ", h8: "bK" }, turn: "b" }, question: { choices: ["Checkmate", "Stalemate"], answer: "Checkmate" },
        instruction: "Black has no legal moves again. Is this checkmate or stalemate?", feedback: "The queen attacks the king’s square this time, so it is checkmate." }
    ] }
  ]},
  { id: "advanced", title: "Advanced", lessons: [
    { id: "piece-value", title: "Piece Value", description: "Pawn 1, knight and bishop 3, rook 5, queen 9. Count what each side loses after the recaptures. King safety and mate can matter more than points.", exercises: [
      { setup: position({ h8: undefined, e8: "bK", d4: "wQ", f4: "bN", d6: "bR" }), goal: "trade", gain: 5, instruction: "The queen can capture a knight or a rook. Take the more valuable piece.", solution: [move("d4", "d6")] },
      { setup: position({ d4: "wP", e5: "bB", f6: "bP" }), goal: "trade", gain: 2, instruction: "Win material by trading your pawn. Count what you gain after Black takes back.", solution: [move("d4", "e5")] },
      { setup: position({ c4: "wB", f7: "bR", g8: "bB" }), goal: "trade", gain: 2, instruction: "Trade your bishop for the rook, even though Black can recapture.", solution: [move("c4", "f7")] },
      { setup: position({ h8: undefined, e8: "bK", d4: "wQ", d7: "bR", c8: "bB", g4: "bN" }), goal: "safeCapture", instruction: "The rook is worth more, but its bishop can take your queen. Find the capture that wins material.", solution: [move("d4", "g4")] },
      { setup: position({ d4: "wR", d6: "bR", c7: "bP", c4: "bP" }), goal: "trade", gain: 1, instruction: "A rook trade can be even. Find a capture that gains material here.", solution: [move("d4", "c4")] }
    ] },
    { id: "short-mates", title: "Checkmate in 2–3", description: "Think about the defender’s strongest reply before you give check. Some mates begin with a quiet move that takes away an escape square.", exercises: [
      { setup: { board: { b7:"bP", b6:"bB", a2:"wP", g2:"wK", h7:"bK", f2:"wP", d1:"bQ", f7:"wB", f6:"wQ", d8:"bR", a7:"bP" } },
        mate: 2, instruction: "Find mate in two. Use the queen and bishop to close off the king’s escape.", solution: [move("f6","g6")] },
      { setup: { board: { h6:"wP", d7:"bQ", f7:"bP", f6:"wQ", f8:"bK", d4:"bN", b3:"wB", a3:"wP", a2:"wK", b2:"wP" } },
        mate: 2, instruction: "Find mate in two. The pawn near promotion can force a reply without giving check.", solution: [move("h6","h7")] },
      { setup: { board: { e6:"wB", h8:"bR", d6:"wK", f7:"wP", e7:"wR", d8:"bK", a6:"bB", a3:"wP", a4:"bP" } },
        mate: 3, instruction: "Find mate in three. Use the rook to cut off the king, then look for a final check on the back rank.", solution: [move("e7","a7")] }
    ] }
  ] }
];

export function moveOptions(exercise, mate) {
  return { defend: exercise.target && ["protect", "uncover"].includes(exercise.goal) ? exercise.target : undefined,
    defender: exercise.defender, mate, playout: exercise.playout, combat: exercise.goal === "combat",
    idle: exercise.idle || exercise.goal === "combat", trade: exercise.goal === "trade",
    safeCapture: ["safeCapture", "escapeTempo"].includes(exercise.goal) };
}

export function lessonResult(exercise, before, result) {
  const { move, state } = result;
  if (exercise.mate) return result.forcesMate ? state.status === "checkmate" ? "complete" : "continue" : "retry";
  const achieved = ({
    escapeTempo: move.from === exercise.target && ["check", "checkmate"].includes(state.status) && !result.reply,
    capture: Boolean(move.captured), safeCapture: Boolean(move.captured) && result.gain > 0,
    protect: result.defended && (!exercise.defenderType || before.board[move.from]?.[1] === exercise.defenderType), uncover: result.defended && move.from !== exercise.defender,
    check: ["check", "checkmate"].includes(state.status), king: before.board[move.from]?.[1] === "K",
    take: move.to === exercise.target && Boolean(move.captured), land: move.to === exercise.target,
    mate: state.status === "checkmate", pawn: before.board[move.from] === "wP",
    castleK: move.special === "castleK", castleQ: move.special === "castleQ",
    enpassant: move.special === "enpassant", stalemate: state.status === "stalemate",
    trade: result.gain >= exercise.gain
  })[exercise.goal];
  if (achieved) return "complete";
  return exercise.idle && result.continue ? "continue" : "retry";
}
