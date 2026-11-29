/**
 * Per-video colour palettes. Claude picks a family (and a small accent
 * shift); this file turns that into exact colours using OKLCH, so every
 * palette has predictable lightness and readable text.
 */
import type {PaletteFamily, Tone} from './schema';

export type Palette = {
	/** Deepest background */
	bg0: string;
	/** Raised background / horizon */
	bg1: string;
	/** Mid tone for shapes */
	mid: string;
	/** Main brand-ish colour of this video */
	primary: string;
	/** Highlight colour for emphasis words and glows */
	accent: string;
	/** Soft version of accent for glows */
	glow: string;
	/** Caption text */
	text: string;
	/** Secondary text */
	textDim: string;
	/** Danger / heat colour */
	danger: string;
	/** Cold / water colour */
	water: string;
	/** Land / ground colour */
	land: string;
	/** Hues kept for procedural tinting */
	hue: number;
	accentHue: number;
};

type FamilyDef = {
	hue: number; // background hue
	chroma: number; // background chroma
	accentHue: number;
	accentChroma: number;
	waterHue: number;
	landHue: number;
};

const FAMILIES: Record<PaletteFamily, FamilyDef> = {
	abyss: {hue: 250, chroma: 0.06, accentHue: 200, accentChroma: 0.14, waterHue: 230, landHue: 160},
	inferno: {hue: 25, chroma: 0.05, accentHue: 55, accentChroma: 0.18, waterHue: 220, landHue: 35},
	glacier: {hue: 235, chroma: 0.04, accentHue: 190, accentChroma: 0.11, waterHue: 215, landHue: 200},
	dune: {hue: 60, chroma: 0.04, accentHue: 80, accentChroma: 0.15, waterHue: 210, landHue: 65},
	nebula: {hue: 300, chroma: 0.07, accentHue: 330, accentChroma: 0.17, waterHue: 260, landHue: 290},
	toxic: {hue: 150, chroma: 0.04, accentHue: 125, accentChroma: 0.2, waterHue: 175, landHue: 130},
	eclipse: {hue: 270, chroma: 0.02, accentHue: 70, accentChroma: 0.16, waterHue: 240, landHue: 50},
	storm: {hue: 240, chroma: 0.03, accentHue: 95, accentChroma: 0.17, waterHue: 225, landHue: 140},
	verdant: {hue: 160, chroma: 0.05, accentHue: 95, accentChroma: 0.16, waterHue: 205, landHue: 140},
	bloodmoon: {hue: 15, chroma: 0.07, accentHue: 5, accentChroma: 0.16, waterHue: 250, landHue: 20},
};

// ---------- OKLCH -> sRGB ----------
const clamp01 = (x: number) => Math.min(1, Math.max(0, x));

const linearToSrgb = (c: number) =>
	c <= 0.0031308 ? 12.92 * c : 1.055 * Math.pow(c, 1 / 2.4) - 0.055;

export const oklchToRgb = (l: number, c: number, hDeg: number): [number, number, number] => {
	const h = (hDeg * Math.PI) / 180;
	const a = c * Math.cos(h);
	const b = c * Math.sin(h);
	const l_ = l + 0.3963377774 * a + 0.2158037573 * b;
	const m_ = l - 0.1055613458 * a - 0.0638541728 * b;
	const s_ = l - 0.0894841775 * a - 1.291485548 * b;
	const L = l_ ** 3;
	const M = m_ ** 3;
	const S = s_ ** 3;
	const r = 4.0767416621 * L - 3.3077115913 * M + 0.2309699292 * S;
	const g = -1.2684380046 * L + 2.6097574011 * M - 0.3413193965 * S;
	const bl = -0.0041960863 * L - 0.7034186147 * M + 1.707614701 * S;
	return [clamp01(linearToSrgb(r)), clamp01(linearToSrgb(g)), clamp01(linearToSrgb(bl))];
};

