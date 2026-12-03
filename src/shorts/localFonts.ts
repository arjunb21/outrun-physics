/**
 * The team's Shorts load their fonts from public/fonts/ (fetched once with
 * `node scripts/fetch-fonts.mjs`), so rendering needs no internet.
 * Same family names as @remotion/google-fonts, so the look is unchanged.
 */
import {continueRender, delayRender, staticFile} from 'remotion';

const loaded = new Set<string>();

const load = (family: string, file: string, style: 'normal' | 'italic') => {
	const key = `${family}/${style}`;
	if (loaded.has(key) || typeof FontFace === 'undefined') return;
	loaded.add(key);
	const handle = delayRender(`Loading font ${key}`);
	// variable fonts: one file covers every weight
	const face = new FontFace(family, `url(${staticFile(`fonts/${file}`)}) format('woff2')`, {style, weight: '100 900'});
	face
		.load()
		.then((f) => {
			(document.fonts as unknown as {add: (font: FontFace) => void}).add(f);
			continueRender(handle);
		})
		.catch((err) => {
			console.error(`Font ${key} failed to load (run node scripts/fetch-fonts.mjs):`, err);
			continueRender(handle);
		});
};

export const loadCrimsonPro = () => {
	load('Crimson Pro', 'CrimsonPro.woff2', 'normal');
	load('Crimson Pro', 'CrimsonPro-Italic.woff2', 'italic');
	return {fontFamily: '"Crimson Pro"'};
};
export const loadInter = () => {
	load('Inter', 'Inter.woff2', 'normal');
	return {fontFamily: '"Inter"'};
};
export const loadMontserrat = () => {
	load('Montserrat', 'Montserrat.woff2', 'normal');
	return {fontFamily: '"Montserrat"'};
};
