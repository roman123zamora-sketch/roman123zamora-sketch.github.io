const names = { p: "pawn", n: "knight", b: "bishop", r: "rook", q: "queen", k: "king" };

// All bodies meet the same beveled plinth at (11, 38) and (39, 38).
const plinth = "L43 42V45H7V42L11 38Z";
const shapes = {
  p: {
    body: `M11 38H15L17 34Q21.5 31 21.5 26H20V22.5H22
      A6 6 0 1 1 28 22.5H30V26H28.5Q28.5 31 33 34L35 38H39`,
    light: "M20 17.5A5 5 0 0 1 26 12.3L23 15L21 19.5ZM21.5 27H24L22 32L18.5 35L17 37H16L17.5 34.5Z",
    shadow: "M28 17L30.5 18Q30 21 28 22.5H25ZM26 26H28.5Q28.5 31 33 34L35 38H29L27 33Z",
    lines: "M21.5 26H28.5",
  },
  n: {
    body: `M11 38H13L15.5 34Q19 31 23 29L26 23L21 25L16.5 25.5L13 28.5
      Q12 29.2 11 28L8.5 25L9 22.5L14.5 16Q17 13 21 11.5L22 6L26.5 10
      L29 8L31 12.5Q41 17 40 28L37 38H39`,
    light: "M9 24L15.5 16.5L22 13L23 8.5L24.5 12L21 16L15.5 20L12.5 26Z",
    shadow: "M29 12L31 12.5Q41 17 40 28L37 38H29L33 30Q37 20 29 12Z",
    lines: "M18.2 17.5L20 17",
  },
  k: {
    body: `M11 38H13L17 31L18.5 24L14 21V17.5L19 14.5H23V11H18.5V6.5H23V2.5
      H27V6.5H31.5V11H27V14.5H31L36 17.5V21L31.5 24L33 31L37 38H39`,
    light: "M15 18L19 15.5H23L20 20L16 20.5ZM19.5 24H23L21 32L17 38H14L17.5 31.5Z",
    shadow: "M31 15L35.5 17.8V20.8L31.5 24L33 31L37 38H30L27 31L27 23Z",
    lines: "M18.5 24H31.5",
  },
  b: {
    body: `M11 38H14L17 34L21 27H18L14.5 23Q12 20 15.5 16L25 6L30 11.5L23.5 18.5
      L26 21L32.5 14.5L35.5 18Q38 21 35.5 23.5L32 27H29L33 34L36 38H39`,
    light: "M15 20.5L16.5 17L24.8 8L25.8 9.2L19.2 18.4L19 23.5ZM21 28H23.5L22 34L18 38H15L18 34Z",
    shadow: "M32.5 15L35 18.2Q37.5 21 35 23.3L32 27H26L29 23ZM26 27H29L33 34L36 38H30L27 34Z",
    lines: "M21 27H29",
  },
  r: {
    body: `M11 38H13L15 32V22L11 18V9H17V14H22V9H28V14H33V9H39V18
      L35 22V32L37 38H39`,
    light: "M12 10H14V18L18.5 21V32L16 37H14L16 32V22L12 18ZM23 10H25V15H23Z",
    shadow: "M38 10H39V18L35 22V32L37 38H31L29.5 32V21L34 18V15H38Z",
    lines: "M15 22H35",
  },
  q: {
    body: `M11 38H13L16 34L18.5 27L11.8 15.5
      A2.15 2.15 0 1 1 14.8 13.4L20.2 18L23.3 11.2
      A2.35 2.35 0 1 1 26.7 11.2L29.8 18L35.2 13.4
      A2.15 2.15 0 1 1 38.2 15.5L31.5 27L34 34L37 38H39`,
    light: "M13 15L19.9 21L24.7 12.4L24 23L19.2 25ZM18.8 28L22 27.4L20.5 33L17 38H14L17 34Z",
    shadow: "M37 15.5L31.5 27L34 34L37 38H30L27 33L26.2 26L29.8 20.5ZM25.7 12.5L28.7 19L26 21.5Z",
    lines: "M18.5 27Q25 25 31.5 27",
  },
};


const palette = {
  white: { fill: "#edf5fa", light: "#fff", shadow: "#c1d5e4", seam: "#5b7387", width: 1.25 },
  black: { fill: "#254b66", light: "#416e89", shadow: "#18364c", seam: "#a0bbce", width: 1.05 },
};

function piecePaths(piece, colors) {
  const { body, light, shadow, lines } = shapes[piece];
  const outline = body + plinth;
  if (!colors) return `<path d="${outline}"/><path d="${lines}M11 38H39" fill="none"/>`;
  return `<path d="${outline}" fill="${colors.fill}" stroke="none"/>
    <path d="${light}M7.5 42L11.4 38H38.6L42.5 42L37.5 41H12.5Z" fill="${colors.light}" stroke="none"/>
    <path d="${shadow}M7 43H43V45H7Z" fill="${colors.shadow}" stroke="none"/>
    <path d="${outline}" fill="none"/>
    <path d="${lines}" fill="none" stroke="${colors.seam}" stroke-width=".72"/>`;
}

export const basicsPawnArt = piecePaths("p");

function markerArtwork(piece, side) {
  const colors = palette[side];
  return `<svg class="marker-piece" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 50 50"
      aria-hidden="true" focusable="false" stroke="#000" stroke-width="${colors.width}"
      stroke-linecap="round" stroke-linejoin="round">${piecePaths(piece, colors)}</svg>`;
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
