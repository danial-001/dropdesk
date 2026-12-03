import { readFileSync } from 'node:fs';

const css = readFileSync(new URL('../src/app/globals.css', import.meta.url), 'utf8');
const tokens = Object.fromEntries([...css.matchAll(/--([\w-]+): #(\p{ASCII_Hex_Digit}{6})\b/gu)].map(([, name, value]) => [name, value]));
function luminance(color) {
  const [red, green, blue] = color.match(/../g).map((pair) => {
    const value = Number.parseInt(pair, 16) / 255;
    return value <= .04045 ? value / 12.92 : ((value + .055) / 1.055) ** 2.4;
  });
  return .2126 * red + .7152 * green + .0722 * blue;
}
for (const [foreground, background] of [
  ['ink', 'paper'], ['ink', 'canvas'], ['muted', 'paper'], ['muted', 'canvas'],
  ['paper', 'navy-700'], ['paper', 'navy-900'], ['navy-900', 'lime-400'],
  ['ink', 'cream-50'], ['accepted', 'paper'], ['uploaded', 'paper'], ['changes', 'paper'],
]) {
  const values = [foreground, background].map((name) => luminance(tokens[name]));
  const ratio = (Math.max(...values) + .05) / (Math.min(...values) + .05);
  console.log(`${foreground} on ${background}: ${ratio.toFixed(2)}:1`);
  if (ratio < 4.5) process.exitCode = 1;
}
