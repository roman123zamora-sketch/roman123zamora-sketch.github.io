const names = { p: "pawn", n: "knight", b: "bishop", r: "rook", q: "queen", k: "king" };

// A broad highlight and a narrow reflected edge give the molded surfaces depth.
const finishes = {
  white: {
    body: ["#c5c5c5", "#ffffff", "#f4f4f4", "#bcbcbc", "#d5d5d5"],
    base: ["#b3b3b3", "#f8f8f8", "#dddddd", "#ababab", "#cccccc"]
  },
  black: {
    body: ["#161616", "#262626", "#1d1d1d", "#101010", "#202020"],
    base: ["#131313", "#2e2e2e", "#222222", "#131313", "#242424"]
  }
};
const lightStops = [0, .26, .48, .86, 1];
let pieceArtId = 0;

function surfaceLight(id, colors, x1, y1, x2, y2) {
  return `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}">
    ${colors.map((color, index) => `<stop offset="${lightStops[index]}" stop-color="${color}"/>`).join("")}
  </linearGradient>`;
}

// Drawn on a square grid with the same baseline for both playing sides.
const markerShapes = {
  p: {
    outline: `M14 45.5Q12.2 45.5 12.8 43.9L14.2 40.5Q14.7 39.4 16 39.4H17.3
      L20.8 33.7Q21.6 32.4 21.7 30.2
      A7.1 7.1 0 1 1 28.3 30.2Q28.4 32.4 29.2 33.7
      L32.7 39.4H34Q35.3 39.4 35.8 40.5L37.2 43.9Q37.8 45.5 36 45.5Z`
  },
  r: {
    outline: `M9.5 45.5Q8 45.5 8.6 44L10.1 40.4Q10.5 39.4 11.8 39.4H13.7
      L15 23L11.8 21Q11 20.5 11 19.5V12.2Q11 11.5 11.7 11.5H16.4
      Q17.1 11.5 17.1 12.2V14.9Q17.1 15.8 18 15.8H21Q21.9 15.8 21.9 14.9
      V12.2Q21.9 11.5 22.6 11.5H27.4Q28.1 11.5 28.1 12.2V14.9
      Q28.1 15.8 29 15.8H32Q32.9 15.8 32.9 14.9V12.2Q32.9 11.5 33.6 11.5H38.3
      Q39 11.5 39 12.2V19.5Q39 20.5 38.2 21L35 23L36.3 39.4H38.2
      Q39.5 39.4 39.9 40.4L41.4 44Q42 45.5 40.5 45.5Z`,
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
    outline: `M11.8 45.5Q10.3 45.5 10.9 44L12.4 40.4Q12.8 39.4 14.1 39.4H16.5
      Q17.2 39.4 17.6 38.8L21 32.8H17.9Q16.5 32.8 16.5 31.4V30.3
      Q16.5 29.1 17.7 29.1H18.3L15.3 24.2Q14.2 22.4 15.5 20.7
      L23.7 10Q25 8.3 26.3 10L29.4 14.1Q30 14.9 29.4 15.7
      L24.8 21.8Q24 23 25 23.7Q25.7 24.2 26.6 23.5L32.1 19
      Q32.7 18.5 33.2 19.2L34.5 20.7Q35.8 22.4 34.7 24.2L31.7 29.1H32.3
      Q33.5 29.1 33.5 30.3V31.4Q33.5 32.8 32.1 32.8H29L32.4 38.8
      Q32.8 39.4 33.5 39.4H35.9Q37.2 39.4 37.6 40.4L39.1 44Q39.7 45.5 38.2 45.5Z`,
    detail: "M19.7 29.7H30.3"
  },
  q: {
    outline: `M10.5 45.5Q9 45.5 9.6 44L11.2 40.4Q11.6 39.4 12.9 39.4H14.5
      Q15.3 39.4 15.6 38.7L18.7 30.3H17.4Q16.5 30.3 16.1 29.4L11.7 19.4
      A2.55 2.55 0 1 1 14.7 18.35L18.4 21.1Q19.3 21.8 20 20.8L23.45 15.65
      A2.7 2.7 0 1 1 26.55 15.65L30 20.8Q30.7 21.8 31.6 21.1L35.3 18.35
      A2.55 2.55 0 1 1 38.3 19.4L33.9 29.4Q33.5 30.3 32.6 30.3H31.3L34.4 38.7
      Q34.7 39.4 35.5 39.4H37.1Q38.4 39.4 38.8 40.4L40.4 44Q41 45.5 39.5 45.5Z`,
    detail: "M17.6 26.2H32.4"
  },
  k: {
    outline: `M9.8 45.5Q8.3 45.5 8.9 44L10.4 40.4Q10.8 39.4 12.1 39.4H14.2
      Q15 39.4 15.1 38.6L16.8 25.2L13.1 22.5Q12.4 22 12.4 21.2V19.5
      Q12.4 18.7 13.1 18.3L17.6 15.6Q18 15.4 18.6 15.4H22.9V11H18.5V7.5H22.9
      V4H27.1V7.5H31.5V11H27.1V15.4H31.4Q32 15.4 32.4 15.6L36.9 18.3
      Q37.6 18.7 37.6 19.5V21.2Q37.6 22 36.9 22.5L33.2 25.2L34.9 38.6
      Q35 39.4 35.8 39.4H37.9Q39.2 39.4 39.6 40.4L41.1 44Q41.7 45.5 40.2 45.5Z`,
    detail: "M18.6 24.3H31.4"
  }
};

