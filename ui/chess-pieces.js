const names = { p: "pawn", n: "knight", b: "bishop", r: "rook", q: "queen", k: "king" };

// Shared baseline and foot thickness, with a narrower foot for the pawn.
const shapes = {
  p: {
    outline: `M13 45V40H16V37Q21.4 33 22 27H20V23H22.2A5.8 5.8 0 1 1 27.8 23H30V27H28
      Q28.6 33 34 37V40H37V45Z`,
    detail: "M22 27H28",
    light: "M20.3 17.2Q21.8 13 25.6 13.3L23 15.7L21 19.7Z",
    shade: "M26 27H28Q28.6 33 34 37V40H37V45H31V40L28 35Z",
  },
  n: {
    outline: `M9 45V40H13V37C16 32 22 30 25 23
      C22 25 19 25.8 17 26L13.6 29Q12.3 30.1 11 28.8L8.5 26Q7.4 24.7 8.6 23.3
      L14 16.8Q16.3 13.6 21.4 11.7L22.4 6.6Q22.6 5.7 23.3 6.4L27.2 10.1L30 7.4L32 12.8
      C40 16.4 42 23.5 39.8 31.4L37 37V40H41V45Z`,
    detail: "M18.6 18.1L20.5 17.6",
    light: "M9 24L15 17L22 13L23 8.5L24.5 11.5L21 15.5L16 19L11 26Z",
    shade: "M31 12.5L32 12.8C40 16.4 42 23.5 39.8 31.4L37 37V40H41V45H35V39L36.6 31.5Q40 20 31 12.5Z",
  },
  b: {
    outline: `M10 45V40H14V37Q18 34 21 27H18L15 23Q12.5 20 16 16L25 6L30 11
      L23.5 18L26 20.8L32.5 14.2L35 17Q38 21 35 24L32 27H29Q32 34 36 37V40H40V45Z`,
    detail: "M21 27H29",
    light: "M15.8 21L17 17L25 8L26.4 9.5L19.5 18L18.5 23.8Z",
    shade: "M32.5 14.2L35 17Q38 21 35 24L32 27H27L31 22ZM27 27H29Q32 34 36 37V40H40V45H34V40L30 35Z",
  },
  r: {
    outline: `M8 45V40H12V36L16 32V22L11 18V9H17V14H22V9H28V14H33V9H39V18L34 22V32
      L38 36V40H42V45Z`,
    detail: "M16 22H34",
    light: "M12.5 10.5H15V17.5L19 21V32L15 36.5V39H13.5V36.5L17.5 32V21L12.5 17.5Z",
    shade: "M37 10H39V18L34 22V32L38 36V40H42V45H36V40L32 36L30 32V21L35 17V15H37Z",
  },
  q: {
    outline: `M8.5 45V40H12V37Q16 34 17.5 27L11.5 15.2
      A2.4 2.4 0 1 1 14.5 13.4L20 17.9L23.4 10.5A2.6 2.6 0 1 1 26.6 10.5L30 17.9
      L35.5 13.4A2.4 2.4 0 1 1 38.5 15.2L32.5 27Q34 34 38 37V40H41.5V45Z`,
    detail: "M17.5 27Q25 25.1 32.5 27",
    light: "M13 15L20.2 21L24.2 13L23.6 23L18 24.5Z",
    shade: "M37.5 15.2L32.5 27Q34 34 38 37V40H41.5V45H35.5V40L32 35L29 26L32 21Z",
  },
  k: {
    outline: `M8 45V40H12V37L17 31L18 24L13 21V17L18 14H23V10H18V6H23V2H27V6H32V10H27V14
      H32L37 17V21L32 24L33 31L38 37V40H42V45Z`,
    detail: "M18 24H32",
    light: "M14.5 17.8L18.7 15.2H22L20 19L16 20.6ZM19 25H21.5L20 32L15 38H13.5V37L18 31.5Z",
    shade: "M32 14L37 17V21L32 24L33 31L38 37V40H42V45H36V40L32 36L29 31L28 24Z",
  },
};

const pieceColors = {
  white: { body: "#f0f8fc", light: "#ffffff", shade: "#d2e1eb", detail: "#526d81", width: 1.2 },
  black: { body: "#28516b", light: "#365f79", shade: "#21455d", detail: "#87a4b7", width: 1.05 },
};

const pawn = shapes.p;
export const basicsPawnArt = `<path d="${pawn.outline}"/><path d="${pawn.detail}" fill="none"/>`;

function markerArtwork(piece, side) {
  const { outline, detail, light, shade } = shapes[piece];
  const colors = pieceColors[side];
  return `<svg class="marker-piece" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 50 50"
      aria-hidden="true" focusable="false" stroke="#000" stroke-width="${colors.width}"
      stroke-linecap="round" stroke-linejoin="round">
    <path d="${outline}" fill="${colors.body}" stroke="none"/>
    <path class="piece-light" d="${light}" fill="${colors.light}" stroke="none"/>
    <path class="piece-shade" d="${shade}" fill="${colors.shade}" stroke="none"/>
    <path d="${outline}" fill="none"/>
    <path d="${detail}" fill="none" stroke="${colors.detail}" stroke-width=".75"/>
  </svg>`;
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
