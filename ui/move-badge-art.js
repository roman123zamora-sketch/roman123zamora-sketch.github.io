// The rim and enamel give the charms depth; the glyphs remain bold and
// recognizable at board size without requiring players to distinguish colors.
const finishes = {
  violet: ["#dfc9ff", "#685098", "#422c73", "#fff0ff"],
  gold: ["#ffe5a5", "#936a30", "#724b24", "#fff4cf"],
  red: ["#ffb0bc", "#a13d56", "#7a2b44", "#fff0f2"],
  amber: ["#ffd889", "#986322", "#744818", "#fff2d2"],
  green: ["#9ee4be", "#31745b", "#18523e", "#eaffed"],
  blue: ["#aaddff", "#356da7", "#214575", "#eefaff"],
  teal: ["#a7e5ed", "#317486", "#174f61", "#ebfdff"],
};
const dot = (x, y) => '<circle cx="' + x + '" cy="' + y + '" r="1.15" fill="currentColor" stroke="none"/>';
const query = x => '<path d="M' + (x - 2.15) + ' 9a2.25 2.25 0 0 1 4.4.45c0 2.25-2.25 2-2.25 4.2"/>' + dot(x, 18.1);
const bang = x => '<path d="M' + x + ' 6.7v7"/>' + dot(x, 18.15);
// A solid, filled center mark stays readable down to the phone-size medal.
const star = '<path data-symbol="star" d="M12 4.25 14.35 9l5.25.76-3.8 3.7.9 5.24L12 16.22l-4.7 2.48.9-5.24-3.8-3.7L9.65 9Z" fill="#fff2bc" stroke="#fff2bc" stroke-width="1.15"/>';
const thumbsUp = '<g data-symbol="thumbs-up" fill="currentColor" stroke="none">' +
  '<rect x="3.55" y="10.2" width="4.05" height="8.55" rx="1.12"/>' +
  '<path d="M9.1 10.4c1.9-1.65 2.85-3.85 3.05-5.4.1-.8.6-1.18 1.4-1.02 1.2.23 1.7 1.37 1.55 3.08l-.24 2.13h3.68c1.47 0 2.18.9 1.98 2.2l-.85 5.32c-.22 1.33-1.14 2.02-2.43 2.02h-3.68c-1.85 0-2.9-.37-4.46-1.23Z"/></g>';
const grades = {
  "Book Move": ["gold", '<path d="M12 7.45C9.5 5.7 7.4 5.5 4.5 6.4v10.9c2.5-.6 4.95-.25 7.5 1.35 2.55-1.6 5-1.95 7.5-1.35V6.4c-2.9-.9-5-.7-7.5 1.05Zm0 0v11.2"/>'],
  "Forced Move": ["teal", '<path d="M4.75 6.2v11.6m.4-5.8h14.3m-4.65-4.65 4.65 4.65-4.65 4.65"/>'],
  "Best Move": ["green", star],
  Excellent: ["green", thumbsUp],
  Good: ["green", '<path d="m5.4 12.55 4.1 4 8.95-9"/>'],
  Brilliant: ["blue", bang(9) + bang(15)],
  Tricky: ["violet", '<path data-symbol="forked-path" d="M12 20v-4.2c0-2.2-1.25-3.35-3.15-4.5L6 9.55V5.8m0 0L3.35 8.45M6 5.8l2.65 2.65m3.35 7.35c0-2.2 1.25-3.35 3.15-4.5L18 9.55V5.8m0 0-2.65 2.65M18 5.8l2.65 2.65"/>'],
  Great: ["blue", bang(12)],
  Miss: ["red", '<path d="m7.1 7.1 9.8 9.8m0-9.8-9.8 9.8"/>'],
  Blunder: ["red", query(8.7) + query(15.3)],
  Bad: ["red", query(12)],
  Inaccuracy: ["amber", query(8.75) + bang(16.05)],
};
export function moveBadgeArt(grade) {
  if (!Object.hasOwn(grades, grade)) return "";
  const [finish, glyph] = grades[grade];
  const [rim, face, shade, ink] = finishes[finish];
  return '<svg class="move-medal" viewBox="0 0 32 32" aria-hidden="true" focusable="false">' +
    '<path d="M8 2.6h16l5.4 5.5v12.35c0 2.9-1.85 4.65-4.35 5.8L16 30.1l-9.05-3.85c-2.5-1.15-4.35-2.9-4.35-5.8V8.1Z" fill="' + face + '" stroke="#101d2d" stroke-width="1.45" stroke-linejoin="round"/>' +
    '<path d="M9 4.3h14l4.6 4.7v10.7c0 2.6-1.2 3.95-3.9 5.2L16 28.1l-7.7-3.2c-2.7-1.25-3.9-2.6-3.9-5.2V9Z" stroke="' + rim + '" stroke-width="1.3" fill="' + shade + '" stroke-linejoin="round"/>' +
    '<path d="M9.6 6h12.8l3.4 3.45v3.25L6.2 16.15v-6.7Z" fill="' + face + '"/>' +
    '<g transform="translate(4.5 4.15) scale(.96)" color="' + ink + '" stroke="currentColor" stroke-width="2.15" stroke-linecap="round" stroke-linejoin="round" fill="none">' + glyph + '</g></svg>';
}
export const checkCharm = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="m12 2.5 9.5 5.5v8L12 21.5 2.5 16V8Z" fill="#802c4b" stroke="#ffb8c6" stroke-width="1.5"/><path d="M12 7v5.4m0 3v.35" fill="none" stroke="#fff0f5" stroke-width="2" stroke-linecap="round"/></svg>';
