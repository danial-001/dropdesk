import { z } from 'zod';

export const brandColor = z.string().trim().toUpperCase().regex(/^#[0-9A-F]{6}$/);
const navy = '#1B2847';
const white = '#FFFFFF';

function channels(color: string) {
  const hex = brandColor.parse(color);
  return [1, 3, 5].map((index) => Number.parseInt(hex.slice(index, index + 2), 16));
}

export function luminance(color: string) {
  const [r, g, b] = channels(color).map((channel) => {
    const scaled = channel / 255;
    return scaled <= 0.04045 ? scaled / 12.92 : ((scaled + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrast(a: string, b: string) {
  const x = luminance(a), y = luminance(b);
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

export function readableBrand(accent: string) {
  let background = brandColor.parse(accent);
  const whiteRatio = contrast(background, white);
  const navyRatio = contrast(background, navy);
  if (navyRatio >= 4.5 && navyRatio >= whiteRatio) return { background, foreground: navy, darkened: false };
  if (whiteRatio >= 4.5) return { background, foreground: white, darkened: false };

  const original = channels(background);
  for (let factor = 0.99; factor > 0; factor -= 0.01) {
    background = '#' + original.map((value) => Math.round(value * factor).toString(16).padStart(2, '0')).join('').toUpperCase();
    if (contrast(background, white) >= 4.5) break;
  }
  return { background, foreground: white, darkened: true };
}