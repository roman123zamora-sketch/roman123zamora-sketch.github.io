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
    outline: `M10.3 45.5Q8.8 45.5 9.4 43.8L10.5 41Q11.1 39.6 13.4 39.1
      C16.9 37.5 19 34.7 19.3 31.5Q19.4 29.9 18.5 28.5
      Q16.7 27.8 15.4 26.5Q13 23.6 11.7 19.4
      A2.55 2.55 0 1 1 14.7 18.35Q17.5 22 20.1 21Q22.7 20 23.45 15.65
      A2.7 2.7 0 1 1 26.55 15.65Q27.3 20 29.9 21Q32.5 22 35.3 18.35
      A2.55 2.55 0 1 1 38.3 19.4Q37 23.6 34.6 26.5
      Q33.3 27.8 31.5 28.5Q30.6 29.9 30.7 31.5
      C31 34.7 33.1 37.5 36.6 39.1Q38.9 39.6 39.5 41L40.6 43.8Q41.2 45.5 39.7 45.5Z`,
    detail: "M16.75 24.6Q25 27.8 33.25 24.6"
  },
  k: {
    outline: `M9.8 45.5Q8.3 45.5 8.8 44L10.2 40.6Q10.7 39.2 12.2 38.9H15
      C17.1 35.8 17.8 32.1 17.8 27.2L17.8 24.4L14.1 22Q12.5 20.9 12.5 19.35
      Q12.5 17.5 15.5 16.5L19.2 15.35H22.95V11H18.65V7.65H22.95V4H27.05
      V7.65H31.35V11H27.05V15.35H30.8L34.5 16.5Q37.5 17.5 37.5 19.35
      Q37.5 20.9 35.9 22L32.2 24.4V27.2C32.2 32.1 32.9 35.8 35 38.9H37.8
      Q39.3 39.2 39.8 40.6L41.2 44Q41.7 45.5 40.2 45.5Z`,
    detail: "M19.15 23.8Q25 25.4 30.85 23.8"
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
