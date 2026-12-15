import { cardArt, iconColors } from "./icon-art.js";

const icons = {
  Bullet: `<path d="M8 31 12 20C18 9 28 5 35 5c0 8-5 18-15 24l-12 2Z"/>
    <path d="m12 20-6 2-2 7 7-2m9 2-2 6-7 2 2-7" fill="${iconColors.accent}"/>
    <circle cx="26" cy="14" r="3.2" fill="${iconColors.accent}"/>`,
  Blitz: `<path d="M21 3 7 23h11l-1 14 16-21H22z"/><path d="m10 22 10-2-2 14 3-13" fill="${iconColors.accent}" stroke="none"/>`,
  Rapid: `<path d="M16 4h8v5h-8zM28 9l3-3 3 3-3 3" fill="${iconColors.accent}"/>
    <circle cx="20" cy="23" r="13"/><path d="M20 15v8l5 3" fill="none"/><circle cx="20" cy="23" r="1.3" fill="${iconColors.accent}"/>`
};

export const timeIcon = name => cardArt(icons[name]);
export const personIcon = '<svg viewBox="0 0 16 16" aria-hidden="true"><circle cx="8" cy="4.5" r="2.6"/><path d="M2 14a6 6 0 0 1 12 0z"/></svg>';
