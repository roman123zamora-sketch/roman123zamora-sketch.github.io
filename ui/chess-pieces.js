const names = { p: "pawn", n: "knight", b: "bishop", r: "rook", q: "queen", k: "king" };

const markerFills = {
  white: "#fff",
  black: "#000",
  red: "#d65369",
  blue: "#5499e8",
  yellow: "#f2bb43",
  green: "#59cb96"
};

// Each profile runs from the left shoulder to the right. The foot closes
// the silhouette on the same baseline for every piece.
const markerShapes = {
  p: {
    halfFoot: 17,
    profile: `C32 62 34 54 34 49
      Q34 47.5 32.5 46
      A10.6 10.6 0 1 1 47.5 46
      Q46 47.5 46 49C46 54 48 62 52 62`
  },
  r: {
    halfFoot: 25,
    profile: `C24.5 62 25 57 25 53V41L19 36V24Q19 23 20 23
      H28V32H37V23H43V32H52V23H60Q61 23 61 24
      V36L55 41V53C55 57 55.5 62 60 62`,
    mark: "M26 37H54"
  },
  n: {
    halfFoot: 23,
    profile: `C27 62 31 55 36 50C40 46 42 41 42 36.5
      C38 40.5 32.5 42 27.5 42L21 46Q18.5 47.5 16 45.5L11.5 41.5
      Q9.5 39.7 12 37L27 23.5Q31.5 19.5 35.5 19L36.5 11.5
      Q36.8 10 38.5 11.5L47.5 19
      C57 22.5 64 32 64 42C64 53 58 56.5 58 62`,
    mark: "M30.5 27Q32.5 25.6 34.5 26"
  },
  b: {
    halfFoot: 18,
    profile: `C31.5 62 33 53 33.5 47Q33.7 44.8 31.5 43.5
      C25 39.5 25.5 33.5 28.5 28.5C32 22.7 36.3 17 39 11.5
      Q40 9.5 41 11.5C43.7 17 48 22.7 51.5 28.5
      C54.5 33.5 55 39.5 48.5 43.5Q46.3 44.8 46.5 47
      C47 53 48.5 62 53 62`,
    mark: "M34.5 35L45.5 26"
  },
  q: {
    halfFoot: 25,
    profile: `C26 62 30 55 30 49C30 43 27 39 24 36
      C21 33 19 27 18.5 22Q18.3 20.5 17 19.5
      A4.7 4.7 0 1 1 24 18.5Q24 20.5 27 22
      C31.5 24.5 36.1 21 36.1 16.8
      A4.8 4.8 0 1 1 43.9 16.8
      C43.9 21 48.5 24.5 53 22Q56 20.5 56 18.5
      A4.7 4.7 0 1 1 63 19.5Q61.7 20.5 61.5 22
      C61 27 59 33 56 36C53 39 50 43 50 49
      C50 55 54 62 60 62`,
    mark: "M25 28Q40 32 55 28"
  },
  k: {
    halfFoot: 24,
    profile: `C26 62 28 56 28.5 50L29.5 35
      Q30 29.5 35.5 27V17H27V10H35.5V4H44.5V10H53V17H44.5V27
      Q50 29.5 50.5 35L51.5 50C52 56 54 62 59 62`,
    mark: "M34 34Q40 36.5 46 34"
  }
};

function markerArtwork(piece, side) {
  const { halfFoot, profile, mark } = markerShapes[piece];
  const left = 40 - halfFoot;
  const right = 40 + halfFoot;
  const outline = `M${left + 5} 62${profile}
    Q${right} 62 ${right} 67V69Q${right} 72 ${right - 3} 72
    H${left + 3}Q${left} 72 ${left} 69V67Q${left} 62 ${left + 5} 62Z`;
  const ink = side === "black" ? "#b9b9bb" : "#202124";
  return `<svg class="marker-piece" xmlns="http://www.w3.org/2000/svg" width="80" height="80" viewBox="0 0 80 80"
      aria-hidden="true" focusable="false" stroke="${ink}" stroke-linecap="round" stroke-linejoin="round">
    <path d="${outline}" fill="${markerFills[side]}" stroke-width="${side === "black" ? 2.2 : 2.95}"/>
    ${mark ? `<path d="${mark}" fill="none" stroke-width="${side === "black" ? 1.85 : 2.3}"/>` : ""}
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
