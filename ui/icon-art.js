// Native, resolution-independent art. A 24-unit grid for controls and a
// 40-unit grid for illustrations; no icon fonts, filters or shared SVG IDs.
const lines = {
  profile: '<circle cx="12" cy="7.3" r="3.5"/><path d="M4.5 21v-2a7.5 5.25 0 0 1 15 0v2Z"/><path d="M8.5 17h7" opacity=".5"/>',
  chess: '<rect x="3.25" y="3.25" width="17.5" height="17.5" rx="2.5"/><path d="M5 5h7v7H5zm7 7h7v7h-7Z" fill="currentColor" stroke="none" opacity=".35"/><path d="M12 3.5v17m-8.5-8.5h17"/>',
  rankings: '<path d="M3 20.25h18M4.25 20v-6.5h4.9V20m5.7 0v-9h4.9v9"/><path d="M9.15 20V8h5.7v12" fill="currentColor" fill-opacity=".2"/><path d="m12 2.25.45 1.3 1.3.45-1.3.45-.45 1.3-.45-1.3-1.3-.45 1.3-.45Z" fill="currentColor" stroke="none"/>',
  learn: '<path d="M12 6C9.15 3.95 6.7 3.5 3 4.5v14c3.2-.75 6.1-.4 9 1.5 2.9-1.9 5.8-2.25 9-1.5v-14C17.3 3.5 14.85 3.95 12 6Zm0 0v14"/><path d="M6.2 8.6c1.15 0 2.2.25 3.1.8m-3.1 3c1.15 0 2.2.25 3.1.8m5.4-3.8c.9-.55 1.95-.8 3.1-.8m-3.1 4.6c.9-.55 1.95-.8 3.1-.8" opacity=".55"/>',
  tools: '<path d="M3.5 6.5h6m4 0h7m-17 5.5h12m4 0h1m-17 5.5h2m4 0h11"/><circle cx="11.5" cy="6.5" r="2"/><circle cx="17.5" cy="12" r="2"/><circle cx="7.5" cy="17.5" r="2"/>',
  settings: '<path d="M10.2 3h3.6l.55 2.2 1.5.65 1.95-1.05 2.5 2.5-1.05 1.95.65 1.5 2.1.55v3.55l-2.1.55-.65 1.5 1.05 1.95-2.5 2.5-1.95-1.05-1.5.65-.55 2h-3.6l-.55-2-1.5-.65-1.95 1.05-2.5-2.5 1.05-1.95-.65-1.5-2.1-.55V11.3l2.1-.55.65-1.5-1.05-1.95 2.5-2.5 1.95 1.05 1.5-.65Z" transform="translate(1 .1) scale(.915)"/><circle cx="12" cy="12" r="3.1"/>',
  search: '<circle cx="10" cy="10" r="5.8"/><path d="m14.4 14.4 5.1 5.1m-12-9.2a2.6 2.6 0 0 1 2.6-2.6" opacity=".9"/>',
  flip: '<path d="M3.75 7.5h15.5m-3.8-3.7 3.8 3.7-3.8 3.7m4.8 5.3H4.75m3.8-3.7-3.8 3.7 3.8 3.7"/>',
  edit: '<path d="m4.3 15.9-.65 4.45 4.45-.65L19.6 8.2a2.7 2.7 0 0 0-3.8-3.8Zm9.6-9.6 3.8 3.8M4.3 15.9l3.8 3.8"/>',
  back: '<path d="M20 12H4.5m5.7-5.7L4.5 12l5.7 5.7"/>',
  forward: '<path d="M4 12h15.5m-5.7-5.7 5.7 5.7-5.7 5.7"/>',
  close: '<path d="m6 6 12 12m0-12L6 18"/>',
  check: '<path d="m5 12 4.6 4.6L19.5 7"/>',
  reset: '<path d="M5 10a7.4 7.4 0 1 1 .65 6.6M5 5v5.25h5.25"/>',
  adaptive: '<path d="M4 18.5h16M5.2 15l5-5 3.25 3.2L19 7.5M14.5 7.5H19V12"/>',
  challenge: '<path d="M4.5 20V6.5L9 5l3 1.5L16.5 5 20 6.5v9L16.5 14 12 15.5 9 14l-4.5 1.5"/>',
  battle: '<path d="m5 3 5.25 2.3 9.9 10-2.95 3-10-9.95Zm14 0-5.25 2.3L11.4 8m-2.6 2.7-5 5 2.95 3 5.25-5.25m2.7 6.3 4.65-4.65m-12 4.65-4.65-4.65m17.4 3.9 1.5 1.5m-17.25-1.5-1.5 1.5"/>',
};
export function lineIcon(name) {
  return Object.hasOwn(lines, name) ? '<svg class="ui-glyph" viewBox="0 0 24 24" aria-hidden="true" focusable="false" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">' + lines[name] + '</svg>' : "";
}
export const searchIcon = lineIcon("search");
export const flipIcon = lineIcon("flip");

