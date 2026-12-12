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
  "draw.stalemate": "Draws by stalemate.",
  "draw.immediate": "Secures an immediate draw.",
  "draw.only": "Only move that holds the draw.",
  "check.counter": "Answers the check with a check.",
  "check.double": "Double check forces a king move.",
  "check.ordinary": "Puts the opposing king in check.",
  "check.attack": "Gives check and attacks the {piece}.",
  "promotion.avoidsStalemate": "Avoids stalemate by promoting to a {piece}.",
  "promotion.check": "Promotes with check.",
  "promotion.piece": "Adds a {piece} to your side.",
  "castle.rook": "Brings the rook into play.",
  "castle.check": "Brings the rook in with check.",
  "capture.check": "Takes the {piece} with check.",
  "capture.piece": "Takes the opponent’s {piece}.",
  "capture.enPassant": "Removes the pawn that just advanced.",
  "capture.verifiedGain": "Wins material after the exchanges.",
  "tactic.pin": "Pins the {piece} to its king.",
  "tactic.kingFork": "Forks the king and {piece}.",
  "develop.attack": "Develops and attacks the {piece}.",
  "develop.defend": "Develops and protects {square}.",
  "develop.control": "Develops and controls {square}.",
  "develop.piece": "Develops the {piece} from the back rank.",
  "piece.defend": "Adds protection to {square}.",
  "piece.control": "Takes control of {square}.",
  "piece.attack": "Attacks the {piece} on {square}.",
  "pawn.opensBishop": "Opens a diagonal for your bishop.",
  "pawn.passed": "Advances the passed {file}-pawn.",
  "pawn.center": "Takes space in the center.",
  "move.onlyLegal": "This is the only legal move.",
  "fallback.engine": "Engine’s top choice here.",
  "fallback.line": "Continues the line shown here."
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
