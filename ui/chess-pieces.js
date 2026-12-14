const names = { p: "pawn", n: "knight", b: "bishop", r: "rook", q: "queen", k: "king" };

// Each silhouette joins the crown, stem and plinth into one shape.
const shapes = {
  p: {
    outline: "M13 45V39H16V36C19.8 34 22 30.8 22 27H19.5V23H22.25A6 6 0 1 1 27.75 23H30.5V27H28C28 30.8 30.2 34 34 36V39H37V45Z",
    lines: "M22.25 23H27.75M22 27H28M16 39H34",
  },
  n: {
    outline: `M8 45V39H12V36C15 31 21 29 24 23
      C21 25 18 25.8 16 26L12.6 29.3Q11.3 30.4 10 29L7.5 26.6Q6.4 25.5 7.4 24.1
      L13 16.8Q15.3 13.6 20.4 11.7L21.4 6.6Q21.6 5.7 22.3 6.4L26.2 10.1L29 7.4L31 12.8
      C39 16.4 42 23.5 39.8 31.4L38 36V39H42V45Z`,
    lines: "M12 39H38M29 15.5C36.3 19.3 38 26 34 33.5M17.5 17.9L19.6 17.4M9.5 25.4L11.6 24.3",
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
    outline: `M8 45V39H12V36C15 34 17 31 17.5 28L12 16.6
      A2.4 2.4 0 1 1 14.5 14.7L19.8 19L23.5 12A2.5 2.5 0 1 1 26.5 12L30.2 19
      L35.5 14.7A2.4 2.4 0 1 1 38 16.6L32.5 28C33 31 35 34 38 36V39H42V45Z`,
    lines: "M16 24.8Q25 22.5 34 24.8M17.5 28Q25 26.5 32.5 28M12 39H38",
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
  const fill = dark ? "#28516b" : "#f1faff";
  return `<svg class="marker-piece" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 50 50"
      aria-hidden="true" focusable="false" fill="${fill}" stroke="#000" stroke-width="1.25"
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
