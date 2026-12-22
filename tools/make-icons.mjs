// Draws the home screen icons from public/icon.svg. Run it after changing that file.
//   node tools/make-icons.mjs
import { readFileSync } from 'node:fs';
import { chromium } from 'playwright-core';

const svg = readFileSync('public/icon.svg', 'utf8');
// Phones cut their own corners, and a transparent corner turns black on an iPhone.
const square = svg.replace(' rx="15"', '');
// Android may crop a maskable icon to its middle 80 percent.
const padded = square.replace('<g ', '<g transform="translate(32 32) scale(0.78) translate(-32 -33)" ');

const browser = await chromium.launch({ channel: 'chrome' });
for (const [name, size, art] of [
	['apple-touch-icon', 180, square],
	['icon-192', 192, svg],
	['icon-512', 512, svg],
	['icon-maskable', 512, padded],
]) {
	const page = await browser.newPage({ viewport: { width: size, height: size } });
	await page.setContent(`<style>body { margin: 0 } svg { display: block; width: 100vw }</style>${art}`);
	await page.screenshot({ path: `public/${name}.png`, omitBackground: true });
	await page.close();
}
await browser.close();
