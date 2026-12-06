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

// The profiles run from the left shoulder to the right shoulder. Each base
// closes its profile with the same chamfer angles on a common baseline.
const pieces = {
  p: {
    profile: "M16.9 38.7L20.65 32.3L21.25 29.55L18.75 27.65L17.5 24.5V21.6L19.2 18.65L22.1 16.95H27.9L30.8 18.65L32.5 21.6V24.5L31.25 27.65L28.75 29.55L29.35 32.3L33.1 38.7",
    width: 12.2,
    face: "M18.7 21.95L20.1 19.55L22.5 18.15H26.7L28.5 20.05L27.6 24.9L24.5 27.75L20 26.9L18.7 24.25Z",
    side: "M29.6 18.9L32 22V24.5L30.7 27.25L28.3 29.4L28.75 32.6L32 38.7H27.3L25.4 32L25.2 28.2L28.6 24.75Z"
  },
  r: {
    profile: "M13.15 38.7L14.7 23.2L10.8 21L9.85 19.85V11.9L10.55 11.2H16.6L17.3 11.9V15.4H21.2V11.9L21.9 11.2H28.1L28.8 11.9V15.4H32.7V11.9L33.4 11.2H39.45L40.15 11.9V19.85L39.2 21L35.3 23.2L36.85 38.7",
    width: 16.5,
    face: "M11 12.55H15.95V15.52L18.45 17.15H12.55L11 18.5ZM16.1 24L20.4 24.7L19.6 38.7H14.4Z",
    side: "M35.3 12H39.4V19.65L38.7 20.4L34.55 22.7L36.1 38.7H30.6L30.15 24.25L34.75 20.35Z",
    collar: "M13.35 20.8H36.65"
  },
  n: {
    profile: "M10.6 38.7L15.55 34.25Q20.65 30.35 22.25 25.3L17.85 26.4L14.2 29.6L11.3 29.1L7.7 25.45L8.05 23.75L16.55 15.3L22.2 12.35L23.95 7.25L25.15 6.85L28.15 11.4L30.4 10.2L32.3 13.45Q39.55 17.65 41.1 24.55Q43.2 31.65 38.6 38.7",
    width: 16.6,
    face: "M9.35 24L17.45 16.1L23.5 13L24.7 9.05L27.55 13.05L30.15 11.85L31.2 14.15L27.25 15.35L25 19.8L19.1 23.65L15.9 24.4L13.25 27.75L11.85 27.4L9.25 24.9Z",
    side: "M31.9 14.05Q38.65 18.15 40.35 25.1Q42.4 31.7 37.9 38.7H29.3Q35.3 34 34.55 26.4L30.4 20.1L27.65 17.3Z"
  },
  b: {
    profile: "M14.9 38.7L20.3 31.45H17.75L16.35 30.15V28.4L18.05 27.4L14.55 23.35L14.45 20.65L23.8 8.1H25.45L30.35 14L23.65 22.05L24.75 23.35L33.35 17.65L35.6 20.65L35.5 23.35L31.95 27.4L33.65 28.4V30.15L32.25 31.45H29.7L35.1 38.7",
    width: 14.5,
    face: "M15.8 20.9L24.35 9.3H24.9L27.2 12.3L20.3 21.55L20.85 25.3L19.4 26.15L15.8 22.9Z",
    side: "M32.7 19.15L34.7 21V23L31 27.85L32.9 28.8V29.95L31.7 30.8H28.6L33.8 38.7H28.15L25.4 29.7L26.75 27.2Z",
    collar: "M19.15 28.8H30.85"
  },
  q: {
    profile: "M13.9 38.7L18.1 29.7L15.4 28.65L10.4 17.35L10.75 15.6L12.6 14.95L14.25 15.7L18.55 20.85L22.85 12.05L24.1 10.85H25.9L27.15 12.05L31.45 20.85L35.75 15.7L37.4 14.95L39.25 15.6L39.6 17.35L34.6 28.65L31.9 29.7L36.1 38.7",
    width: 16.1,
    face: "M12.15 16.6L13.35 16.7L18.75 22.6L23.95 13.05L24.9 12.2L24.35 23.75L17.05 26.2Z",
    side: "M38.1 16.75L38.5 17.3L33.85 28.05L30.8 29.2L35 38.7H29.2L27.35 29.45L29.35 26.6L31.2 22.85Z",
    collar: "M17.1 26.45L21 27.2H29L32.9 26.45"
  },
  k: {
    profile: "M13.25 38.7L15.75 24.65L11.85 21.85V18.75L17.65 15.2H22.25V11.15H17.8V7.35H22.25V3.4H27.75V7.35H32.2V11.15H27.75V15.2H32.35L38.15 18.75V21.85L34.25 24.65L36.75 38.7",
    width: 16.8,
    face: "M12.95 19L18.1 16.25H23.45V10.25H18.85V8.35H23.45V4.35H25L24.25 17.05L18.25 21.35L12.95 21Z",
    side: "M27 12.2V15.95H32.1L37.2 19.25V21.4L33.4 24.2L35.85 38.7H29.45L28.35 25.55L31.8 21.75L31.4 19Z",
    collar: "M17.7 23.9H32.3"
  }
};

