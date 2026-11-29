/**
 * Cinematic Google Fonts, loaded through @remotion/google-fonts so rendering
 * waits until they are ready. Each video picks one display/body pair; the
 * brand font (Cinzel) stays the same on every video for the channel look.
 */
import {loadFont as loadBebas} from '@remotion/google-fonts/BebasNeue';
import {loadFont as loadAnton} from '@remotion/google-fonts/Anton';
import {loadFont as loadOswald} from '@remotion/google-fonts/Oswald';
import {loadFont as loadBigShoulders} from '@remotion/google-fonts/BigShoulders';
import {loadFont as loadArchivoBlack} from '@remotion/google-fonts/ArchivoBlack';
import {loadFont as loadArchivo} from '@remotion/google-fonts/Archivo';
import {loadFont as loadInter} from '@remotion/google-fonts/Inter';
import {loadFont as loadBarlow} from '@remotion/google-fonts/Barlow';
import {loadFont as loadCinzel} from '@remotion/google-fonts/Cinzel';
import type {FontPair} from '../../storyboard/schema';

const latin = {subsets: ['latin' as const]};

const bebas = loadBebas('normal', {weights: ['400'], ...latin});
const anton = loadAnton('normal', {weights: ['400'], ...latin});
const oswald = loadOswald('normal', {weights: ['500', '700'], ...latin});
const bigShoulders = loadBigShoulders('normal', {weights: ['800', '900'], ...latin});
const archivoBlack = loadArchivoBlack('normal', {weights: ['400'], ...latin});
const archivo = loadArchivo('normal', {weights: ['500', '700', '800'], ...latin});
const inter = loadInter('normal', {weights: ['400', '500', '700', '800'], ...latin});
const barlow = loadBarlow('normal', {weights: ['500', '600', '700', '800'], ...latin});
const cinzel = loadCinzel('normal', {weights: ['500', '700', '900'], ...latin});

export type FontSet = {
	display: string;
	displayWeight: number;
	/** Average glyph width in em for upper-case display text (used to size titles) */
	displayWidth: number;
	body: string;
	brand: string;
};

export const FONT_SETS: Record<FontPair, FontSet> = {
	'bebas-inter': {display: bebas.fontFamily, displayWeight: 400, displayWidth: 0.43, body: inter.fontFamily, brand: cinzel.fontFamily},
	'anton-inter': {display: anton.fontFamily, displayWeight: 400, displayWidth: 0.52, body: inter.fontFamily, brand: cinzel.fontFamily},
	'oswald-barlow': {display: oswald.fontFamily, displayWeight: 700, displayWidth: 0.53, body: barlow.fontFamily, brand: cinzel.fontFamily},
	'bigshoulders-barlow': {display: bigShoulders.fontFamily, displayWeight: 900, displayWidth: 0.47, body: barlow.fontFamily, brand: cinzel.fontFamily},
	'archivo-archivo': {display: archivoBlack.fontFamily, displayWeight: 400, displayWidth: 0.72, body: archivo.fontFamily, brand: cinzel.fontFamily},
};

export const BRAND_FONT = cinzel.fontFamily;
export const BODY_FALLBACK = inter.fontFamily;

/**
 * Font size that fits `text` on at most `lines` lines within `width` px.
 * Conservative on purpose; the text audit double-checks the real layout.
 */
export const fitDisplaySize = (
	text: string,
	width: number,
	maxSize: number,
	widthFactor: number,
	lines = 1,
) => {
	const len = Math.max(1, text.length);
	const perLine = lines > 1 ? Math.ceil(len / lines) * 1.15 : len;
	return Math.floor(Math.min(maxSize, width / (perLine * widthFactor)));
};
