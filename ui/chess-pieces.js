const names = { p: "pawn", n: "knight", b: "bishop", r: "rook", q: "queen", k: "king" };

// Each silhouette joins the crown, stem and plinth into one shape.
const shapes = {
  p: {
    outline: "M13 45V39H16V36C20 33 22 28 22 24H19V20H22A6.5 6.5 0 1 1 28 20H31V24H28C28 28 30 33 34 36V39H37V45Z",
    lines: "M22 20H28M22 24H28M16 39H34",
  },
  n: {
    outline: "M8 45V39H12V36C15 31 23 29 26 24L19 26L15 30L8 26V22L17 14L20 9L23 12L28 7L31 14C38 18 40 25 38 36V39H42V45Z",
    lines: "M12 39H38M31 18C35 23 36 29 34 34M18 19H20",
  },
  b: {
    outline: "M10 45V39H14V36C18 34 20 30 21 26H18L15 22C13 19 15 16 18 13L25 6L30 11L24 18L26 20L32 14C36 18 37 20 35 23L32 26H29C30 30 32 34 36 36V39H40V45Z",
    lines: "M18 26H32M21 30H29M14 39H36",
  },
  r: {
    outline: "M8 45V39H12V35L16 31V22L11 18V9H17V14H22V9H28V14H33V9H39V18L34 22V31L38 35V39H42V45Z",
    lines: "M12 18H38M16 22H34M15 33H35M12 39H38",
  },
  q: {
    outline: "M8 45V39H12V36C16 33 17 29 17 26L10 14L19 18L25 8L31 18L40 14L33 26C33 29 34 33 38 36V39H42V45Z",
    lines: "M17 26H33M18 30H32M12 39H38",
  },
  k: {
    outline: "M8 45V39H12V36L17 31L18 24L13 21V17L18 14H23V10H18V6H23V2H27V6H32V10H27V14H32L37 17V21L32 24L33 31L38 36V39H42V45Z",
    lines: "M18 24H32M17 30H33M12 39H38",
  },
};

function piecePaths(piece) {
  const { outline, lines } = shapes[piece];
  return `<path d="${outline}"/><path d="${lines}" fill="none"/>`;
}

export const basicsPawnArt = piecePaths("p");

function markerArtwork(piece, side) {
  const dark = side === "black";
  const ink = dark ? "#a1c5dc" : "#193d59";
  const fill = dark ? "#102437" : "#f1faff";
  return `<svg class="marker-piece" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 50 50"
      aria-hidden="true" focusable="false" fill="${fill}" stroke="${ink}" stroke-width="1.9"
      stroke-linecap="round" stroke-linejoin="round">${piecePaths(piece)}</svg>`;
}

export function createChessPiece(type, side, theme = "classic") {
  const piece = type.toLowerCase();
  const wrapper = document.createElement("span");
  wrapper.className = "chess-piece";
  wrapper.dataset.pieceSide = side;
  wrapper.dataset.art = `${piece}-${side}`;
  wrapper.dataset.artTheme = theme;
  wrapper.innerHTML = markerArtwork(piece, side);
  return wrapper;
}

const sideNames = { w: "white", b: "black" };

export function showPromotionChoices(dialog, side) {
  for (const button of dialog.querySelectorAll("button[value]:not([value=''])")) {
    button.querySelector(".chess-piece")?.remove();
    button.prepend(createChessPiece(button.value, sideNames[side]));
  }
  dialog.returnValue = "";
  dialog.showModal();
}

export function pieceName(type) {
  return names[type.toLowerCase()];
}
