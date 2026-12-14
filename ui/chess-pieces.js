const names = { p: "pawn", n: "knight", b: "bishop", r: "rook", q: "queen", k: "king" };

// All feet share a baseline, step height and inset. Width scales with the piece.
const shapes = {
  p: {
    halfBase: 12,
    body: "V36C19.8 34 22 30.8 22 27H19.5V23H22.25A6 6 0 1 1 27.75 23H30.5V27H28C28 30.8 30.2 34 34 36V39",
    lines: "M22 27H28",
  },
  n: {
    halfBase: 16,
    body: `V36C15 31.5 21.5 30 25 24
      Q20.5 26.7 16 25.7L13.2 28.5Q12.2 29.5 10.9 28.6L8.2 26.5
      Q7.1 25.6 7.9 24.1L13.1 16.9Q16 12.6 21.5 11.1L22.7 5.8
      Q26 7 27.3 10.6L30.5 8.4L31.2 12.1
      C38.7 15.8 42 22.4 40 30.2L37 36V39`,
    lines: "M18.3 17.6L20.4 17M10.2 24.8L12 24.3M30.2 15.9Q38.7 22 34.9 31.5",
  },
  b: {
    halfBase: 15,
    body: `V36Q19 33.2 21 28H18.5L16.4 25.5Q12.9 21.3 16.4 17.1L23.8 7.7
      Q25 6.2 26.2 7.7L30.6 13.2L24.7 19.1L27.2 21.6L32.9 16L33.8 17.1
      Q37.1 21.3 33.6 25.5L31.5 28H29Q31 33.2 36 36V39`,
    lines: "M21 28H29",
  },
  r: {
    halfBase: 17,
    body: "V35L16 31V22L11 18V9H17V14H22V9H28V14H33V9H39V18L34 22V31L38 35V39",
    lines: "M16 22H34",
  },
  q: {
    halfBase: 17,
    body: `V36Q16.5 33.6 17.5 28L10.4 13.4Q9.8 12.2 11.2 12.3L16.2 16.1L17.4 9.5
      Q17.7 8 18.7 9.1L22 14.7L24.2 6.5Q25 4.8 25.8 6.5L28 14.7L31.3 9.1
      Q32.3 8 32.6 9.5L33.8 16.1L38.8 12.3Q40.2 12.2 39.6 13.4L32.5 28
      Q33.5 33.6 38 36V39`,
    lines: "M15.7 24.4Q25 22 34.3 24.4M17.5 28Q25 26 32.5 28",
  },
  k: {
    halfBase: 17,
    body: "V36L17 31L18 24L13 21V17L18 14H23V10H18V6H23V2H27V6H32V10H27V14H32L37 17V21L32 24L33 31L38 36V39",
    lines: "M18 24H32M17 30H33",
  },
};

function piecePaths(piece) {
  const { halfBase, body, lines } = shapes[piece];
  const left = 25 - halfBase;
  const right = 25 + halfBase;
  const outline = `M${left} 45V39H${left + 4}${body}H${right}V45Z`;
  return `<path d="${outline}"/><path d="${lines}M${left + 4} 39H${right - 4}" fill="none"/>`;
}

export const basicsPawnArt = piecePaths("p");

function markerArtwork(piece, side) {
  const dark = side === "black";
  const fill = dark ? "#28516b" : "#f1faff";
  return `<svg class="marker-piece" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 50 50"
      aria-hidden="true" focusable="false" fill="${fill}" stroke="#000" stroke-width="1.12"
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
