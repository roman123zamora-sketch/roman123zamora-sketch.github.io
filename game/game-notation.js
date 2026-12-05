const coordinateMove = /^([a-h][1-8])[-–x]?([a-h][1-8])(?:=?([qrbn]))?$/i;

export function normalizeRecordedMoves(moves) {
  const list = typeof moves === "string" ? moves.trim().split(/\s+/).filter(Boolean) : Object.values(moves ?? {});
  return list.map(move => {
    if (typeof move === "string") {
      const match = coordinateMove.exec(move);
      if (!match) throw new Error("Unrecognized move in saved game: " + move);
      return { f: match[1].toLowerCase(), t: match[2].toLowerCase(), p: match[3]?.toUpperCase() };
    }
    if (typeof move !== "object" || !move) throw new Error("Invalid move in saved game.");
    return { ...move, f: move.f ?? move.from, t: move.t ?? move.to, p: move.p ?? move.promotion, c: move.c ?? move.color };
  });
}

function fenSetup(fen) {
  const [layout, turn, rights, ep, halfmove, fullmove] = fen.trim().split(/\s+/);
  const ranks = layout.split("/");
  if (ranks.length !== 8 || !/^[wb]$/.test(turn) || !/^(?:-|K?Q?k?q?)$/.test(rights) ||
      !/^(?:-|[a-h][36])$/.test(ep) || !/^\d+$/.test(halfmove) || !/^[1-9]\d*$/.test(fullmove)) {
    throw new Error("The PGN has an invalid starting position.");
  }
  const board = {};
  for (const [index, rank] of ranks.entries()) {
    let file = 0;
    for (const character of rank) {
      if (/^[1-8]$/.test(character)) file += Number(character);
      else {
        if (!/^[prnbqk]$/i.test(character) || file >= 8) throw new Error("Invalid piece placement in FEN.");
        const type = character.toUpperCase();
        board["abcdefgh"[file++] + (8 - index)] = (type === character ? "w" : "b") + type;
      }
    }
    if (file !== 8) throw new Error("Invalid rank width in FEN.");
  }
  const pieces = Object.values(board);
  if (pieces.filter(piece => piece === "wK").length !== 1 || pieces.filter(piece => piece === "bK").length !== 1) {
    throw new Error("The starting position needs one king per side.");
  }
  const castling = {};
  for (const right of rights === "-" ? "" : rights) {
    const side = right === right.toUpperCase() ? "w" : "b";
    castling[side + right.toUpperCase()] = true;
  }
  return { board, turn, castling, ep: ep === "-" ? undefined : ep, halfmove: Number(halfmove), fullmove: Number(fullmove) };
}

export function parsePgn(text) {
  if (text.length > 120000) throw new Error("Paste a single game under 120,000 characters.");
  let fen;
  const players = {};
  let depth = 0;
  let main = "";
  const tokens = /\[([A-Za-z0-9_]+)\s+"((?:\\.|[^"\\])*)"\]|\{[^}]*\}|;[^\n]*|[()]|\$\d+|[^\s();{}\[\]$]+|[^\s]/g;
  for (const [token, tag, value] of text.matchAll(tokens)) {
    if (tag) {
      if (!depth) {
        if (tag === "FEN") fen = value;
        if (tag === "White" || tag === "Black") players[tag === "White" ? "w" : "b"] = value;
      }
      continue;
    }
    if (token === "(") depth++;
    else if (token === ")") {
      if (--depth < 0) throw new Error("Unmatched variation in the PGN.");
    } else if (!depth && token === "{") throw new Error("Unclosed comment in the PGN.");
    else if (!depth && !/^[{;$]/.test(token)) main += " " + token;
  }
  if (depth) throw new Error("Unclosed variation in the PGN.");
  const words = main.trim().split(/\s+/)
    .map(token => token.replace(/^\d+\.(?:\.\.)?/, "").replace(/[!?]+$/, ""))
    .filter(token => token && !/^e\.p\.$/i.test(token));
  const end = words.findIndex(token => ["1-0", "0-1", "1/2-1/2", "*"].includes(token));
  if (end >= 0 && end !== words.length - 1) throw new Error("Paste one PGN game at a time.");
  const line = (end >= 0 ? words.slice(0, end) : words).map(token =>
    token.replace(/^0-0(-0)?(?=[+#]?$)/, castle => castle.replaceAll("0", "O")).replace(/\+\+$/, "+"));
  if (!line.length) throw new Error("Paste a PGN with at least one move.");
  if (line.length > 1000) throw new Error("Import supports up to 1,000 half-moves.");
  return { setup: fen ? fenSetup(fen) : undefined, line, players, result: end >= 0 ? words[end] : undefined };
}
