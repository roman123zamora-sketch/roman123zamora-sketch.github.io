const homes = {
  w: ["e1", "a1", "h1"], b: ["e8", "a8", "h8"],
  R: ["h1", "d1", "k1"], B: ["a8", "a4", "a11"],
  Y: ["g14", "d14", "k14"], G: ["n7", "n4", "n11"]
};
const pawnEnd = { w: 8, b: 1, R: 8, B: 8, Y: 7, G: 7 };
const point = square => [square.charCodeAt(0), Number(square.slice(1))];
const squareAt = (file, rank) => String.fromCharCode(file) + rank;

const pawnStart = { w: 2, b: 7, R: 2, B: 2, Y: 13, G: 13 };

function onBoard(square, four) {
  if (!/^[a-n](?:[1-9]|1[0-4])$/.test(square ?? "")) return false;
  const [file, rank] = point(square);
  const column = file - 96;
  return four ? (column >= 4 && column <= 11) || (rank >= 4 && rank <= 11) :
    column <= 8 && rank <= 8;
}

export function premoveIntent(board, from, to, side) {
  const piece = board[from];
  const four = side !== "w" && side !== "b";
  if (from === to || piece?.[0] !== side || !onBoard(from, four) || !onBoard(to, four)) return;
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
  const vertical = side !== "B" && side !== "G";
  const type = piece[1];
  function clearLine(end) {
    for (let fx = x + sx, fy = y + sy; squareAt(fx, fy) !== end; fx += sx, fy += sy) {
      const square = squareAt(fx, fy);
      if (!onBoard(square, four) || board[square]) return false;
    }
    return true;
  }

  if (type === "P") {
    const distance = (vertical ? dy : dx) * (["b", "Y", "G"].includes(side) ? -1 : 1);
    const sideStep = vertical ? ax : ay;
    const axis = vertical ? y : x - 96;
    if (sideStep === 1 && distance === 1) {
      // The opponent can move onto the target, or enable en passant.
      if (!target && four) move.requiresCapture = true;
    } else if (sideStep !== 0 || target || (distance !== 1 &&
        !(distance === 2 && axis === pawnStart[side] && clearLine(to)))) return;
    if ((vertical ? ty : tx - 96) === pawnEnd[side]) move.needsPromotion = true;
    return move;
  }
  if (type === "N") return ax * ay === 2 ? move : undefined;
  if (type === "K") {
    if (Math.max(ax, ay) === 1) return move;
    const [king, low, high] = homes[side];
    if (from !== king || target || !(vertical ? dy === 0 && ax === 2 : dx === 0 && ay === 2)) return;
    const rook = sx + sy < 0 ? low : high;
    if (board[rook] !== side + "R" || !clearLine(rook)) return;
    return { ...move, rookFrom: rook, rookTo: squareAt(x + sx, y + sy) };
  }
  const straight = !dx || !dy;
  const diagonal = ax === ay;
  if (((type === "Q" && (straight || diagonal)) || (type === "R" && straight) ||
      (type === "B" && diagonal)) && clearLine(to)) return move;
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
