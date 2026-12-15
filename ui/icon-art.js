export const iconColors = {
  face: "#d8efff",
  accent: "#83b9da",
  ink: "#102e46",
  leaf: "#86baa5",
  fruit: "#ef414f",
};

export function cardArt(drawing, { viewBox = "0 0 40 40", outline = false } = {}) {
  return `<svg class="time-art" viewBox="${viewBox}" aria-hidden="true" fill="${outline ? "none" : iconColors.face}"
    stroke="${outline ? iconColors.face : iconColors.ink}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${drawing}</svg>`;
}

export const searchIcon = '<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="6.6" cy="6.6" r="4.15"/><path d="m9.7 9.7 3.6 3.6"/></svg>';

export const flipIcon = '<svg viewBox="0 0 16 16" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.45" stroke-linecap="round" stroke-linejoin="round"><path d="M2 5h11m-3-3 3 3-3 3m4 3H3m3-3-3 3 3 3"/></svg>';

export const appleIcon = `<svg viewBox="0 0 32 32" aria-hidden="true" stroke="${iconColors.ink}" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">
  <path d="M16 10c5-4 12-1 12 6 0 6-4 12-8 12-2 0-3-1-4-1s-2 1-4 1c-4 0-8-6-8-12 0-7 7-10 12-6Z" fill="${iconColors.fruit}"/>
  <path d="M16 10c-.6-2.6.2-5 1.8-7" fill="none"/>
  <path d="M18 7.7c.4-3.1 3.4-5.2 7.4-4.7-.8 3.2-3.5 5.2-7.4 4.7Z" fill="${iconColors.leaf}"/>
  <path d="M8.4 15.3c.5-1.5 1.5-2.3 2.9-2.7" fill="none" stroke="${iconColors.face}"/>
  </svg>`;

export const heartPath = "M8 14.1 2 8.4C-1.1 5.4 3.2 1 6.2 3.7L8 5.3l1.8-1.6C12.8 1 17.1 5.4 14 8.4Z";
