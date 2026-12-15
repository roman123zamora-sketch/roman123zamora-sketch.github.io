import { cardArt, iconColors } from "./icon-art.js";

const accent = iconColors.accent;
const icons = {
  completion: `
    <path d="m12 21-4 15 8-3 4 5 4-15m4-2 4 15-8-3-4 5-4-15" fill="${accent}"/>
    <path d="m20 3 11 5v12l-11 6-11-6V8Z" fill="${iconColors.face}"/>
    <path d="m14.5 14 3.5 3.5 7-7" fill="none" stroke-width="2.5"/>`,
  analysis: `
    <path d="m26 23 10 9a2.8 2.8 0 0 1-4 4L22 26Z" fill="${accent}"/>
    <circle cx="16.5" cy="16.5" r="12"/>
    <path d="M10 21.5v-4h4v4zm5.5 0V14h4v7.5zm5.5 0V10.5h4v11Z"
      fill="${accent}" stroke-width="1.4"/>`,
  editor: `
    <rect x="4" y="9" width="28" height="28" rx="2"/>
    <path d="M5 10h9v9H5zm9 9h9v9h-9zm9-9h8v9h-8zM5 28h9v8H5zm18 0h8v8h-8z"
      fill="${accent}" stroke="none"/>
    <path d="m15 27 2-7L31 5a2.5 2.5 0 0 1 4 4L21 25Z"/>
    <path d="m27 9 4 4 4-4a2.5 2.5 0 0 0-4-4Z" fill="${accent}"/>
    <path d="m15 27 2-7 4 5Z" fill="${accent}"/>`,
  import: `
    <path d="M7 4h15l8 8v24H7Z"/>
    <path d="M22 4v8h8" fill="${accent}"/>
    <path d="M12 15h6m-6 5h5m-5 5h5" fill="none" stroke-width="1.6"/>
    <path d="M23 17h10v7h5L28 34 18 24h5Z" fill="${accent}"/>`,
  trash: `
    <path d="M8.5 14h23l-2 20a2.5 2.5 0 0 1-2.5 2.5H13a2.5 2.5 0 0 1-2.5-2.5Z"/>
    <path d="M15 10V6.5A1.5 1.5 0 0 1 16.5 5h7A1.5 1.5 0 0 1 25 6.5V10Z"/>
    <rect x="5.5" y="10" width="29" height="6" rx="2" fill="${accent}"/>
    <path d="M15 21l.7 10M20 21v10m5-10-.7 10" fill="none" stroke-width="1.7"/>`,
  custom: `
    <path d="M19 31h16l2 5H3l2-5Z" fill="${accent}"/>
    <path d="M19 26c4-2 5-6 5-10a5.5 5.5 0 1 1 5 0c0 4 1 8 5 10v4H19Z" fill="${accent}"/>
    <path d="M6 27c4-2 5-6 5-10a6 6 0 1 1 5 0c0 4 1 8 5 10v4H6Z"/>
    <path d="M32 3v8m-4-4h8" fill="none" stroke-width="1.6"/>`
};

export const toolIcon = mode => cardArt(icons[mode]);
