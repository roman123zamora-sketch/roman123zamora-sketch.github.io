import { cardArt, iconColors, lineIcon } from "./icon-art.js";

const { face, accent, shade, glint } = iconColors;
const icons = {
  Bullet: '<path d="M9.5 24 6 20.4l3-6.9 8-1.7L25 7.4c4.2-2.2 8.5-2.5 11.5-2.5 0 3-.7 7.65-3.1 11.85l-6 8.25L26 32l-6.8 3.1-3.6-3.55Z" fill="' + accent + '"/>' +
    '<path d="M11.8 24.1c3.25-6.9 10.15-15.6 24.3-19.15-1.95 12.25-10.35 20.5-17.25 23.25Z" fill="' + face + '"/>' +
    '<path d="m11 27-3.1 1.65-3.5 7.15 7.75-3.1 1.65-3.4Z" fill="' + shade + '"/>' +
    '<path d="m19.7 15.2 4.1-3.35" stroke="' + glint + '" stroke-width="2" fill="none"/>' +
    '<circle cx="26.4" cy="15" r="3.4" fill="' + shade + '"/><path d="M25.35 14.1h1.6" stroke="' + glint + '" stroke-width="1.25"/>',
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
