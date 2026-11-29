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
    outline: `M13 43.5Q10.5 43.5 11 41.1C11.3 39.4 14 37.2 16 34.3
      C18.1 31.3 18.6 27 20 23.5A7 7 0 1 1 31 23.5
      C32.4 27 32.9 31.3 35 34.3C37 37.2 39.7 39.4 40 41.1
      Q40.5 43.5 38 43.5Z`,
    detail: "M20.1 23.2Q25.5 25.8 30.9 23.2"
  },
  r: {
    outline: `M10 46Q8.7 46 9.3 44.1L10.6 40.4Q11.1 39 13.2 38.6
      V21L11.5 19.8V9.4H17V14.1H22V9.4H28V14.1H33V9.4H39V19.8
      L37 21V38.6Q39.2 39 39.7 40.4L41 44.1Q41.6 46 40.3 46Z`,
    detail: "M13.3 19.8H37.6M13.4 38.7H36.8"
  },
  n: {
    outline: `M10 45.7C12 41 16.5 36.6 20.6 32.8C23.7 29.8 25.5 26.5 26.7 23
      C23.1 25.3 20.4 26.4 17.6 26.7L14.5 29.3Q12.9 30.2 11.8 28.5
      L9.9 25.7Q9.2 24.6 10.6 23.2L18 15.5Q19 12.3 22.4 11.5
      L24.8 11L25.1 6.7Q25.2 5.8 26.1 7L29.7 11.4
      C35.9 14.3 40.7 19.8 42.2 27.1C43.5 33.6 40.9 40 38.4 43.5
      L41.4 45.7Z`
  },
  b: {
    outline: `M12 46Q9.6 46 10.6 43.5C11.5 41.3 14 40.4 16.2 39.1
      C19 37.5 20.3 35.1 20.4 32C16.8 30.4 15.2 27.5 16 23.5
      C16.7 19.9 20 16.7 22 13.3Q24 10.2 24.5 7.2
      Q24.8 5.7 25.3 7.2Q25.9 10.5 28 13.3C30 16.7 33.3 19.9 34 23.5
      C34.8 27.5 33.2 30.4 29.6 32C29.7 35.1 31 37.5 33.8 39.1
      C36 40.4 38.5 41.3 39.4 43.5Q40.4 46 38 46Z`,
    detail: "M21 26.3L28.2 19.1M20.6 32.2Q25 34 29.4 32.2",
    darkDetail: "M21 26.3L28.2 19.1"
  },
  q: {
    outline: `M13 46Q11.5 46 13 44.2C16.8 41 19.4 37.3 18.7 33
      C18.4 30.8 17.1 28.7 15.8 26.7Q13.6 24.4 13.3 20.8
      Q10.4 20.5 11.2 18.1Q12.3 15.6 14.5 17Q16.1 18 15 20
      Q17.1 24.5 20.3 23.8Q23.3 23.3 24 17.2
      A2.5 2.5 0 1 1 26 17.2Q26.7 23.3 29.7 23.8
      Q32.9 24.5 35 20Q33.9 18 35.5 17Q37.7 15.6 38.8 18.1
      Q39.6 20.5 36.7 20.8Q36.4 24.4 34.2 26.7
      C32.9 28.7 31.6 30.8 31.3 33C30.6 37.3 33.2 41 37 44.2Q38.5 46 37 46Z`,
    detail: "M16.5 26.6Q25 28 33.5 26.6"
  },
  k: {
    outline: `M10.5 46Q8.6 46 9.6 43.6C10.3 41.6 13.9 40.7 15.4 37.9
      C18.2 32.7 17.7 26.9 13.5 21.2Q9.1 18.1 12 16.6
      C15 15.1 19 14.2 23.3 14V9.5L20 9.8V6.5L23.3 6.8L23 3.7H27
      L26.7 6.8L30 6.5V9.8L26.7 9.5V14C31 14.2 35 15.1 38 16.6
      Q40.9 18.1 36.5 21.2C32.3 26.9 31.8 32.7 34.6 37.9
      C36.1 40.7 39.7 41.6 40.4 43.6Q41.4 46 39.5 46Z`
  }
};

function markerArtwork(piece, side) {
  const { outline, detail, darkDetail = detail } = markerShapes[piece];
  const dark = side === "black";
  const ink = dark ? "#898a85" : "#191a18";
  const marks = dark ? darkDetail : detail;
  return `<svg class="marker-piece" xmlns="http://www.w3.org/2000/svg" width="49" height="49" viewBox="2 2 45 45"
      aria-hidden="true" focusable="false" stroke="${ink}" stroke-linecap="round" stroke-linejoin="round">
    <path d="${outline}" fill="${markerFills[side]}" stroke-width="${dark ? .75 : 1.65}"/>
    ${marks ? `<path d="${marks}" fill="none" stroke-width="${dark ? .75 : 1.3}"/>` : ""}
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
