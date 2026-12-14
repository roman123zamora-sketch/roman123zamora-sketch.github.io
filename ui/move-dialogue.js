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
  "piece.evadesPawnWithSupport": "Dodges the pawn attack and lands under pawn protection.",
  "piece.escapes": "Moves your {piece} away from the threat.",
  "king.pressuresCover": "Pressures the pawn on {square} that shelters the king.",
  "rook.openFile": "Puts your rook on the open {file}-file.",
  "pawn.supportsCenter": "Supports your center pawn on {square}.",
  "pawn.challengesCenter": "Attacks the center pawn on {square}.",
  "king.deniesRookEntry": "Keeps the rook out of {square}.",
  "check.drivesKing": "Forces the king to {square}.",
  "check.onlyEscape": "Only way out of check.",
  "capture.freePiece": "Wins the {piece} without an immediate recapture.",
  "castle.shelter": "Tucks your king behind its pawns.",
  "draw.stalemate": "Ends the game in stalemate.",
  "draw.immediate": "Ends the game in a draw.",
  "draw.only": "Only move that holds the draw.",
  "check.counter": "Gets out of check and checks the other king.",
  "check.double": "Double check forces a king move.",
  "promotion.avoidsStalemate": "Avoids stalemate by promoting to a {piece}.",
  "capture.verifiedGain": "Wins material after the exchanges.",
  "tactic.pin": "Pins the {piece} to its king.",
  "tactic.kingFork": "Forks the king and {piece}.",
  "develop.defend": "Develops and protects {square}.",
  "develop.control": "Develops and controls {square}.",
  "piece.defend": "Protects your {piece} on {square}.",
  "pawn.opensBishop": "Opens a diagonal for your bishop.",
  "pawn.passed": "Advances the passed {file}-pawn.",
  "pawn.center": "Takes space in the center.",
  "rook.connects": "Connects your rooks.",
  "piece.opensAttack": "Uncovers an attack on the {piece} on {square}.",
  "capture.opensFile": "Opens the {file}-file.",
  "check.forcesCapture": "Forces the {piece} to capture on {square}.",
  "check.forcesBlock": "Forces a block on {square}.",
  "castle.rook": "Brings your rook toward the center.",
  "promotion.check": "Promotes with check.",
  "capture.offersTrade": "Trades your {ownPiece} for their {piece} if they recapture.",
  "piece.guardThreatened": "Guards your threatened {piece} on {square}.",
  "piece.pressuresValuable": "Pressures the {piece} on {square}.",
  "develop.entersPlay": "Brings your {piece} into play.",
  "piece.moreRoom": "Opens more squares for your {piece}."
};

const pieceName = /^(king|queen|rook|bishop|knight|pawn)$/;
const validators = {
  piece: pieceName,
  ownPiece: pieceName,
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
