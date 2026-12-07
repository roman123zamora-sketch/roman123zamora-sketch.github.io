// Ratings are estimates from the source library. For composed positions they
// order exercises by the depth of the mate and the number of legal choices.
const targetCount = 25;

const topicHints = {
  pins: "Look for a piece that cannot leave its line or recapture.",
  forks: "Look for a move that attacks two valuable targets.",
  skewers: "Force the front piece to move so you can take what it was shielding.",
  "discovered-attacks": "Move a piece to uncover an attack from behind it.",
  "double-check": "Find how two checks can work together.",
  underpromotion: "Consider whether a knight, rook, or bishop would do something a queen cannot.",
  clearance: "Think about which square, rank, or diagonal needs to be cleared.",
  countercheck: "Get out of check while giving check in return.",
  zwischenzug: "Look for a forcing move before the expected reply.",
  "x-ray": "Look through an intervening piece to see how the line can open.",
  deflection: "Pull a defender away from a square or piece it needs to guard.",
  "escaping-with-tempo": "Look for a move that saves the piece and makes an immediate threat.",
  "stop-threat": "Work out what the opposing pawn threatens before starting your own attack.",
  opposition: "Use the king to take the opposition and control the entry squares.",
  "pawn-endings": "Compare the king routes and count the moves to promotion.",
  "minor-endings": "Work out which pawn or square your minor piece can influence.",
  "rook-endings": "Look for the active rook move and calculate the defender’s reply.",
  "queen-endings": "Compare checks, pawn threats, and possible queen exchanges.",
  "mixed-endings": "Check which threat you need to handle first.",
  conversion: "Look for a safe way to improve your result against active defense."
};

function positions(board, black) {
  const variants = [new Set(), new Set()];
  for (const [square, piece] of Object.entries(board)) {
    const file = square.charCodeAt(0) - 97;
    const rank = Number(square[1]) - 1;
    const y = black ? 7 - rank : rank;
    const code = black ? (piece[0] === "w" ? "b" : "w") + piece[1] : piece;
    variants[0].add(`${file},${y},${code}`);
    variants[1].add(`${7 - file},${y},${code}`);
  }
  return variants;
}

function isDistinct(row, earlier) {
  const current = positions(row.setup.board, row.setup.turn === "b")[0];
  return earlier.every(other => positions(other.setup.board, other.setup.turn === "b").every(variant => {
    const common = [...current].filter(piece => variant.has(piece)).length;
    const changes = current.size + variant.size - 2 * common;
    return changes >= (Math.min(current.size, variant.size) <= 5 ? 4 : 7);
  }));
}

function sampleAcrossRatings(entries, count) {
  if (entries.length <= count) return entries;
  if (count === 1) return entries.slice(0, 1);
  return Array.from({ length: count }, (_, index) => entries[Math.round(index * (entries.length - 1) / (count - 1))]);
}

export function practiceProgression(topic, starters, catalog, fallback = []) {
  const distinct = [];
  for (const entry of starters) {
    if (entry.setup?.board && isDistinct(entry, distinct)) distinct.push(entry);
  }
  const originals = distinct.slice();
  for (const entry of catalog.slice().sort((a, b) => a.rating - b.rating)) {
    if (isDistinct(entry, distinct)) distinct.push(entry);
  }
  let examples = sampleAcrossRatings(distinct.slice(originals.length), targetCount - originals.length);
  for (const entry of fallback) {
    if (originals.length + examples.length >= targetCount) break;
    if (entry.setup?.board && isDistinct(entry, [...originals, ...examples])) examples.push(entry);
  }
  const result = [...originals, ...examples.map((entry, index) => describe(entry, topic, index))];
  if (topic.startsWith("bare-")) result.sort((a, b) =>
    (a.mate ?? a.proofMate ?? 4) - (b.mate ?? b.proofMate ?? 4) ||
    (a.rating ?? 0) - (b.rating ?? 0));
  return result;
}

function describe(entry, topic, index) {
  if (entry.instruction) return entry;
  if (entry.mate) {
    const motif = topic === "castling-mate" ? "Look for a legal castle." :
      topic === "en-passant-mate" ? "Check whether en passant opens the mating line." : "";
    const { sequence, ...mateExercise } = entry;
    return { ...mateExercise, instruction: `Find mate in ${entry.mate}.${motif ? " " + motif : ""}` };
  }
  const hint = topicHints[topic];
  const instruction = index < 6 && hint ? hint : "Find the strongest continuation and play it out.";
  return { ...entry, instruction };
}
