const files = "abcdefgh";
const squareAt = (file, rank) => files[file] && rank >= 1 && rank <= 8 ? files[file] + rank : undefined;

export const movementLessons = [
  { type: "R", name: "Rook", description: "A rook moves any number of squares along a file or rank. It captures by landing on the target square and cannot jump over anything in its path.", exercises: [
    { title: "Straight ahead", start: "a1", apples: ["a5"], limit: 1, instruction: "Move up the a-file to collect the apple." },
    { title: "Make a turn", start: "a1", apples: ["a4", "e4"], limit: 2, instruction: "Go up, then across the rank to collect both apples." },
    { title: "Change direction", start: "h1", apples: ["h6", "c6", "c2"], limit: 3, instruction: "Collect all three apples by changing direction after each capture." }
  ] },
  { type: "B", name: "Bishop", description: "A bishop moves and captures diagonally. It stays on its starting square color and cannot jump over anything in its path.", exercises: [
    { title: "Follow a diagonal", start: "c1", apples: ["f4"], limit: 1, instruction: "Follow the diagonal to collect the apple." },
    { title: "Turn at an apple", start: "c1", apples: ["f4", "d6"], limit: 2, instruction: "Take the first apple, then follow a different diagonal." },
    { title: "Find a route", start: "a1", apples: ["g5"], limit: 2, instruction: "Find a turning square that puts the apple on your next diagonal." }
  ] },
  { type: "N", name: "Knight", description: "A knight moves two squares in one direction and one square sideways. It can jump over pieces and captures only on the square where it lands.", exercises: [
    { title: "Make an L", start: "b1", apples: ["c3"], limit: 1, instruction: "Move two squares up and one to the right." },
    { title: "Turn the L", start: "b1", apples: ["c3", "e4"], limit: 2, instruction: "Collect both apples. The second jump goes farther sideways than up." },
    { title: "Two jumps", start: "b1", apples: ["e4"], limit: 2, instruction: "Find a landing square that puts the apple one knight jump away." }
  ] },
  { type: "Q", name: "Queen", description: "A queen moves and captures along ranks, files, and diagonals. It can go any distance in one direction when the path is clear.", exercises: [
    { title: "Go across", start: "d1", apples: ["h1"], limit: 1, instruction: "Move along the first rank to collect the apple." },
    { title: "Straight then diagonal", start: "a1", apples: ["a4", "d7"], limit: 2, instruction: "Collect both apples by using a straight move and a diagonal move." },
    { title: "Use all three directions", start: "a1", apples: ["a4", "d7", "h7"], limit: 3, instruction: "Use a file, a diagonal, and a rank to collect all three." }
  ] },
  { type: "K", name: "King", description: "A king moves and captures one square in any direction. In a real game it cannot move into check or next to the other king. Castling is a separate move with a rook.", exercises: [
    { title: "One square", start: "e1", apples: ["e2"], limit: 1, instruction: "Move one square forward to collect the apple." },
    { title: "A diagonal step", start: "e1", apples: ["f2", "g2"], limit: 2, instruction: "Step diagonally to the first apple, then sideways to the next." },
    { title: "Take the shortcut", start: "a1", apples: ["c3"], limit: 2, instruction: "Use diagonal steps to reach the apple in two moves." },
    { title: "Walk around the edge", start: "a1", apples: ["a2", "a3", "b4"], limit: 3, instruction: "Collect all three apples without moving more than one square at a time." }
  ] },
  { type: "P", name: "Pawn", description: "A pawn moves straight forward into empty squares and captures one square diagonally forward. On its first move it can go two squares if both are clear. It never moves backward.", exercises: [
    { title: "Step forward", start: "e3", apples: ["f5"], limit: 2, instruction: "Step to e4, then take the apple diagonally." },
    { title: "Start with two squares", start: "d2", apples: ["e5"], limit: 2, instruction: "Take two steps in one move from d2 to d4, then capture." },
    { title: "Capture to both sides", start: "d3", apples: ["c4", "d5"], limit: 2, instruction: "Capture diagonally left, then diagonally right." },
    { title: "Move as Black", start: "e7", color: "b", apples: ["d4"], limit: 2, instruction: "Black moves toward rank 1. Move two squares, then capture diagonally." },
    { title: "Capture en passant", start: "e5", apples: ["d5"], passing: "d6", limit: 1, instruction: "The apple marks a pawn that just moved from d7 to d5. Capture it now by moving to d6, the square it passed." },
    { title: "Promote and keep moving", start: "a7", apples: ["c6"], instruction: "Move to rank 8, choose any promotion, then use that piece to collect the apple." },
    { title: "Capture to promote", start: "b7", apples: ["c8", "e6"], instruction: "Capture diagonally onto rank 8, choose any promotion, then reach the remaining apple." }
  ] }
];

export function movementTargets(from, type, color, apples, passing) {
  const file = files.indexOf(from[0]);
  const rank = Number(from[1]);
  const occupied = new Set(apples);
  if (type === "P") {
    const advance = color === "b" ? -1 : 1;
    const next = rank + advance;
    const single = squareAt(file, next);
    const moves = [];
    if (single && !occupied.has(single)) {
      moves.push({ to: single, promotion: next === 1 || next === 8 });
      if (rank === (color === "b" ? 7 : 2)) {
        const double = squareAt(file, rank + 2 * advance);
        if (!occupied.has(double)) moves.push({ to: double });
      }
    }
    for (const offset of [-1, 1]) {
      const to = squareAt(file + offset, next);
      if (to && occupied.has(to)) moves.push({ to, capture: to, promotion: next === 1 || next === 8 });
      else if (to && to === passing && occupied.has(squareAt(file + offset, rank))) {
        moves.push({ to, capture: squareAt(file + offset, rank) });
      }
    }
    return moves;
  }

  const moves = [];
  for (let x = 0; x < 8; x++) for (let y = 1; y <= 8; y++) {
    const dx = x - file, dy = y - rank;
    const distance = Math.max(Math.abs(dx), Math.abs(dy));
    if (!distance) continue;
    const straight = !dx || !dy;
    const diagonal = Math.abs(dx) === Math.abs(dy);
    const allowed = ({
      R: straight, B: diagonal, Q: straight || diagonal,
      K: distance === 1, N: Math.abs(dx * dy) === 2
    })[type];
    if (!allowed) continue;
    if (type !== "N") {
      let blocked = false;
      for (let step = 1; step < distance; step++) {
        if (occupied.has(squareAt(file + step * Math.sign(dx), rank + step * Math.sign(dy)))) {
          blocked = true;
          break;
        }
      }
      if (blocked) continue;
    }
    const to = squareAt(x, y);
    moves.push({ to, capture: occupied.has(to) ? to : undefined });
  }
  return moves;
}
