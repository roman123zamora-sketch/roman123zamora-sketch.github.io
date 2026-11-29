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
    halfFoot: 16.5,
    profile: `C32 62 34 54.5 34 49.5Q34 48 32.5 46.5
      A10.7 10.7 0 1 1 47.5 46.5Q46 48 46 49.5
      C46 54.5 48 62 51.5 62`
  },
  r: {
    halfFoot: 25,
    profile: `C25 62 26 57 26 53V41L20 36V24Q20 23 21 23
      H28V32H36V23H44V32H52V23H59Q60 23 60 24
      V36L54 41V53C54 57 55 62 60 62`,
    mark: "M26.5 36.5H53.5"
  },
  n: {
    halfFoot: 23,
    profile: `C27 62 31 55 36 51C40 47 43 42 43 36
      C38 40.5 33 41.5 27.5 42L21 46Q18.5 47.5 16 45.5
      L12 42Q10 40 12.5 37.5L27 24Q31 20 35.5 19
      L37 11.5Q37.5 10 39 11.5L47.5 19
      C64 25 69 40 61 54Q58 59 58 62`
  },
  b: {
    halfFoot: 18.5,
    profile: `C31.5 62 33 53 33.5 48Q33.7 45.5 31 44
      C24 40 25.5 33.5 28.5 28.5C32.5 22 36 17 38.8 11.5
      Q40 9.5 41.2 11.5C44 17 47.5 22 51.5 28.5
      C54.5 33.5 56 40 49 44Q46.3 45.5 46.5 48
      C47 53 48.5 62 53.5 62`,
    mark: "M34.5 35L45 26"
  },
  q: {
    halfFoot: 25,
    profile: `C25 62 29.5 55 29.5 49C29.5 43 26.5 39 23.5 35.5
      Q19 30 18.5 22Q18.2 20.5 17 19.5
      A4.2 4.2 0 1 1 23.5 18.5Q24 22.5 27 23
      Q30 23.5 31 16.2A4.1 4.1 0 1 1 37 16.5
      Q37 22.5 40 22.5Q43 22.5 43 16.5
      A4.1 4.1 0 1 1 49 16.2Q50 23.5 53 23
      Q56 22.5 56.5 18.5A4.2 4.2 0 1 1 63 19.5
      Q61.8 20.5 61.5 22Q61 30 56.5 35.5
      C53.5 39 50.5 43 50.5 49C50.5 55 55 62 60 62`,
    mark: "M25.5 28Q40 31.5 54.5 28"
  },
  k: {
    halfFoot: 24,
    profile: `C26 62 28 57 28.5 51L29.5 35
      Q30 29.5 35.5 27V17H27.5V10H35.5V4.5H44.5V10H52.5V17H44.5V27
      Q50 29.5 50.5 35L51.5 51C52 57 54 62 59 62`,
    mark: "M34 34Q40 36.5 46 34"
  }
};

function markerArtwork(piece, side) {
  const { halfFoot, profile, mark } = markerShapes[piece];
  const left = 40 - halfFoot;
  const right = 40 + halfFoot;
  const outline = `M${left + 5} 62${profile}
    Q${right} 63 ${right} 66.5V69Q${right} 72 ${right - 3} 72
    H${left + 3}Q${left} 72 ${left} 69V66.5Q${left} 63 ${left + 5} 62Z`;
  const ink = side === "black" ? "#b0b0b3" : "#202124";
  return `<svg class="marker-piece" xmlns="http://www.w3.org/2000/svg" width="80" height="80" viewBox="0 0 80 80"
      aria-hidden="true" focusable="false" stroke="${ink}" stroke-linecap="round" stroke-linejoin="round">
    <path d="${outline}" fill="${markerFills[side]}" stroke-width="${side === "black" ? 2 : 2.7}"/>
    ${mark ? `<path d="${mark}" fill="none" stroke-width="${side === "black" ? 1.7 : 2.15}"/>` : ""}
    ${piece === "n" ? `<ellipse cx="32.2" cy="26.7" rx="2.5" ry="1.6" fill="${ink}" stroke="none"/>` : ""}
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
