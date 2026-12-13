// Keys match the verified findings produced by game/move-reason.luau.
const dialogue = {
  "move.normal": "Move the {piece} to {square}",
  "move.distinct": "Move the {source} {piece} to {square}",
  "move.capture": "Capture on {square} with the {piece}",
  "move.captureDistinct": "Capture on {square} with the {source} {piece}",
  "move.castleKingside": "Castle kingside",
  "move.castleQueenside": "Castle queenside",
  "move.enPassant": "Capture en passant on {square}",
  "move.promotion": "Move the pawn to {square} and promote to a {promotion}",
  "move.capturePromotion": "Capture on {square} and promote to a {promotion}",
  "mate.immediate": "Delivers checkmate.",
  "mate.forced": "Forces mate in {moves}.",
  "mate.stops": "Stops mate on {square}.",
  "mate.threat": "Threatens mate on {square}.",
  "mate.twoThreats": "Creates two mating threats.",
  "king.blocksCheck": "Blocks the line to your king.",
  "piece.evadesPawnWithSupport": "Escapes the pawn attack, with pawn support.",
  "piece.escapes": "Gets your {piece} out of danger.",
  "king.pressuresCover": "Adds pressure on the king’s {square} pawn.",
  "rook.openFile": "Brings your rook onto the open {file}-file.",
  "pawn.supportsCenter": "Reinforces your center pawn on {square}.",
  "pawn.challengesCenter": "Challenges the center pawn on {square}.",
  "king.deniesRookEntry": "Stops the rook entering on {square}.",
  "check.drivesKing": "Forces the king to {square}.",
  "check.onlyEscape": "Only way out of check.",
  "capture.freePiece": "Takes the {piece} without a recapture.",
  "castle.shelter": "Moves your king out of the center.",
  "draw.stalemate": "Draws by stalemate.",
  "draw.immediate": "Secures an immediate draw.",
  "draw.only": "Only move that holds the draw.",
  "check.counter": "Answers the check with a check.",
  "check.double": "Double check forces a king move.",
  "promotion.avoidsStalemate": "Avoids stalemate by promoting to a {piece}.",
  "capture.verifiedGain": "Wins material after the exchanges.",
  "tactic.pin": "Pins the {piece} to its king.",
  "tactic.kingFork": "Forks the king and {piece}.",
  "develop.defend": "Develops and protects {square}.",
  "develop.control": "Develops and controls {square}.",
  "piece.defend": "Adds protection to {square}.",
  "pawn.opensBishop": "Opens a diagonal for your bishop.",
  "pawn.passed": "Advances the passed {file}-pawn.",
  "pawn.center": "Takes space in the center.",
  "rook.connects": "Connects your rooks.",
  "piece.opensAttack": "Uncovers an attack on the {piece} on {square}.",
  "capture.enPassant": "Removes the pawn that just advanced.",
  "check.reply": "Makes the opponent answer check.",
  "king.leavesCheck": "Moves your king out of check.",
  "promotion.check": "Promotes with check.",
  "promotion.material": "Turns the pawn into a stronger piece.",
  "capture.offersTrade": "Offers an even trade for the {piece}.",
  "piece.guardThreatened": "Guards your threatened {piece} on {square}.",
  "piece.pressuresValuable": "Pressures the {piece} on {square}.",
  "develop.entersPlay": "Brings your {piece} off the back rank.",
  "piece.moreRoom": "Gives your {piece} more room to move."
};

const validators = {
  piece: /^(king|queen|rook|bishop|knight|pawn)$/,
  promotion: /^(queen|rook|bishop|knight)$/,
  source: /^[a-h][1-8]$/,
  square: /^[a-h][1-8]$/,
  file: /^[a-h]$/,
  moves: /^[1-9]\d*$/
};

export function moveDialogue(entry) {
  if (!entry || !Object.hasOwn(dialogue, entry.key)) return "";
  let valid = true;
  const text = dialogue[entry.key].replace(/\{(\w+)\}/g, (_, field) => {
    const value = entry.values?.[field];
    if (!validators[field]?.test(String(value))) { valid = false; return ""; }
    return value;
  });
  return valid ? text : "";
}
