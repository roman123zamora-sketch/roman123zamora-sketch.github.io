const icons = {
  Bullet: '<g transform="rotate(42 20 20)"><path d="M20 5c5 2 8 7 8 12H12c0-5 3-10 8-12Z"/><path d="M12 17h16v15H12zM10 32h20v4H10z"/><path d="M16 21v7" fill="none"/></g>',
  Blitz: '<path d="M22 4 9 23h10l-2 14 14-21H21z"/>',
  Rapid: '<path d="M9 25C4 17 13 12 14 5c4 4 5 7 5 10 5-3 6-6 6-10 7 7 11 14 7 22" fill="#ad8561"/><circle cx="20" cy="25" r="12"/><path d="M20 17v8l5 3" fill="none"/>'
};

export const cardArt = drawing => `<svg class="time-art" viewBox="0 0 40 40" aria-hidden="true" fill="#cce9fc" stroke="#102e46" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${drawing}</svg>`;
export const timeIcon = name => cardArt(icons[name]);
export const personIcon = '<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="4.5" r="2.6"/><path d="M2 14a6 6 0 0 1 12 0z"/></svg>';
