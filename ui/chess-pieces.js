const names = { p: "pawn", n: "knight", b: "bishop", r: "rook", q: "queen", k: "king" };

const markerFills = {
  white: "#f6f2e6",
  black: "#171816",
  red: "#d65369",
  blue: "#5499e8",
  yellow: "#f2bb43",
  green: "#59cb96"
};

// Drawn on a square grid with the same baseline for both playing sides.
const markerShapes = {
  p: {
    outline: `M14 45.5Q12 45.5 12.5 43.6L13.5 40.6Q13.9 39.6 15.1 39.2
      C18.8 37.9 21.2 34.2 21.4 30.2
      A7.1 7.1 0 1 1 28.6 30.2
      C28.8 34.2 31.2 37.9 34.9 39.2Q36.1 39.6 36.5 40.6
      L37.5 43.6Q38 45.5 36 45.5Z`
  },
  r: {
    outline: `M9.5 45.5Q8 45.5 8.5 43.9L9.8 40.4Q10.5 39 13.6 38.5
      L15 23L11 20.5V11.5H17V15.8H21.9V11.5H28.1V15.8H33V11.5H39
      V20.5L35 23L36.4 38.5Q39.5 39 40.2 40.4L41.5 43.9Q42 45.5 40.5 45.5Z`,
    detail: "M14.6 20.5H35.4"
  },
  n: {
    outline: `M10.5 45.5Q9 45.5 9.5 44L10.4 40.9
      C13.1 37 21.2 32.3 23.1 25.3C20.9 26.9 18.8 27.2 16.7 27.4
      L14.4 29.6Q13.5 30.3 12.4 29.5L8.9 26.1Q8 25.2 9 24.1
      L17 16C18.6 14.3 20.6 13 23.5 12.3L24.6 7.8Q24.9 6.7 25.7 7.7
      L29.7 12.3C37.8 16.2 41.5 23 41.1 30.8C40.9 34.4 39.8 37.2 38.2 39.3
      Q39.4 39.9 39.8 41.1L40.6 44Q41 45.5 39.4 45.5Z`,
    detail: "M18.3 39.7C23.2 36.8 26.6 33.7 28 29.5",
    darkDetail: ""
  },
  b: {
    outline: `M12.1 45.5Q10.3 45.5 10.8 43.9L12 40.8Q12.5 39.5 14 39
      C17.1 37.8 19.7 35.5 20.9 32.4C16.6 30.7 15.3 27.4 16.4 23.4
      C17.7 18.5 22 14.6 24.4 8.1Q25 6.5 25.6 8.1
      C27.1 12.2 29.3 14.8 31.1 17.6L24.7 23.8Q24 24.5 24.7 25.1
      Q25.2 25.6 25.9 25L33 20.7C35.8 26 34.4 30.5 29.1 32.4
      C30.3 35.5 32.9 37.8 36 39Q37.5 39.5 38 40.8L39.2 43.9Q39.7 45.5 37.9 45.5Z`,
    detail: "M22.4 32.7Q25 33.45 27.6 32.7",
    darkDetail: ""
  },
  q: {
    outline: `M10.5 45.5Q8.7 45.5 9.3 43.9L10.4 41.2Q10.9 40 12.4 39.5
      C15.5 38.5 16.8 35.6 17.2 32.4Q17.5 30.4 16.9 29.4L15.5 28.7L15.5 26.6
      C13.9 24.5 12.4 22.5 11.1 18.7A2.45 2.45 0 1 1 14.3 17.3
      C15.6 19.3 18 20.5 20.1 20.1C22 19.8 23.1 18.1 23.55 15.5
      A2.6 2.6 0 1 1 26.45 15.5C26.9 18.1 28 19.8 29.9 20.1
      C32 20.5 34.4 19.3 35.7 17.3A2.45 2.45 0 1 1 38.9 18.7
      C37.6 22.5 36.1 24.5 34.5 26.6L34.5 28.7L33.1 29.4
      Q32.5 30.4 32.8 32.4
      C33.2 35.6 34.5 38.5 37.6 39.5Q39.1 40 39.6 41.2L40.7 43.9Q41.3 45.5 39.5 45.5Z`,
    detail: "M17.65 25.8Q25 28 32.35 25.8"
  },
  k: {
    outline: `M10.2 45.5Q8.4 45.5 9 43.9L10.25 40.7Q10.8 39.4 13.5 38.6
      C17 35.9 18.5 31 17.8 25.1C14.9 23.2 13 20.4 13 17.9
      C13 15.5 16.8 14.1 20.7 14.1H23V10.3H18.8V7H23V3.8H27
      V7H31.2V10.3H27V14.1H29.3C33.2 14.1 37 15.5 37 17.9
      C37 20.4 35.1 23.2 32.2 25.1C31.5 31 33 35.9 36.5 38.6
      Q39.2 39.4 39.75 40.7L41 43.9Q41.6 45.5 39.8 45.5Z`,
    detail: "M19.4 24.9Q25 26.4 30.6 24.9"
  }
};

function markerArtwork(piece, side) {
  const { outline, detail, darkDetail = detail } = markerShapes[piece];
  const dark = side === "black";
  const ink = dark ? "#898a85" : "#191a18";
  const marks = dark ? darkDetail : detail;
  return `<svg class="marker-piece" xmlns="http://www.w3.org/2000/svg" width="49" height="49" viewBox="2 2 46 46"
      aria-hidden="true" focusable="false" shape-rendering="geometricPrecision" stroke="${ink}" stroke-linecap="round" stroke-linejoin="round">
    <path d="${outline}" fill="${markerFills[side]}" stroke-width="${dark ? .55 : 1.3}"/>
    ${marks ? `<path d="${marks}" fill="none" stroke-width="${dark ? .85 : 1.05}"/>` : ""}
    ${piece === "n" ? `<ellipse cx="20.1" cy="19.05" rx="1.13" ry=".9" fill="${ink}" stroke="none"/>` : ""}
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

const sideNames = { w: "white", b: "black", R: "red", B: "blue", Y: "yellow", G: "green" };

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
