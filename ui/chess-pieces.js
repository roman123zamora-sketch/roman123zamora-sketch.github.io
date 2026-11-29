const names = { p: "pawn", n: "knight", b: "bishop", r: "rook", q: "queen", k: "king" };

const palettes = {
  red: ["#ffd0c5", "#e17469", "#922c36", "#5b222a", "#ffdfd0"],
  blue: ["#c2e6ff", "#5c96dd", "#284f86", "#163454", "#dbf2ff"],
  yellow: ["#fff6c4", "#eabd55", "#a46c20", "#684418", "#fff6cd"],
  green: ["#c7f6d5", "#57b783", "#266548", "#204633", "#dcf9e6"]
};

let nextId = 0;

// Every profile meets the pedestal at the same plane so ranks align visually.
const teamProfiles = {
  p: {
    body: `<path d="M27 63c1-3 6-4 7-10l1-6h10l1 6c1 6 6 7 7 10Z"/>
      <path d="M32 45c0-2 3-3 8-3s8 1 8 3-3 4-8 4-8-2-8-4Z" fill="BEVEL"/>
      <circle cx="40" cy="34" r="11.4"/>`,
    light: "M33.8 32a7 7 0 0 1 5.6-4.9",
    inset: "M36.2 52c-.6 3-1.7 5.2-3.8 7"
  },
  r: {
    body: `<path d="M26 63c2-3 4-5 4.5-10l.5-17h18l.5 17c.5 5 2.5 7 4.5 10Z"/>
      <path d="M24 20q0-2 2-2h5v7h5v-7h8v7h5v-7h5q2 0 2 2v10c0 4-3 5-6 8H30c-3-3-6-4-6-8Z"/>
      <path d="M30 37q10 2 20 0v3q-10 2-20 0Z" fill="BEVEL"/>`,
    light: "M27 28v2c0 2 2 4 4 5",
    inset: "M37 45v8"
  },
  n: {
    body: `<path d="M25 63C28 55 34 51 38 44c2-3.5 3-7.2 2.5-10.6
      -1.4 2.8-3.5 5-6.5 6.2l-5.3 5.1c-1.8 1.7-4.5 2-6.5.6l-3.1-2.1
      c-1.8-1.3-2.3-3.4-1.1-5.2l8-11.2 2.3-5.5c1.5-3.5 4.5-5.7 8.2-6.4l.9-7.2
      q.2-1.3 1.3-.5l6 5.7c8.3 1.6 14.5 8.2 16.3 16.5 2.3 10.7-.9 24-6.4 33.6Z"/>
      <path d="M44.7 14.7c7.7 3.4 11.8 10.3 12.1 18.8.4 10.2-3.2 20.1-7.8 27.5
      h5.6c4.6-9.2 7.6-21.3 5.5-31.3-1.7-7.7-7.2-13.7-15.4-15Z" fill="BEVEL" stroke="none"/>
      <path d="M31 25.8q2-2 4.5-.7-1.8 2.6-4.5.7ZM21.2 38.9q1.3-1.9 3.2-1-.8 2.1-3.2 1Z" fill="EYE" stroke="none"/>`,
    light: "M21.8 35.9l6.2-9 2.3-5.2c1.2-2.4 3.6-4 6-4.5",
    inset: "M22 42q2.7 1.2 4.8-.9m10.3 14.8c5.2-6.2 8.3-13.1 9.1-20"
  },
  b: {
    body: `<path d="M26 63c1.6-4.5 5.7-7 6.5-13.2l1-9h13l1 9c.8 6.2 4.9 8.7 6.5 13.2Z"/>
      <path d="M29 44c0-2.3 4.5-3.7 11-3.7s11 1.4 11 3.7-4.5 4.2-11 4.2S29 46.3 29 44Z" fill="BEVEL"/>
      <path d="M39 11q1-1.3 2 0c2.5 3.4 5.1 7.3 7.1 11.5l-6.7 7 .6 2.4 8-5.1
      c1.7 3.7 2.5 6.8 2.2 9.4-.4 5.2-5.5 7.9-12.2 7.9s-11.8-2.7-12.2-7.9
      c-.4-4.8 3.1-11.9 5.7-16.2 1.8-3.1 3.7-6.2 5.5-9Z"/>`,
    light: "M31.1 33c1.2-5.4 3.7-10.9 7.4-16",
    inset: "M42 32l-2.6 2.1m-3.3 17.7c-.7 3.3-2.2 5.7-4.2 7.7"
  },
  q: {
    body: `<path d="M26 63c2-4.2 6.3-7 7.2-14.5l1.1-11.5h11.4l1.1 11.5c.9 7.5 5.2 10.3 7.2 14.5Z"/>
      <path d="M23 24q5.3 5.8 10.1 6.7 2-6.5 6.9-13.7 4.9 7.2 6.9 13.7 4.8-.9 10.1-6.7l-5 18
      c-1 4-5 6-12 6s-11-2-12-6Z"/>
      <path d="M29 40q11 4 22 0v3q-11 5-22 0Z" fill="BEVEL"/>
      <circle cx="22" cy="22" r="3"/><circle cx="40" cy="15" r="3.5"/><circle cx="58" cy="22" r="3"/>`,
    light: "M31 37q4 1.6 8.6 1.6",
    inset: "M42 25l3 8"
  },
  k: {
    body: `<path d="M36.5 20v-4h-5q-1.2 0-1.2-1.2v-3.6q0-1.2 1.2-1.2h5V5.5q0-1 1.2-1h4.6
      q1.2 0 1.2 1V10h5q1.2 0 1.2 1.2v3.6q0 1.2-1.2 1.2h-5v10h-7Z"/>
      <path d="M26 63c2-4 6-7 7-15h14c1 8 5 11 7 15Z"/>
      <path d="M40 25c4-4 8-6 13-4 6 2 7 8 4 13l-4 7c-1 2-1 3-1 5
      c-2 4-7 6-12 6s-10-2-12-6c0-2 0-3-1-5l-4-7c-3-5-2-11 4-13 5-2 9 0 13 4Z"/>
      <path d="M29 45q11 5 22 0v3q-11 6-22 0Z" fill="BEVEL"/>`,
    light: "M27 31c-1-3 1-6 4-6s5 1 7 3",
    inset: "M40 27v12"
  }
};

