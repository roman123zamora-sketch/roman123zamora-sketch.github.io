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
    profile: `C32.5 62 34.5 53 34.5 48.5
      Q34.5 47 33 46
      A10.5 10.5 0 1 1 47 46
      Q45.5 47 45.5 48.5
      C45.5 53 47.5 62 51 62`
  },
  r: {
    halfFoot: 25,
    profile: `C24 62 26 57 26 52V39L20 34V23Q20 22 21 22
      H28V32H36V22H44V32H52V22H59Q60 22 60 23
      V34L54 39V52C54 57 56 62 60 62`
  },
  n: {
    halfFoot: 23,
    profile: `C26 62 29 56 34 52C39 48 41 43 41.5 37.5
      C37.5 42.5 32 43 27 43L21 46Q18 47.5 15.5 45L12 41.5
      Q10 39.5 12.5 37L28 22.5Q31 20 35 19L36.5 11.5
      Q37 9.5 39 11.5L48 19C60 24 65 34 64 45
      C63 55 58 58 58 62`
  },
  b: {
    halfFoot: 18,
    profile: `C31 62 33.5 54 33.5 48Q33.5 46 31.5 44.5
      C25 40 25 35 28.5 29C32 23 36 18 39 12
      Q40 10 41 12Q44.5 17 47.5 21.5
      L38.5 31Q37.5 32 39 31.7L51.5 27
      C57 34.5 56 40 48.5 44.5Q46.5 46 46.5 48
      C46.5 54 49 62 53 62`
  },
  q: {
    halfFoot: 25,
    profile: `C26 62 29 54 29 47C29 40 25.5 36 24 32
      Q23.5 31 21.5 30.5L19 18Q18.5 14 22.5 14
      Q25 14 28 17L31 20Q33.5 22.5 35.5 19L37 12
      Q40 6 43 12L44.5 19Q46.5 22.5 49 20
      L52 17Q55 14 57.5 14Q61.5 14 61 18
      L58.5 30.5Q56.5 31 56 32C54.5 36 51 40 51 47
      C51 54 54 62 60 62`,
    mark: "M28 26Q40 29 52 26"
  },
  k: {
    halfFoot: 24,
    profile: `C26 62 28 55 28.5 49L30.5 33
      Q31 28 36 26V17.5H27.5V10H36V4H44V10H52.5V17.5H44V26
      Q49 28 49.5 33L51.5 49C52 55 54 62 59 62`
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
    <path d="${outline}" fill="${markerFills[side]}" stroke-width="${side === "black" ? 2.5 : 3.4}"/>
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
