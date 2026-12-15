const puzzleStar = filled =>
  `<svg viewBox="0 0 16 16" aria-hidden="true" data-filled="${filled}"><path d="M8 1.5 10 5.7l4.5.7-3.25 3.2.75 4.5L8 12l-4 2.1.75-4.5L1.5 6.4 6 5.7Z"/></svg>`;
export const starDisplay = (filled = 0) => Array.from({ length: 3 }, (_, index) => puzzleStar(index < filled)).join("");

export const efficiencyStars = (moves, target) => Math.max(0, 3 - Math.max(0, moves - target));
