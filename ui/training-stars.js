const puzzleStar = filled =>
  '<svg viewBox="0 0 16 16" aria-hidden="true" focusable="false" data-filled="' + filled + '">' +
  '<path d="M8 1.5 10 5.68l4.57.68-3.35 3.2.77 4.53L8 11.96l-3.99 2.13.77-4.53-3.35-3.2L6 5.68Z"/>' +
  (filled ? '<path d="M8 3.1 6.47 6.35l-2.62.43L8 7.72Z" fill="#fff2c7" stroke="none"/>' : "") + '</svg>';
export const starDisplay = (filled = 0) => Array.from({ length: 3 }, (_, index) => puzzleStar(index < filled)).join("");

export const efficiencyStars = (moves, target) => Math.max(0, 3 - Math.max(0, moves - target));