function baseOutline(width) {
  const right = 25 + width;
  const left = 25 - width;
  return `L${right - 2.35} 38.7L${right} 41.15V44.15L${right - 1.35} 45.5H${left + 1.35}L${left} 44.15V41.15L${left + 2.35} 38.7Z`;
}

function baseFaces(width, dark, light) {
  const left = 25 - width;
  const right = 25 + width;
  return `<g class="marker-plinth" stroke="none">
    <path d="M${left + 2.6} 38.95H${right - 2.6}L${right - .6} 41.2H${left + .6}Z" fill="url(#${light})"/>
    <path d="M${left + .55} 41.65H${right - .55}V43.95L${right - 1.55} 44.95H${left + 1.55}L${left + .55} 43.95Z" fill="${dark ? "#191919" : "#cbcbcb"}"/>
    <path d="M${left + 1.8} 42H${right - 2.65}L${right - 3.6} 43.95H${left + 2.6}Z" fill="url(#${light})"/>
    <path d="M${left + 1.3} 41.35H${right - 1.3}" fill="none" stroke="${dark ? "#393939" : "#929292"}" stroke-width=".72"/>
  </g>`;
}

function markerArtwork(type, side) {
  const { profile, width, face, side: flank, collar } = pieces[type];
  const outline = profile + baseOutline(width);
  const dark = side === "black";
  const ink = dark ? "#606060" : "#181818";
  const finish = finishes[side];
  const art = `piece-light-${++pieceArtId}`;
  const bodyLight = `${art}-body`;
  const baseLight = `${art}-base`;
  const facetLight = `${art}-facet`;
  const silhouette = `${art}-silhouette`;
  return `<svg class="marker-piece" xmlns="http://www.w3.org/2000/svg" width="49" height="49" viewBox="2 2 46 46"
      aria-hidden="true" focusable="false" shape-rendering="geometricPrecision"
      stroke="${ink}" stroke-linecap="round" stroke-linejoin="round">
    <path id="${silhouette}" d="${outline}" fill="url(#${bodyLight})" stroke-width="${dark ? .62 : 1.15}"/>
    <g clip-path="url(#${art}-clip)" stroke="none">
      <path class="marker-specular" d="${face}" fill="url(#${facetLight})"/>
      <path d="${flank}" fill="#000000" opacity="${dark ? .27 : .14}"/>
    </g>
    ${collar ? `<path d="${collar}" fill="none" stroke-opacity=".74" stroke-width="${dark ? .73 : .9}"/>` : ""}
    ${baseFaces(width, dark, baseLight)}
    ${type === "n" ? `<ellipse cx="20" cy="18.9" rx="1" ry=".77" fill="${dark ? "#858585" : "#181818"}" stroke="none"/>` : ""}
    <defs>
      <clipPath id="${art}-clip"><use href="#${silhouette}"/></clipPath>
      ${surfaceLight(bodyLight, finish.body, 8, 9, 42, 29)}
      ${surfaceLight(baseLight, finish.base, 25 - width, 39, 25 + width, 45)}
      <linearGradient id="${facetLight}" x1="0" y1="0" x2=".7" y2="1">
        <stop stop-color="#ffffff" stop-opacity="${dark ? .13 : .74}"/>
        <stop offset="1" stop-color="#ffffff" stop-opacity="${dark ? .025 : .18}"/>
      </linearGradient>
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
