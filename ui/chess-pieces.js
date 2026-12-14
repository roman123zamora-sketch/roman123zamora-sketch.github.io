const names = { p: "pawn", n: "knight", b: "bishop", r: "rook", q: "queen", k: "king" };

// The carved heads share a turned foot. Each piece keeps the same bottom edge.
const shapes = {
  k: {
    halfBase: 9, collar: 22,
    head: `Q17 21 19 20L20.6 18Q16.6 15.5 15.5 11.5C17.5 9.3 20.5 8.3 23.5 7.8V6H21.4
      Q20 6 20 4.8Q20 3.6 21.4 3.6H23.5V2.4Q23.5 1.3 25 1.3Q26.5 1.3 26.5 2.4
      V3.6H28.6Q30 3.6 30 4.8Q30 6 28.6 6H26.5V7.8C29.5 8.3 32.5 9.3 34.5 11.5
      C33.9 14.1 31.9 16.8 29.4 18L31 20Q33 21 30 22`,
    lines: "M16.5 11.8Q25 13.7 33.5 11.8M20.6 18Q25 19.1 29.4 18",
  },
  q: {
    halfBase: 9, collar: 23,
    head: `Q17 22 19.6 21C19.1 18 17.7 15.4 15.4 13.6Q17.7 12.2 20.6 14.8
      C21 12.7 22.2 11.2 24 10.5A2 2 0 1 1 26 10.5C27.8 11.2 29 12.7 29.4 14.8
      Q32.3 12.2 34.6 13.6C32.3 15.4 30.9 18 30.4 21Q33 22 30 23`,
    lines: "M20.6 14.7Q22.4 11.6 25 14.7Q27.6 11.6 29.4 14.7M19.5 20.3Q25 19.1 30.5 20.3",
  },
  b: {
    halfBase: 8.6, collar: 26,
    head: `Q17 25 19.7 24C16.3 22.7 16.1 19.3 18.6 16.8L23.6 12.1
      A2 2 0 1 1 26.4 12.1C28 13.9 29.7 15.6 29.4 17.5L25.5 21.2
      C28.3 21.1 30.3 19.4 31.5 17.2C33 19.7 32.9 22.4 30.3 24Q33 25 30 26`,
    lines: "M19.7 24Q25 24.8 30.3 24",
  },
  n: {
    halfBase: 8.6, collar: 35,
    head: `Q16 34 18.5 33Q19.7 27.7 16.6 22.1Q12.6 15.1 19.6 11.8
      Q21.3 9.8 25.6 9.1L25 11.6Q28.3 11.5 30.4 13.1Q33.6 14.6 36.5 13.2
      Q37.8 15.5 37.2 19.2Q34.4 18.3 32 19.2L28.3 20.7Q29.1 24.5 34.7 27.2
      Q35.2 30.7 33 33Q35 34 32 35`,
    lines: "M21.8 11.6L20.8 13.4Q16 16.5 18.6 22Q21.4 27.3 20.9 32.5M26.7 15.6L27.7 15.9M34.7 16.6L35.5 16.5M25.1 22Q27.4 21.7 28.3 20.7",
  },
  r: {
    halfBase: 8.6, collar: 27,
    head: `Q17 26 18.1 24.3L17.5 18H21V21.5H23.2V17.3H26.8V21.5H29V18H32.5
      L31.9 24.3Q33 26 30 27`,
    lines: "M18.1 24.3H31.9",
  },
  p: {
    halfBase: 7.2, halfStem: 4.2, collar: 31,
    head: `Q18.8 30 22 28.5A5.6 5.6 0 1 1 28 28.5Q30.7 30 29.2 31`,
    lines: "",
  },
};

function piecePaths(piece) {
  const { halfBase, halfStem = 5, collar, head, lines } = shapes[piece];
  const stemLeft = 25 - halfStem;
  const stemRight = 25 + halfStem;
  const left = 25 - halfBase;
  const right = 25 + halfBase;
  const shoulder = piece === "n" ? 38.5 : 38;
  const outline = `M${stemLeft} ${collar}${head}
    C${stemRight + .4} ${collar + 2} ${right - 3.5} ${shoulder - 2.4} ${right - 1.6} ${shoulder}
    Q${right + .6} ${shoulder + 1.8} ${right - .3} 40.4
    C${right + .3} 42 ${right + 1.2} 42.6 ${right + 2.2} 43.1
    C${right + 4.4} 44.3 ${right + 3} 46.5 25 46.5
    C${left - 3} 46.5 ${left - 4.4} 44.3 ${left - 2.2} 43.1
    C${left - 1.2} 42.6 ${left - .3} 42 ${left + .3} 40.4
    Q${left - .6} ${shoulder + 1.8} ${left + 1.6} ${shoulder}
    C${left + 3.5} ${shoulder - 2.4} ${stemLeft - .4} ${collar + 2} ${stemLeft} ${collar}Z`;
  const detail = `${lines}M${stemLeft} ${collar}Q25 ${collar + .9} ${stemRight} ${collar}
    M${left + .3} 40.4Q25 42.2 ${right - .3} 40.4
    M${left - 1.7} 43.5Q25 45.7 ${right + 1.7} 43.5`;
  return `<path d="${outline}"/><path d="${detail}" fill="none"/>`;
}

export const basicsPawnArt = piecePaths("p");

function markerArtwork(piece, side) {
  const dark = side === "black";
  const fill = dark ? "#28516b" : "#f1faff";
  return `<svg class="marker-piece" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 50 50"
      aria-hidden="true" focusable="false" fill="${fill}" stroke="#000" stroke-width="1.25"
      stroke-linecap="round" stroke-linejoin="round">${piecePaths(piece)}</svg>`;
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

const sideNames = { w: "white", b: "black" };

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
