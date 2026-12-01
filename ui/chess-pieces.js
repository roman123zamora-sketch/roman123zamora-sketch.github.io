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
    outline: `M11.8 45.5Q10.5 45.5 10.9 44.1L12.2 40.8Q12.6 39.7 14 39.2H16.3
      C18.8 37.9 20.1 35.3 20.6 32.7H17.5Q16.5 32.7 16.5 31.7V29.9
      Q16.5 28.9 17.5 28.9H18.3L14.9 23.3Q14.1 22 15.1 20.6L23.9 9.2
      Q25 7.8 26.1 9.2L30.2 14.5L25.1 21.4Q24.7 22 25.3 22.45
      Q25.9 22.85 26.5 22.4L32.4 17.4L34.9 20.6Q35.9 22 35.1 23.3L31.7 28.9
      H32.5Q33.5 28.9 33.5 29.9V31.7Q33.5 32.7 32.5 32.7H29.4
      C29.9 35.3 31.2 37.9 33.7 39.2H36Q37.4 39.7 37.8 40.8L39.1 44.1
      Q39.5 45.5 38.2 45.5Z`,
    detail: "M19.5 29.2Q25 30 30.5 29.2"
  },
  q: {
    outline: `M10.5 45.5Q9.3 45.5 9.7 44.2L11.5 40.2
      Q11.8 39.4 12.8 39.4H15L18.7 30.3H16.5L11.7 19.4
      A2.55 2.55 0 1 1 14.7 18.35L19.4 21.8L23.45 15.65
      A2.7 2.7 0 1 1 26.55 15.65L30.6 21.8L35.3 18.35
      A2.55 2.55 0 1 1 38.3 19.4L33.5 30.3H31.3L35 39.4H37.2
      Q38.2 39.4 38.5 40.2L40.3 44.2Q40.7 45.5 39.5 45.5Z`,
    detail: "M17.6 26.2H32.4"
  },
  k: {
    outline: `M9.8 45.5Q8.6 45.5 9 44.2L10.6 40
      Q11 39.2 12 39.2H15L16.8 25.2L12.4 21.9V18.7L17.9 15.4
      H22.9V11H18.5V7.5H22.9V4H27.1V7.5H31.5V11H27.1V15.4
      H32.1L37.6 18.7V21.9L33.2 25.2L35 39.2H38
      Q39 39.2 39.4 40L41 44.2Q41.4 45.5 40.2 45.5Z`,
    detail: "M18.6 24.3H31.4"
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
