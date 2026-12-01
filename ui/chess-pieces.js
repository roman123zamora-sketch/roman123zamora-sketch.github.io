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
    outline: `M12.2 45.5C10.3 45.5 9.8 44.1 10.9 42.6
      C13.1 39.6 16.3 37.2 17.9 33.7C19.4 30.4 19.3 26.9 21 23.8
      A7.2 7.2 0 1 1 29 23.8C30.7 26.9 30.6 30.4 32.1 33.7
      C33.7 37.2 36.9 39.6 39.1 42.6C40.2 44.1 39.7 45.5 37.8 45.5Z`,
    detail: "M21.7 24.2Q25 25.65 28.3 24.2"
  },
  r: {
    outline: `M10.3 45.5Q8.8 45.5 9.3 44L10.6 40.7Q11.2 39.3 13.4 38.6
      V21.5L11.4 20V9.5H17.2V14.4H21.9V9.5H28.1V14.4H32.8V9.5H38.6V20
      L36.6 21.5V38.6Q38.8 39.3 39.4 40.7L40.7 44Q41.2 45.5 39.7 45.5Z`,
    detail: "M13.8 19.8H36.2M14.4 39.1H35.6"
  },
  n: {
    outline: `M11 45.5Q9.9 45.5 10.6 44.4
      C15.6 37.7 23.3 32.4 26.5 23.2C23.4 25.3 20.5 26.6 17.5 26.8
      C16.1 27 15.2 29.2 13.6 29.2Q12.6 29.2 11.8 28.1L10.2 26
      Q8.8 24.5 10.3 23L17.2 16.4C18.2 15.4 18.3 13.9 19.4 12.9
      C20.6 11.8 22.3 11.2 24.4 10.8L24.9 7.1Q25 6.1 25.7 6.9L29.5 11.1
      C36.5 14.5 41.5 21 42.3 28.7C42.9 34.2 41.1 39.3 38.5 42.9
      Q38.2 43.4 38.7 43.65L40.05 44.2Q41 45.5 39.9 45.5Z`,
    detail: "M17.6 42.7C23.3 41.4 26.8 38.3 28.2 33.5",
    darkDetail: ""
  },
  b: {
    outline: `M12.1 45.5Q9.8 45.5 10.7 43.5C11.5 41.5 14.4 40.2 16.8 38.8
      C19.2 37.4 20.2 35.3 20.5 32.3C16.3 31 14.2 27.6 15.1 23.9
      C16.1 19.9 19.8 16.7 22 13.4C23.4 11.3 24 9.4 24.5 7.4
      Q25 5.7 25.5 7.4C26 9.4 26.6 11.3 28 13.4C30.2 16.7 33.9 19.9 34.9 23.9
      C35.8 27.6 33.7 31 29.5 32.3C29.8 35.3 30.8 37.4 33.2 38.8
      C35.6 40.2 38.5 41.5 39.3 43.5Q40.2 45.5 37.9 45.5Z`,
    detail: "M21 26.2L28.3 18.9M21.6 32.7Q25 34.1 28.4 32.7",
    darkDetail: "M21 26.2L28.3 18.9"
  },
  q: {
    outline: `M12.6 45.5Q11.1 45.5 12.3 44.3C16.9 40.2 19.2 36.8 18.7 33
      C18.2 29.3 14.2 27.3 11.9 21.1A2.25 2.25 0 1 1 14.4 19.8
      C16.2 22.6 18.3 24.2 20.25 23.8C22.4 23.4 23.7 20.7 23.85 17.4
      A2.3 2.3 0 1 1 26.15 17.4C26.3 20.7 27.6 23.4 29.75 23.8
      C31.7 24.2 33.8 22.6 35.6 19.8A2.25 2.25 0 1 1 38.1 21.1
      C35.8 27.3 31.8 29.3 31.3 33C30.8 36.8 33.1 40.2 37.7 44.3
      Q38.9 45.5 37.4 45.5Z`,
    detail: "M16.45 27.35Q25 29.3 33.55 27.35"
  },
  k: {
    outline: `M10.5 45.5Q8.5 45.5 9.4 43.7C10.4 41.6 13.6 40.5 15.2 37.6
      C18 32.4 17.4 26.6 13.3 21.2C11.9 19.4 10.5 18.5 11.4 17.2
      C12.7 15.5 18.1 14.4 23.4 14.2V9.4H20.1V6.6H23.4V3.8H26.6
      V6.6H29.9V9.4H26.6V14.2C31.9 14.4 37.3 15.5 38.6 17.2
      C39.5 18.5 38.1 19.4 36.7 21.2C32.6 26.6 32 32.4 34.8 37.6
      C36.4 40.5 39.6 41.6 40.6 43.7Q41.5 45.5 39.5 45.5Z`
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
    ${piece === "n" ? `<ellipse cx="20.7" cy="19.6" rx="1.13" ry=".9" fill="${ink}" stroke="none"/>` : ""}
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
