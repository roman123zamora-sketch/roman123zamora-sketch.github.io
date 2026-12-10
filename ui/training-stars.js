const puzzleStar = filled =>
  `<svg viewBox="0 0 16 16" aria-hidden="true" data-filled="${filled}"><path d="M8 1.6l1.98 4.1 4.52.64-3.28 3.17.78 4.49L8 11.86 4 14l.78-4.49L1.5 6.34l4.52-.64z"/></svg>`;
export const starDisplay = (filled = 0) => Array.from({ length: 3 }, (_, index) => puzzleStar(index < filled)).join("");

export const efficiencyStars = (moves, target) => Math.max(0, 3 - Math.max(0, moves - target));
