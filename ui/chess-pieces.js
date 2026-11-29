const names = { p: "pawn", n: "knight", b: "bishop", r: "rook", q: "queen", k: "king" };

const markerColors = {
  white: { fill: "#fff", ink: "#000" },
  black: { fill: "#000", ink: "#fff", rim: "#fff", outline: "#000" },
  red: { fill: "#d64c58", ink: "#270d13", rim: "#ffd1d3" },
  blue: { fill: "#4f96eb", ink: "#112841", rim: "#d6ecff" },
  yellow: { fill: "#f4ca4d", ink: "#3e2b0c", rim: "#fff2bc" },
  green: { fill: "#5db982", ink: "#153623", rim: "#d8f6e2" }
};

let nextId = 0;

// All six sides share the same smooth outlines and flat baseline.
const markerShapes = {
  p: {
    outline: `M25 72Q23 72 23 70V66Q23 63 26 63H27
      C31 63 34 57 35 51Q35.3 49.5 34 48.5
      A10 10 0 1 1 46 48.5Q44.7 49.5 45 51C46 57 49 63 53 63H54Q57 63 57 66V70Q57 72 55 72Z`
  },
  r: {
    outline: `M17 72Q15 72 15 70V66Q15 63 18 63H20Q22 63 24 59L25 43Q25 42 24 41L21 38Q20 37 20 36V24
      Q20 23 21 23H29V31H36V23H44V31H51V23H59
      Q60 23 60 24V36Q60 37 59 38L56 41Q55 42 55 43L56 59Q58 63 60 63H62Q65 63 65 66V70Q65 72 63 72Z`,
    mark: "M26 37H54"
  },
  n: {
    outline: `M19 72Q17 72 17 70V66Q17 63 20 63H22C26 63 28 55 33 50Q37 46 38 42C34 44 31 45 28 45
      Q26 45 24 47Q19 51 15 47L11 43Q9 41 11 39L24 28Q29 23 35 22L36 13Q36 11 38 13L45 20
      Q46 21 48 21.5C58 25 64 34 64 46C64 52 62 58 60 61Q59 63 62 63Q65 63 65 66V70Q65 72 63 72Z`,
    mark: "M24 40Q30 38 34 35"
  },
  b: {
    outline: `M22 72Q20 72 20 70V66Q20 63 23 63H25C30 63 34 54 35 48Q35.2 46.5 33.5 45.6
      C27 42 25 39 27 33C29 25 35 20 39 13Q40 11 41 13C44 17 47 21 49 25L41 31Q40 32 41.5 31.7
      L51 30Q52 29.8 52.5 31C56 38 53 43 46.5 45.6Q44.8 46.5 45 48C46 54 50 63 55 63H57Q60 63 60 66V70Q60 72 58 72Z`
  },
  q: {
    outline: `M16 72Q14 72 14 70V66Q14 63 17 63H20C26 63 31 51 31 45Q31 43 29.5 41.5
      C23 35 20 27 17 18Q15 13 19 12Q22 11 25 15L33 25L36 11Q37 8 40 8Q43 8 44 11
      L47 25L55 15Q58 11 61 12Q65 13 63 18C60 27 57 35 50.5 41.5Q49 43 49 45C49 51 54 63 60 63H63Q66 63 66 66V70Q66 72 64 72Z`,
    mark: "M28 36Q40 40 52 36"
  },
  k: {
    outline: `M16 72Q14 72 14 70V66Q14 63 17 63H20C26 63 30.5 53 31 47Q31.2 45.5 29.5 44C24 40 23 35 26 30
      C28 26 32 25 36 26V19H28V11H36V4H44V11H52V19H44V26
      C48 25 52 26 54 30C57 35 56 40 50.5 44Q48.8 45.5 49 47C49.5 53 54 63 60 63H63Q66 63 66 66V70Q66 72 64 72Z`,
    mark: "M32 42Q40 46 48 42"
  }
};

function markerArtwork(piece, side, id) {
  const { outline, mark } = markerShapes[piece];
  const { fill, ink, rim, outline: stroke = ink } = markerColors[side];
  return `<svg class="marker-piece" xmlns="http://www.w3.org/2000/svg" width="80" height="80" viewBox="0 0 80 80"
      aria-hidden="true" focusable="false" stroke-linecap="round" stroke-linejoin="round">
    <path d="${outline}" fill="${fill}" stroke="${stroke}" stroke-width="2.4"/>
    ${rim ? `<defs><clipPath id="${id}"><path d="${outline}"/></clipPath></defs>
      <path d="${outline}" fill="none" stroke="${rim}" stroke-width="2.2" clip-path="url(#${id})"/>` : ""}
    ${mark ? `<path d="${mark}" fill="none" stroke="${ink}" stroke-width="${side === "black" ? 2.1 : 1.8}"/>` : ""}
  </svg>`;
}

export function createChessPiece(type, side, theme = "classic") {
  const piece = type.toLowerCase();
  const wrapper = document.createElement("span");
  wrapper.className = "chess-piece";
  wrapper.dataset.pieceSide = side;
  wrapper.dataset.art = `${piece}-${side}`;
  wrapper.dataset.artTheme = theme;
  const id = `piece-${++nextId}`;
  wrapper.innerHTML = markerArtwork(piece, side, id);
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
