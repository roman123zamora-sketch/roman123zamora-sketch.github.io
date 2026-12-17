// The rim and enamel give the charms depth; the glyphs remain bold and
// recognizable at board size without requiring players to distinguish colors.
const finishes = {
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
const trophy = '<path d="M7.2 4.7h9.6v4.8c0 3.15-2.16 5.65-4.8 5.65s-4.8-2.5-4.8-5.65ZM7.2 7H3.8v1.1a4.6 4.6 0 0 0 4.25 4.6M16.8 7h3.4v1.1a4.6 4.6 0 0 1-4.25 4.6M12 15.5v4m-3.05 1h6.1"/>';
const grades = {
  "Book Move": ["gold", '<path d="M12 7.45C9.5 5.7 7.4 5.5 4.5 6.4v10.9c2.5-.6 4.95-.25 7.5 1.35 2.55-1.6 5-1.95 7.5-1.35V6.4c-2.9-.9-5-.7-7.5 1.05Zm0 0v11.2"/>'],
  "Forced Move": ["teal", '<path d="M4.75 6.2v11.6m.4-5.8h14.3m-4.65-4.65 4.65 4.65-4.65 4.65"/>'],
  "Best Move": ["green", trophy],
  Excellent: ["green", '<path d="m4.7 12.5 3.2 3.15 6.85-6.85m-2.3 6.67 1.75 1.75 5.35-5.35"/>'],
  Good: ["green", '<path d="m5.4 12.55 4.1 4 8.95-9"/>'],
  Brilliant: ["blue", bang(9) + bang(15)],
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
