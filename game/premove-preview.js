const homes = { w: ["e1", "a1", "h1"], b: ["e8", "a8", "h8"] };
const pawnEnd = { w: 8, b: 1 };
const point = square => [square.charCodeAt(0), Number(square.slice(1))];
const squareAt = (file, rank) => String.fromCharCode(file) + rank;

const pawnStart = { w: 2, b: 7 };

const onBoard = square => /^[a-h][1-8]$/.test(square ?? "");

export function premoveIntent(board, from, to, side) {
  const piece = board[from];
  if (!homes[side] || from === to || piece?.[0] !== side || !onBoard(from) || !onBoard(to)) return;
  const move = { from, to, piece };
  const target = board[to];
  if (target?.[0] === side) move.requiresCapture = true;
  const [x, y] = point(from);
  const [tx, ty] = point(to);
  const dx = tx - x;
  const dy = ty - y;
  const sx = Math.sign(dx);
  const sy = Math.sign(dy);
  const ax = Math.abs(dx);
  const ay = Math.abs(dy);
  const type = piece[1];
  function clearLine(end) {
    for (let fx = x + sx, fy = y + sy; squareAt(fx, fy) !== end; fx += sx, fy += sy) {
      const square = squareAt(fx, fy);
      if (!onBoard(square) || board[square]) return false;
    }
    return true;
  }

  if (type === "P") {
    const distance = dy * (side === "b" ? -1 : 1);
    const diagonal = ax === 1 && distance === 1;
    // The opponent can occupy the diagonal or enable en passant before execution.
    if (!diagonal && (ax !== 0 || target || (distance !== 1 &&
        !(distance === 2 && y === pawnStart[side] && clearLine(to))))) return;
    if (ty === pawnEnd[side]) move.needsPromotion = true;
    return move;
  }
  if (type === "N") return ax * ay === 2 ? move : undefined;
  if (type === "K") {
    if (Math.max(ax, ay) === 1) return move;
    const [king, low, high] = homes[side];
    if (from !== king || target || dy !== 0 || ax !== 2) return;
    const rook = sx + sy < 0 ? low : high;
    if (board[rook] !== side + "R" || !clearLine(rook)) return;
    return { ...move, rookFrom: rook, rookTo: squareAt(x + sx, y + sy) };
  }
  const straight = !dx || !dy;
  const diagonal = ax === ay;
  // Sliding intentions are allowed through blockers. The actual move still has to be legal on its turn.
  if (((type === "Q" && (straight || diagonal)) || (type === "R" && straight) ||
      (type === "B" && diagonal))) return move;
}

// The resulting board is only for display and entering intentions.
export function projectPremoves(realBoard, moves) {
  const board = { ...realBoard };
  const destinations = new Set();
  const trail = new Map();
  function land(square, step) {
    const visits = trail.get(square) ?? [];
    visits.push(step);
    trail.set(square, visits);
    destinations.add(square);
  }
  for (const [index, move] of moves.entries()) {
    if (board[move.from] !== move.piece || (move.rookFrom && board[move.rookFrom] !== move.piece[0] + "R")) break;
    delete board[move.from];
    destinations.delete(move.from);
    board[move.to] = move.promotion ? move.piece[0] + move.promotion : move.piece;
    land(move.to, index + 1);
    if (move.rookFrom) {
      const rook = board[move.rookFrom];
      delete board[move.rookFrom];
      destinations.delete(move.rookFrom);
      board[move.rookTo] = rook;
      land(move.rookTo, index + 1);
    }
  }
  return { board, destinations, trail };
}
