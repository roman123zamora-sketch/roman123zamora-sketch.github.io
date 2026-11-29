const names = { p: "pawn", n: "knight", b: "bishop", r: "rook", q: "queen", k: "king" };

const markerFills = {
  white: "#fff",
  black: "#000",
  red: "#d65369",
  blue: "#5499e8",
  yellow: "#f2bb43",
  green: "#58bc82"
};

// Each profile runs from the left shoulder to the right. The foot closes
// the silhouette on the same baseline for every piece.
const markerShapes = {
  p: {
    halfFoot: 16,
    profile: `C33 62 35 54 35 49
      C35 47.8 34.4 47 33.5 46.2
      A10.5 10.5 0 1 1 46.5 46.2
      C45.6 47 45 47.8 45 49
      C45 54 47 62 51 62`
  },
  r: {
    halfFoot: 24,
    profile: `Q25 62 26 55L27 40 22 35V23Q22 22 23 22
      H29V32H37V22H43V32H51V22H57Q58 22 58 23
      V35L53 40 54 55Q55 62 59 62`
  },
  n: {
    halfFoot: 23,
    profile: `C28 62 29 54 34 49Q39 44 40 39
      C37 42 33 43 28 43L21 47Q18 48.5 15.5 46L11.5 42
      Q9.5 40 12 37.5L25 25Q29 21 35 20L36 12
      Q36.4 10.5 38 12L48 20C58 24 63 33 63 44
      C63 51 61 56 60 59Q59 62 58 62`
  },
  b: {
    halfFoot: 18,
    profile: `C31 62 34 54 35 48Q35.4 46 33.5 45
      C25 41 25 35 28 29C31 23 35.5 17 39 12
      Q40 10.5 41 12Q45 17 48 22
      L39 31Q38.3 31.8 39.5 31.6L52.5 27.5
      C58 36 54 42 46.5 45Q44.6 46 45 48
      C46 54 49 62 53 62`
  },
  q: {
    halfFoot: 24,
    profile: `C27 62 31 51 31 44Q31 41 28 38
      C23 33 19 23 16.5 16Q15.2 12 18.5 11
      Q22 10 24.5 14L32.5 24 36 11Q37 7 40 7
      Q43 7 44 11L47.5 24 55.5 14
      Q58 10 61.5 11Q64.8 12 63.5 16
      C61 23 57 33 52 38Q49 41 49 44C49 51 53 62 59 62`,
    mark: "M29 34Q40 38 51 34"
  },
  k: {
    halfFoot: 24,
    profile: `C26 62 31 53 31 48Q31 45 28.5 42.5
      C23 37 23 30 28 27Q31.5 24.5 36 26
      V18H27V11H36V4.5H44V11H53V18H44V26
      Q48.5 24.5 52 27C57 30 57 37 51.5 42.5
      Q49 45 49 48C49 53 54 62 59 62`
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
    <path d="${outline}" fill="${markerFills[side]}" stroke-width="3.4"/>
    ${mark ? `<path d="${mark}" fill="none" stroke-width="2.2"/>` : ""}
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
