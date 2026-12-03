export const practiceCategories = {
  safety: ["Piece Safety", "Find a move that keeps your pieces safe."],
  tactics: ["Tactics", "Look for a short combination or a way to stop one."],
  king: ["Checkmate & King Safety", "Look for a mate, a threat to the king, or a safe reply to check."],
  opening: ["Opening Play", "Find the best way to develop, fight for the center, or protect your king."],
  planning: ["Positional Play & Planning", "Find a move that improves your position."],
  pawn: ["Pawn Play", "Work out which pawn move or exchange helps your position."],
  trades: ["Trades & Transitions", "Decide whether to trade pieces or keep them on the board."],
  endgames: ["Endgames", "Find a move that helps you win or hold this ending."],
  practical: ["Practical Decisions", "Find a way to keep your chances in this position."]
};
export const practiceCategory = skill => ({ mate: "king", defense: "king", loose: "safety", opportunity: "practical" })[skill] ?? skill;

export const supportedAttemptCategory = skill => Object.hasOwn(practiceCategories, practiceCategory(skill));