export const iconColors = {
  face: "#e9f5ff", accent: "#8ab9dc", shade: "#4f7fa4", glint: "#fbfdff", ink: "#102a43",
};
export function cardArt(drawing) {
  return drawing ? '<svg class="time-art" viewBox="0 0 40 40" aria-hidden="true" focusable="false" fill="' + iconColors.face + '" stroke="' + iconColors.ink + '" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">' + drawing + '</svg>' : "";
}

export const appleIcon = '<svg viewBox="0 0 40 40" aria-hidden="true" focusable="false" stroke-linecap="round" stroke-linejoin="round">' +
  '<path d="M20 13c-3.9-4.9-13.3-3.9-15.2 3.3C2.6 24.5 8.6 36 15.6 36c1.8 0 3.05-.95 4.4-.95s2.65.95 4.4.95C31.4 36 37.4 24.5 35.2 16.3 33.3 9.1 23.9 8.1 20 13Z" fill="#cb304d" stroke="#442035" stroke-width="1.7"/>' +
  '<path d="M20 14c-3.6-4-11.4-3.2-13.4 2.2-1.9 5.1 2.7 10.1 8.1 8.8 5.4-1.2 9.9-8.1 13.9-8.7 2.1-.35 3.55.15 4.8 1.2-1.3-5.9-8.9-7-13.4-3.5Z" fill="#f46877"/>' +
  '<path d="M34.5 21.6c-1.1 6.5-5.2 13.5-10 13.5-1.7 0-3.2-1-4.5-1s-2.7 1-4.5 1c-3.8 0-7.65-4.45-9.1-8.6 3.2 4.1 6.4 5.2 10.1 4.55 2.95-.5 4.4-.4 7.05-.3 5.1.1 8.55-4.35 10.95-9.15Z" fill="#a32042"/>' +
  '<path d="M20 13c-1.2-4 .2-7.2 2.9-10.1" fill="none" stroke="#513629" stroke-width="2.1"/>' +
  '<path d="M22.4 10c.6-4.7 5.1-7.7 10.75-6.25-1.5 4.55-5.05 7.05-10.75 6.25Z" fill="#8ecf8c" stroke="#254b46" stroke-width="1.3"/>' +
  '<path d="M24.1 8.7c1.6-1.7 3.45-2.8 5.95-3.5M8.65 19.45c.4-2.2 1.7-3.7 3.5-4.35" fill="none" stroke="#fff6e9" stroke-width="1.6" opacity=".84"/></svg>';

const heartPath = "M8 14.1 2.55 9C-1.4 5.4 1.85 1.1 5 2.75 6.2 3.37 7 4.2 8 5.2c1-1 1.8-1.83 3-2.45 3.15-1.65 6.4 2.65 2.45 6.25Z";
export const heartIcon = filled =>
  '<svg viewBox="0 0 16 16" aria-hidden="true" focusable="false" data-filled="' + filled + '"><path d="' + heartPath + '"/>' +
  (filled ? '<path d="M3.15 6.25c0-1.1.52-1.65 1.35-1.65" fill="none" stroke="#ffe0e5" stroke-width="1.05" stroke-linecap="round"/>' : "") + '</svg>';
export const brokenHeart = '<svg viewBox="-3 -2 22 21" aria-hidden="true" focusable="false" data-filled="true">' +
  '<path d="m7.7 13.8-5.4-5C-1.3 5.4 1.9 1.2 5 2.7L7.8 5l-1.7 3 2 1.4Z"/>' +
  '<path d="m8.5 13.8.9-4.5L7.7 8l2.2-3.3 1.1-2c3.15-1.65 6.4 2.65 2.45 6.25Z"/></svg>';
