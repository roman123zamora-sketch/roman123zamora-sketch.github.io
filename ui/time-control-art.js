import { cardArt, iconColors, lineIcon } from "./icon-art.js";

const { face, accent, shade, glint } = iconColors;
const icons = {
  Bullet: '<g transform="rotate(24 20 20)">' +
    '<path d="M13.15 19.5C8.7 21.75 7 26.1 7 30.65l7.9-3.2m11.95-7.95C31.3 21.75 33 26.1 33 30.65l-7.9-3.2" fill="' + shade + '"/>' +
    '<path d="M20 3.3c-4.45 3.4-7.15 8.55-7.15 15.35 0 4.35.95 7.5 2.5 10.15h9.3c1.55-2.65 2.5-5.8 2.5-10.15C27.15 11.85 24.45 6.7 20 3.3Z" fill="' + face + '"/>' +
    '<path d="M20 4.55c3.8 3.55 6.15 8.35 6.15 14.3 0 3.9-.8 6.85-2.1 8.95h-3.8c2.2-5.45 2.75-12.85-.25-23.25Z" fill="' + accent + '" stroke="none"/>' +
    '<path d="M16.1 27.9h7.8l-.7 4.05h-6.4Z" fill="' + shade + '"/>' +
    '<path d="M18.5 34.05c0 1.65.65 2.55 1.5 3.65.85-1.1 1.5-2 1.5-3.65" fill="#9cdbff" stroke="none"/>' +
    '<circle cx="20" cy="16.8" r="3.95" fill="' + shade + '"/>' +
    '<path d="M17.85 16.45c.15-.95.9-1.7 1.9-1.8" stroke="' + glint + '" stroke-width="1.15" fill="none"/></g>',
  Blitz: '<path d="M22.7 3.5 7.4 22.15H18l-1.45 14.35 16.1-20.2H22.15Z" fill="' + face + '" stroke-width="1.9"/>' +
    '<path d="M20.35 20.45h8.1L18.9 32.25Z" fill="' + accent + '" stroke="none"/>' +
    '<path d="m12.4 19.65 7.4-9.1" fill="none" stroke="' + accent + '" stroke-width="1.55"/>',
  Rapid: '<rect x="16.25" y="3.8" width="7.5" height="5.3" rx="1.2" fill="' + accent + '"/>' +
    '<path d="m29.15 9 2.2-2.35 3 2.95-2.35 2.45" fill="' + accent + '"/>' +
    '<circle cx="20" cy="22.75" r="13.1" fill="' + shade + '"/><circle cx="20" cy="22.75" r="9.8" fill="' + face + '" stroke-width="1.35"/>' +
    '<path d="M20 15.8v6.95l4.6 2.55m-11.15-5.5h1.3m12.25 3h1.3m-8.3 6.35v1.05" fill="none" stroke-width="1.55"/>' +
    '<circle cx="20" cy="22.75" r="1.33" fill="' + accent + '" stroke-width="1"/>',
};
export const timeIcon = name => cardArt(icons[name]);
export const personIcon = lineIcon("profile");
