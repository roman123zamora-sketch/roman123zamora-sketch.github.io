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
    outline: `M12 43.5C9.9 43.5 9.4 42.2 10.6 40.4
      C12.7 37.3 16 35.4 17.5 31.9C18.8 29 18.8 25.8 21 23
      A7 7 0 1 1 30 23C32.2 25.8 32.2 29 33.5 31.9
      C35 35.4 38.3 37.3 40.4 40.4C41.6 42.2 41.1 43.5 39 43.5Z`,
    detail: "M21 23A7 7 0 0 0 30 23"
  },
  r: {
    outline: `M10 46Q8.7 46 9.3 44.1L10.6 40.4Q11.1 39 13.2 38.6
      V21L11.5 19.8V9.4H17V14.1H22V9.4H28V14.1H33V9.4H39V19.8
      L37 21V38.6Q39.2 39 39.7 40.4L41 44.1Q41.6 46 40.3 46Z`,
    detail: "M13.3 19.8H37.6M13.4 38.7H36.8"
  },
  n: {
    outline: `M11.2 45.7C10.4 45.7 10.2 45 10.7 44.4
      C14 39.9 17.7 36.2 21.3 32.1C23.8 29.3 25.5 26.5 26.4 23
      C23.2 25.3 20.7 26.2 17.8 26.5C16.7 26.6 15.9 28.4 14.2 29
      C13 29.5 12.2 28.5 11.6 27.7L10.1 25.6C9.3 24.5 9.9 23.6 10.7 22.8
      L17.5 16.2C18.3 15.4 18.3 14.1 19 13.2C20.1 11.7 22.1 11.3 24.4 10.9
      L24.9 7C25 6.2 25.5 6.1 26 6.8L29.3 11
      C35.1 13.9 39.7 18.9 41.6 25.7C43.4 32.1 41.8 38.8 38.3 43.2
      C38.2 43.4 38.1 43.6 38.3 43.7L40.2 44.4C41.1 44.7 40.9 45.7 40 45.7Z`,
    detail: "M16.6 43.2C23.5 42.2 27.7 38.3 28.2 32.8",
    darkDetail: ""
  },
  b: {
    outline: `M12 46Q9.6 46 10.6 43.5C11.5 41.3 14 40.4 16.2 39.1
      C19 37.5 20.3 35.1 20.4 32C16.6 30.8 14.8 27.4 15.6 23.7
      C16.4 19.4 20 16.7 22 13.3C23.7 10.5 24.1 8.8 24.5 7.2
      C24.7 6.4 25.3 6.4 25.5 7.2C25.9 8.8 26.3 10.5 28 13.3C30 16.7 33.6 19.4 34.4 23.7
      C35.2 27.4 33.4 30.8 29.6 32C29.7 35.1 31 37.5 33.8 39.1
      C36 40.4 38.5 41.3 39.4 43.5Q40.4 46 38 46Z`,
    detail: "M21 26.3L28.2 19.1M20.6 32.2Q25 34 29.4 32.2",
    darkDetail: "M21 26.3L28.2 19.1"
  },
  q: {
    outline: `M12.2 46C11.6 46 11.5 45.2 12.2 44.7
      C16.5 41.3 19.5 37.4 18.7 33C18.2 30.4 16.1 28.7 14.7 26.6
      C13.6 25 12.9 23.1 12.5 21.4A2.2 2.2 0 1 1 14.8 20.3
      C16 23.2 18 24.9 20.2 24.5C22.5 24.1 23.7 21.6 24 18.2
      A2.35 2.35 0 1 1 26 18.2C26.3 21.6 27.5 24.1 29.8 24.5
      C32 24.9 34 23.2 35.2 20.3A2.2 2.2 0 1 1 37.5 21.4
      C37.1 23.1 36.4 25 35.3 26.6C33.9 28.7 31.8 30.4 31.3 33
      C30.5 37.4 33.5 41.3 37.8 44.7C38.5 45.2 38.4 46 37.8 46Z`,
    detail: "M15.7 27Q25 29.3 34.3 27"
  },
  k: {
    outline: `M10.5 46C8.9 46 8.8 45.1 9.6 43.6C10.3 41.6 13.9 40.7 15.4 37.9
      C18.2 32.7 17.7 26.9 13.5 21.2Q9.1 18.1 12 16.6
      C15 15.1 19 14.2 23.3 14V9.5L20 9.8V6.5L23.3 6.8L23 3.7H27
      L26.7 6.8L30 6.5V9.8L26.7 9.5V14C31 14.2 35 15.1 38 16.6
      Q40.9 18.1 36.5 21.2C32.3 26.9 31.8 32.7 34.6 37.9
      C36.1 40.7 39.7 41.6 40.4 43.6C41.2 45.1 41.1 46 39.5 46Z`
  }
};

function markerArtwork(piece, side) {
  const { outline, detail, darkDetail = detail } = markerShapes[piece];
  const dark = side === "black";
  const ink = dark ? "#898a85" : "#191a18";
  const marks = dark ? darkDetail : detail;
  return `<svg class="marker-piece" xmlns="http://www.w3.org/2000/svg" width="49" height="49" viewBox="2 2 45 45"
      aria-hidden="true" focusable="false" shape-rendering="geometricPrecision" stroke="${ink}" stroke-linecap="round" stroke-linejoin="round">
    <path d="${outline}" fill="${markerFills[side]}" stroke-width="${dark ? .55 : 1.5}"/>
    ${marks ? `<path d="${marks}" fill="none" stroke-width="${dark ? .75 : 1.2}"/>` : ""}
    ${piece === "n" ? `<ellipse cx="20.7" cy="19.6" rx="1.18" ry=".91" fill="${ink}" stroke="none"/>` : ""}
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
