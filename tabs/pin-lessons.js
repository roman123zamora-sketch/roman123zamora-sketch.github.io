const move = (from, to) => ({ from, to });
const position = (id, board, instruction, feedback, fields) =>
  ({ id, setup: { board }, instruction, feedback, ...fields });
const relativePin = {f6:"wK",e5:"wB",b8:"bQ",h7:"bK",c7:"bN"};
const play = (id, board, from, to, instruction, feedback) =>
  position(id, board, instruction, feedback, { goal: "land", from, target: to, solution: [move(from, to)] });
export const pinExercises = [
  play("identify-anchor", {a1:"wK",c1:"wR",d5:"bN",d8:"bK"}, "c1","d1",
    "Move your rook onto the d-file to pin Black’s knight to its king.",
    "The knight cannot jump away because it would expose its king to your rook."),
  position("relative-permission", relativePin,
    "Play Black. The bishop pins your knight to the queen. Jump to e8 with check.",
    "The knight can move because its own king is safe. White has to answer the check before taking the queen.",
    { setup: { board: relativePin, turn: "b" },
      black: true, goal: "land", from: "c7", target: "e8", solution: [move("c7","e8")] }),
  position("king-pin", {a1:"wK",c1:"wR",b4:"wB",c8:"bK",d6:"bN",c7:"bP"},
    "Capture the knight that looks defended by a pawn.",
    "The c7-pawn cannot capture on d6 because it would expose its king to your rook.",
    {goal:"safeCapture", solution:[move("b4","d6")]}),
  play("along-the-file", {e1:"wK",e3:"wR",e8:"bR",a8:"bK"}, "e3","e8",
    "Your rook is pinned. Use it to capture the attacker without exposing your king.",
    "The rook stayed on the e-file the whole time and removed the pinning rook."),
  play("move-the-king", {e1:"wK",e2:"wN",e8:"bR",a8:"bK"}, "e1","f1",
    "Move the king to f1 to free the knight.",
    "The king is off the e-file. The knight can now leave the file without exposing check."),
  play("pin-the-knight", {a1:"wK",e2:"wB",c6:"bN",e8:"bK",h7:"bP"}, "e2","b5",
    "Put your bishop on the diagonal through Black’s knight and king.",
    "From b5 the bishop looks through c6 to e8. The knight cannot jump without exposing check."),
  play("guard-the-pinned-piece", {e1:"wK",e2:"wN",h1:"wR",e8:"bR",a8:"bK"}, "h1","h2",
    "Your knight is pinned. Put the rook on the second rank so it can recapture if Black takes.",
    "After ...Rxe2+, the rook on h2 can take back on e2. Adding a defender is another way to deal with a pin."),
  play("trade-the-pinner", {e1:"wK",e2:"wN",g6:"wB",e8:"bR",a8:"bK"}, "g6","e8",
    "Free the knight by using another piece to take the pinning rook.",
    "The bishop removes the rook from e8. The knight no longer shields its king from a rook."),
  play("insert-a-shield", {e1:"wK",e4:"wN",b2:"wB",f4:"wP",e8:"bR",a8:"bK"}, "b2","e5",
    "Use the bishop to block the e-file in front of the knight.",
    "The bishop takes over shielding the king. If Black takes the bishop, the f-pawn can recapture."),
];