const pedestal = `<path d="M28 62h24c2 0 3 1.2 3 3v3H25v-3c0-1.8 1-3 3-3Z" fill="BEVEL"/>
      <path d="M26 67h28c2.3 0 3.8 1.6 3.8 3.7v1.1c0 1.7-1.3 2.7-3 2.7H25.2
        c-1.7 0-3-1-3-2.7v-1.1c0-2.1 1.5-3.7 3.8-3.7Z" fill="BEVEL"/>`;

// The standard set shares a flat baseline at y=72. Each silhouette is one closed path.
const markerShapes = {
  p: {
    outline: "M25 72Q23 72 23 70V66Q23 63 26 63H28C33 59 35 53 35.5 49C32.2 47.8 30 44.5 30 41A10 10 0 0 1 50 41C50 44.5 47.8 47.8 44.5 49C45 53 47 59 52 63H54Q57 63 57 66V70Q57 72 55 72Z"
  },
  r: {
    outline: "M17 72Q15 72 15 70V66Q15 63 18 63H21L25 58L26 42L20 37V24Q20 23 21 23H29V31H36V23H44V31H51V23H59Q60 23 60 24V37L54 42L55 58L59 63H62Q65 63 65 66V70Q65 72 63 72Z",
    mark: "M26 37H54"
  },
  n: {
    outline: "M19 72Q17 72 17 70V66Q17 63 20 63H24C27 54 36 51 38 42C34 44 31 45 27 45L22 48Q19 49 16 47L11 43Q9 41 11 39L24 28C28 24 31 23 35 22L36 13Q36 11 38 13L46 21C58 24 64 35 64 46C64 52 62 58 59 63H62Q65 63 65 66V70Q65 72 63 72Z",
    mark: "M24 40Q30 38 34 35"
  },
  b: {
    outline: "M22 72Q20 72 20 70V66Q20 63 23 63H26C32 58 35 52 35 46C28 44 25 39 27 33C29 25 35 20 39 13Q40 11 41 13C44 17 47 21 49 25L40 32L52 30C56 38 53 44 45 46C45 52 48 58 54 63H57Q60 63 60 66V70Q60 72 58 72Z"
  },
  q: {
    outline: "M16 72Q14 72 14 70V66Q14 63 17 63H21C28 58 31 51 31 43C24 36 20 27 17 18Q15 13 19 12Q22 11 25 15L33 25L36 11Q37 8 40 8Q43 8 44 11L47 25L55 15Q58 11 61 12Q65 13 63 18C60 27 56 36 49 43C49 51 52 58 59 63H63Q66 63 66 66V70Q66 72 64 72Z",
    mark: "M28 36Q40 40 52 36"
  },
  k: {
    outline: "M16 72Q14 72 14 70V66Q14 63 17 63H21C27 58 31 51 31 45C25 41 23 35 26 30C28 26 32 25 36 26V19H28V11H36V4H44V11H52V19H44V26C48 25 52 26 54 30C57 35 55 41 49 45C49 51 53 58 59 63H63Q66 63 66 66V70Q66 72 64 72Z",
    mark: "M32 42Q40 46 48 42"
  }
};

