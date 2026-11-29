/**
 * Journey typography, Outrun Physics's own:
 *  - brand: Cinzel (the logo's font) for labels and names
 *  - mono: JetBrains Mono Light for instrument-style numbers
 *  - serif: Newsreader for log entries and longer text
 *  - sans: Inter for tiny functional text
 */
import {loadFont as loadNewsreader} from '@remotion/google-fonts/Newsreader';
import {loadFont as loadInter} from '@remotion/google-fonts/Inter';
import {loadFont as loadCinzel} from '@remotion/google-fonts/Cinzel';
import {loadFont as loadMono} from '@remotion/google-fonts/JetBrainsMono';

const serif = loadNewsreader('normal', {weights: ['300', '400', '500'], subsets: ['latin']});
loadNewsreader('italic', {weights: ['400', '500'], subsets: ['latin']});
const sans = loadInter('normal', {weights: ['500', '600', '700'], subsets: ['latin']});
const brand = loadCinzel('normal', {weights: ['500', '600', '700'], subsets: ['latin']});
const mono = loadMono('normal', {weights: ['200', '300', '400', '500'], subsets: ['latin']});

export const JFONTS = {serif: serif.fontFamily, sans: sans.fontFamily, brand: brand.fontFamily, mono: mono.fontFamily};

/** Outrun Physics colours */
export const HX = {gold: '#e9c46a', goldLight: '#ffe2a0', ivory: '#f4efe4', ink: '#070a12', teal: '#5fb3c4'};