const toHex = (rgb: [number, number, number]) =>
	'#' +
	rgb
		.map((v) =>
			Math.round(v * 255)
				.toString(16)
				.padStart(2, '0'),
		)
		.join('');

export const oklch = (l: number, c: number, h: number) => toHex(oklchToRgb(l, c, h));

/** Parse #rrggbb into 0..1 channels. */
export const hexToRgb = (hex: string): [number, number, number] => {
	const m = hex.replace('#', '');
	return [0, 2, 4].map((i) => parseInt(m.slice(i, i + 2), 16) / 255) as [number, number, number];
};

/** WCAG relative luminance */
export const luminance = ([r, g, b]: [number, number, number]) => {
	const f = (c: number) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
	return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
};

export const contrastRatio = (l1: number, l2: number) =>
	(Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);

/** Mix two hex colours. */
export const mix = (a: string, b: string, t: number) => {
	const ra = hexToRgb(a);
	const rb = hexToRgb(b);
	return toHex(ra.map((v, i) => v + (rb[i] - v) * t) as [number, number, number]);
};

/** Hex colour with alpha as rgba() string. */
export const alpha = (hex: string, a: number) => {
	const [r, g, b] = hexToRgb(hex);
	return `rgba(${Math.round(r * 255)},${Math.round(g * 255)},${Math.round(b * 255)},${a})`;
};

export const makePalette = (family: PaletteFamily, accentShift = 0): Palette => {
	const f = FAMILIES[family];
	const ah = (f.accentHue + accentShift + 360) % 360;
	// circular mean of background and accent hue, weighted to the background
	const toRad = (d: number) => (d * Math.PI) / 180;
	const gx = 0.7 * Math.cos(toRad(f.hue)) + 0.3 * Math.cos(toRad(ah));
	const gy = 0.7 * Math.sin(toRad(f.hue)) + 0.3 * Math.sin(toRad(ah));
	const glowHue = ((Math.atan2(gy, gx) * 180) / Math.PI + 360) % 360;
	return {
		bg0: oklch(0.13, f.chroma * 0.8, f.hue),
		bg1: oklch(0.24, f.chroma, f.hue),
		mid: oklch(0.42, f.chroma * 1.3, f.hue),
		primary: oklch(0.62, f.accentChroma * 0.8, (f.hue + ah) / 2),
		accent: oklch(0.82, f.accentChroma, ah),
		glow: oklch(0.66, Math.min(0.1, f.accentChroma * 0.65), glowHue),
		text: oklch(0.97, 0.01, f.hue),
		textDim: oklch(0.8, 0.02, f.hue),
		danger: oklch(0.68, 0.2, 30),
		water: oklch(0.55, 0.11, f.waterHue),
		land: oklch(0.45, 0.06, f.landHue),
		hue: f.hue,
		accentHue: ah,
	};
};

/** Per-scene tone shifts the palette a little without breaking contrast. */
export const tonePalette = (p: Palette, tone: Tone): Palette => {
	switch (tone) {
		case 'warm':
			return {...p, bg0: mix(p.bg0, '#2a1208', 0.35), bg1: mix(p.bg1, '#5a2a10', 0.35), glow: mix(p.glow, '#ff9a3c', 0.4)};
		case 'cold':
			return {...p, bg0: mix(p.bg0, '#06142a', 0.35), bg1: mix(p.bg1, '#173a5e', 0.35), glow: mix(p.glow, '#8fd3ff', 0.4)};
		case 'danger':
			return {...p, bg0: mix(p.bg0, '#2a0606', 0.45), bg1: mix(p.bg1, '#5e1010', 0.4), glow: mix(p.glow, p.danger, 0.6), accent: mix(p.accent, '#ffb4a0', 0.4)};
		case 'calm':
			return {...p, glow: mix(p.glow, p.textDim, 0.35)};
		default:
			return p;
	}
};