function markerArtwork(piece, side, id) {
  const { outline, mark } = markerShapes[piece];
  const dark = side === "black";
  return `<svg class="marker-piece" xmlns="http://www.w3.org/2000/svg" width="80" height="80" viewBox="0 0 80 80"
      aria-hidden="true" focusable="false" stroke-linecap="round" stroke-linejoin="round">
    <path d="${outline}" fill="${dark ? "#000" : "#fff"}" stroke="#000" stroke-width="2.4"/>
    ${dark ? `<defs><clipPath id="${id}"><path d="${outline}"/></clipPath></defs>
      <path d="${outline}" fill="none" stroke="#fff" stroke-width="2.4" clip-path="url(#${id})"/>` : ""}
    ${mark ? `<path d="${mark}" fill="none" stroke="${dark ? "#fff" : "#000"}" stroke-width="${dark ? 2.1 : 1.8}"/>` : ""}
  </svg>`;
}

function artwork(piece, side, id) {
  if (side === "white" || side === "black") return markerArtwork(piece, side, id);
  const [light, fill, shade, edge, detail] = palettes[side];
  const body = id + "-body";
  const bevel = id + "-bevel";
  const shadow = id + "-shadow";
  const profile = teamProfiles[piece];
  const base = pedestal.replaceAll("BEVEL", `url(#${bevel})`);
  const contours = profile.body.replaceAll("BEVEL", `url(#${bevel})`).replaceAll("EYE", side === "yellow" ? edge : detail);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="80" height="80" viewBox="0 0 80 80"
       preserveAspectRatio="xMidYMid meet" aria-hidden="true" focusable="false">
    <defs>
      <radialGradient id="${body}" cx="27%" cy="17%" r="86%">
        <stop stop-color="${light}"/>
        <stop offset=".55" stop-color="${fill}"/>
        <stop offset="1" stop-color="${shade}"/>
      </radialGradient>
      <linearGradient id="${bevel}" x1="18%" y1="0%" x2="78%" y2="100%">
        <stop stop-color="${light}"/>
        <stop offset=".37" stop-color="${fill}"/>
        <stop offset="1" stop-color="${shade}"/>
      </linearGradient>
      <radialGradient id="${shadow}">
        <stop stop-color="#111111" stop-opacity=".35"/>
        <stop offset="1" stop-color="#111111" stop-opacity="0"/>
      </radialGradient>
    </defs>
    <ellipse cx="40" cy="74.5" rx="20" ry="3" fill="url(#${shadow})"/>
    <g class="piece-finish" fill="url(#${body})" stroke="${edge}" stroke-width="1.25" stroke-linecap="round" stroke-linejoin="round">
      ${contours}
      ${base}
      <path d="${profile.light} M26 69.5h16" fill="none" stroke="${detail}" stroke-opacity=".44" stroke-width="1.45"/>
      <path d="${profile.inset}" fill="none" stroke="${edge}" stroke-width="1.65" stroke-opacity=".62"/>
    </g>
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
  wrapper.innerHTML = artwork(piece, side, id);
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