// These surfaces follow each piece's form: the ball rolls away from the
// light, while cut faces catch it along the crown, mitre, or mane.
const sculpture = {
  p: {
    light: "M21.7 30.2A7.1 7.1 0 1 1 28.3 30.2Q25 31.5 21.7 30.2Z",
    focus: [22.8, 20.1, 9],
    fold: "M22 30.35Q25 31.65 28 30.35L28.3 32.4Q25 32.05 21.65 32.85Z"
  },
  r: {
    light: "M11.7 12.15H16.4V15Q16.4 16.5 18 16.5H21Q22.6 16.5 22.6 14.9V12.15H27.4V14.9Q27.4 16.5 29 16.5H32Q33.6 16.5 33.6 14.9V12.15H38.3V19.55H11.7Z",
    focus: [21.5, 13.2, 16],
    fold: "M15.1 22.5H34.9L34.65 26.15Q24.8 23.1 15.3 27Z"
  },
  n: {
    light: "M10.25 24.45L18.6 16.1Q21 13.95 24.35 13.1L25.25 9.55L28.9 13.18Q32.3 15.05 34.15 17.85Q29.45 16.23 26 18.25L20.2 23.1Q15.7 24.15 13.2 27.85Z",
    focus: [21.1, 15.6, 14],
    fold: "M29.15 15.15C36.55 17.64 40.75 23.85 40.35 30.75Q40 36.3 37.5 39.1H29.1Q35.4 34 35.1 27.7Q35.15 21 29.15 15.15Z"
  },
  b: {
    light: "M16 21.2L24.5 10.55Q25 9.8 25.55 10.55L28.8 14.6L24.2 21.4Q23 23 24.45 24.15L20.1 27.6L16 23.65Q15.2 22.5 16 21.2Z",
    focus: [21.2, 16.9, 11],
    fold: "M21.25 32.8H28.75L30.65 36Q25 33.7 19.8 35.45Z"
  },
  q: {
    light: "M12.65 20.05Q15.7 21.45 18.15 22.35Q19.4 22.9 20.5 21.45L25 16.2L30 22Q30.65 22.9 31.85 22.35L37.35 20.05L34.75 25.4Q25 23.6 15.25 25.4Z",
    focus: [22, 19.7, 13],
    fold: "M18.95 30.1H31.05L32 33.2Q25 31.1 18 33Z"
  },
  k: {
    light: "M13.5 19.1L18.1 16.15H23.65V10.25H19.25V8.2H23.65V4.75H26.35V8.2H30.75V10.25H26.35V16.15H31.9L36.5 19.1Q25 17.35 13.5 21.15Z",
    focus: [21.4, 13.3, 13],
    fold: "M16.95 25H33.05L33.55 29.95Q25 25.9 16.6 28.8Z"
  }
};

