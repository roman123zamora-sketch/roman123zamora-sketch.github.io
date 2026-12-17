const names = { p: "pawn", n: "knight", b: "bishop", r: "rook", q: "queen", k: "king" };
// Standard black is lowercase b. The legacy four-player blue code is uppercase B.
const sideNames = { w: "white", b: "black", R: "red", B: "blue", Y: "yellow", G: "green", X: "gray", grey: "gray" };
const pieceSides = new Set(["white", "black", "red", "blue", "yellow", "green", "gray"]);
const assetRoot = new URL("../assets/pieces/", import.meta.url);

export function chessPieceSide(side) {
  const color = Object.hasOwn(sideNames, side) ? sideNames[side] : side;
  return pieceSides.has(color) ? color : undefined;
}

export function chessPieceAsset(type, side) {
  const piece = type.toLowerCase();
  const color = chessPieceSide(side);
  if (!Object.hasOwn(names, piece) || !color) return undefined;
  return new URL(color + "-" + piece + ".svg", assetRoot).href;
}

export function createChessPiece(type, side, theme = "classic") {
  const piece = type.toLowerCase();
  const color = chessPieceSide(side);
  const wrapper = document.createElement("span");
  wrapper.className = "chess-piece";
  wrapper.dataset.pieceSide = color ?? side;
  wrapper.dataset.art = piece + "-" + (color ?? side);
  wrapper.dataset.artTheme = theme;

  const src = chessPieceAsset(piece, color);
  if (src) {
    // One cached SVG per piece and army; the same file works on every board,
    // including drag ghosts. The wrapper keeps the existing interaction hooks.
    const image = document.createElement("img");
    image.className = "piece-art";
    image.alt = "";
    image.draggable = false;
    image.decoding = "async";
    image.src = src;
    wrapper.append(image);
  }
  return wrapper;
}

export function showPromotionChoices(dialog, side) {
  for (const button of dialog.querySelectorAll("button[value]:not([value=''])")) {
    button.querySelector(".chess-piece")?.remove();
    button.prepend(createChessPiece(button.value, side));
  }
  dialog.returnValue = "";
  dialog.showModal();
}

export function pieceName(type) {
  return names[type.toLowerCase()];
}