// A single seam defines the shoulder. A softer shift in fill marks the foot.
const plinths = {
  p: { shoulder: [16.1, 33.9], foot: [14, 36] },
  r: { shoulder: [11.9, 38.1], foot: [9.9, 40.1] },
  n: { shoulder: [12.1, 37.9], foot: [10.5, 39.5] },
  b: { shoulder: [14.2, 35.8], foot: [12.2, 37.8] },
  q: { shoulder: [13, 37], foot: [11, 39] },
  k: { shoulder: [12.2, 37.8], foot: [10.2, 39.8] }
};

function plinthArtwork(piece, dark, light) {
  const { shoulder: [left, right], foot: [footLeft, footRight] } = plinths[piece];
  return `<g class="marker-plinth">
    <path d="M${left} 39.45H${right}L${footRight} 42.5H${footLeft}Z"
      fill="url(#${light})" stroke="none"/>
    <path d="M${left} 39.45H${right}"
      fill="none" stroke="${dark ? "#414141" : "#a6a6a6"}" stroke-width=".82"/>
  </g>`;
}

function markerArtwork(piece, side) {
  const { outline, detail, darkDetail = detail } = markerShapes[piece];
  const dark = side === "black";
  const ink = dark ? "#636363" : "#191919";
  const marks = dark ? darkDetail : detail;
  const finish = finishes[side];
  const art = `piece-light-${++pieceArtId}`;
  const bodyLight = `${art}-body`;
  const baseLight = `${art}-base`;
  const shadow = `${art}-shadow`;
  const polish = `${art}-polish`;
  const recess = `${art}-recess`;
  const { light, fold, focus: [cx, cy, radius] } = sculpture[piece];
  const [left, right] = plinths[piece].foot;
  return `<svg class="marker-piece" xmlns="http://www.w3.org/2000/svg" width="49" height="49" viewBox="2 2 46 46"
      aria-hidden="true" focusable="false" shape-rendering="geometricPrecision" stroke="${ink}" stroke-linecap="round" stroke-linejoin="round">
    <ellipse class="marker-contact" cx="25.6" cy="45.9" rx="${(right - left) / 2 + 1.1}" ry="1.95"
      fill="url(#${shadow})" stroke="none"/>
    <path d="${outline}" fill="url(#${bodyLight})" stroke-width="${dark ? .55 : 1.3}"/>
    <g stroke="none">
      <path class="marker-specular" d="${light}" fill="url(#${polish})"/>
      <path d="${fold}" fill="url(#${recess})"/>
    </g>
    ${marks ? `<path d="${marks}" fill="none" stroke-width="${dark ? .85 : 1.05}"/>` : ""}
    ${plinthArtwork(piece, dark, baseLight)}
    ${piece === "n" ? `<ellipse cx="20.1" cy="19.05" rx="1.13" ry=".9" fill="${ink}" stroke="none"/>` : ""}
    <defs>
      ${surfaceLight(bodyLight, finish.body, 8, 13, 40, 29)}
      ${surfaceLight(baseLight, finish.base, left, 38, right, 43)}
      <radialGradient id="${polish}" gradientUnits="userSpaceOnUse" cx="${cx}" cy="${cy}" r="${dark ? radius * .76 : radius}">
        <stop stop-color="#ffffff" stop-opacity="${dark ? .12 : .88}"/>
        <stop offset=".4" stop-color="#ffffff" stop-opacity="${dark ? .045 : .34}"/>
        <stop offset="1" stop-color="#ffffff" stop-opacity="0"/>
      </radialGradient>
      <linearGradient id="${recess}" x1="0" y1="0" x2="0" y2="1">
        <stop stop-color="#000000" stop-opacity="${dark ? .4 : .21}"/>
        <stop offset="1" stop-color="#000000" stop-opacity="0"/>
      </linearGradient>
      <radialGradient id="${shadow}">
        <stop stop-color="#000000" stop-opacity=".42"/>
        <stop offset=".58" stop-color="#000000" stop-opacity=".17"/>
        <stop offset="1" stop-color="#000000" stop-opacity="0"/>
      </radialGradient>
    </defs>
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
