/**
 * HUD number formatting: always a readable number with the unit that suits
 * the scale, switching smoothly (m -> km -> million km -> light-years,
 * km/h -> km/s -> % of light speed with its run of nines).
 */
import {C, LY, YEAR, type JourneyState} from './plan';

const R_E = 6_371_000;
const MOON = 384_400_000;
const AU = 149_597_870_700;
import type {Journey} from './schema';

const words: [number, string][] = [
	[1e18, 'quintillion'],
	[1e15, 'quadrillion'],
	[1e12, 'trillion'],
	[1e9, 'billion'],
	[1e6, 'million'],
];

/** 3 significant digits, with thousands separators and scale words. */
export const num = (v: number, maxDecimals = 2): string => {
	const a = Math.abs(v);
	for (const [s, w] of words) if (a >= s) return `${sig(v / s)} ${w}`;
	if (a >= 1000) return Math.round(v).toLocaleString('en-US');
	return sig(v, maxDecimals);
};

export const sig = (v: number, maxDecimals = 2) => {
	if (v === 0) return '0';
	const d = Math.max(0, Math.min(maxDecimals, 2 - Math.floor(Math.log10(Math.abs(v)))));
	return v.toLocaleString('en-US', {minimumFractionDigits: d, maximumFractionDigits: d});
};

export type Readout = {value: string; unit: string; note?: string};

/** Speed: km/h, then km/s, then % of light speed. w = proper velocity. */
export const formatSpeed = (v: number, w: number): Readout => {
	const kmh = v * 3.6;
	if (kmh < 0.01) return {value: sig(v * 3600, 2), unit: 'm/h'};
	if (kmh < 100_000) return {value: kmh < 100 ? kmh.toFixed(1) : Math.round(kmh).toLocaleString('en-US'), unit: 'km/h'};
	if (v < 0.1 * C) return {value: Math.round(v / 1000).toLocaleString('en-US'), unit: 'km/s'};
	// 1 - v/c, computed without losing precision near c
	const r = C / w;
	const eps = r < 1e-3 ? (r * r) / 2 : 1 - 1 / Math.sqrt(1 + r * r);
	if (eps > 0.001) return {value: ((1 - eps) * 100).toFixed(1), unit: '% of light speed'};
	const nines = Math.floor(-Math.log10(eps));
	const shown = Math.min(nines, 12);
	const value = '99.' + '9'.repeat(Math.max(1, shown - 2));
	return {value, unit: '% of light speed', note: nines > 12 ? `and ${nines - 12} more 9s` : undefined};
};

/** Distance or position: m, km, million km, light-years. */
export const formatDistance = (m: number): Readout => {
	if (m < 0.01) return {value: sig(m * 1000, 2), unit: 'mm'};
	if (m < 1) return {value: sig(m * 100, 1), unit: 'cm'};
	if (m < 1000) return {value: m < 10 ? m.toFixed(1) : Math.round(m).toLocaleString('en-US'), unit: 'm'};
	if (m < 0.05 * LY) {
		const km = m / 1000;
		return {value: km < 100 ? km.toFixed(2) : num(km), unit: 'km'};
	}
	return {value: num(m / LY), unit: 'light-years'};
};

/** A duration in plain words: "5 min 06 s", "3 days", "41 years", "2.3 million years". */
export const formatDuration = (s: number): string => {
	if (s < 1e-20) return 'almost nothing';
	if (s < 1e-15) return `${sig(s * 1e18)} attoseconds`;
	if (s < 1e-12) return `${sig(s * 1e15)} femtoseconds`;
	if (s < 1e-9) return `${sig(s * 1e12)} picoseconds`;
	if (s < 1e-6) return `${sig(s * 1e9)} nanoseconds`;
	if (s < 1e-3) return `${sig(s * 1e6)} microseconds`;
	if (s < 1) return `${sig(s * 1e3)} milliseconds`;
	if (s < 60) return `${Math.max(0, s).toFixed(s < 10 ? 1 : 0)} s`;
	if (s < 3600) return `${Math.floor(s / 60)} min ${String(Math.floor(s % 60)).padStart(2, '0')} s`;
	if (s < 86400) return `${Math.floor(s / 3600)} h ${String(Math.floor((s % 3600) / 60)).padStart(2, '0')} min`;
	if (s < YEAR) return `${num(s / 86400)} days`;
	return `${num(s / YEAR)} years`;
};

/** Your own clock: "5 MIN 18 S". */
export const formatWatch = (s: number) => {
	const m = Math.floor(s / 60);
	const r = Math.floor(s % 60);
	return m > 0 ? `${m} MIN ${String(r).padStart(2, '0')} S` : `${r} S`;
};

/** The main readout for the current state. */
export const primaryReadout = (j: Journey, s: JourneyState): Readout => (j.primary.format === 'speed' ? formatSpeed(s.v, s.w) : formatDistance(s.pos));

/** The second readout as text (label, value, sub-line), or null. */
export const secondaryReadout = (j: Journey, s: JourneyState, startYear: number): {label: string; value: string; sub?: string} | null => {
	if (j.secondary.mode === 'homeClock') {
		const yearsAhead = s.homeAhead / YEAR;
		const sub = `BY YOUR WATCH: ${formatWatch(Math.max(0, s.yourTime))}`;
		if (yearsAhead < 100) return {label: 'HOME IS AHEAD OF YOU BY', value: formatDuration(s.homeAhead), sub};
		const y = startYear + yearsAhead;
		return {label: 'AT HOME, IT IS THE YEAR', value: y < 1e6 ? Math.floor(y).toLocaleString('en-US') : num(y), sub};
	}
	if (j.secondary.mode === 'custom' && s.secondary !== null) return {label: (j.secondary.label ?? '').toUpperCase(), value: `${num(s.secondary)}${j.secondary.unit ? ' ' + j.secondary.unit : ''}`};
	return null;
};

/** A sentence computed from real numbers: where you are, to scale. */
export const scaleFact = (kind: string, pos: number) => {
	const d = formatDistance(pos);
	const here = `${d.value} ${d.unit}`;
	if (kind === 'down') return `${here} down = ${pct(pos / R_E)} of the way to Earth's centre`;
	if (pos < R_E) return `${here} = ${pct(pos / R_E)} of Earth's radius`;
	if (pos < 0.6 * MOON) return `${here} = ${num(pos / (2 * R_E))} Earth diameters, ${pct(pos / MOON)} of the way to the Moon`;
	if (pos < 0.3 * AU) return `${here} = ${num(pos / MOON)} × the distance to the Moon`;
	if (pos < 0.05 * LY) return `${here} = ${num(pos / AU)} × the Earth–Sun distance`;
	if (pos < 1000 * LY) return `${here} = ${num(pos / (4.246 * LY))} × the distance to the nearest star`;
	return `${here} = ${num(pos / (100_000 * LY))} × the width of the Milky Way`;
};

const pct = (x: number) => {
	const p = x * 100;
	if (p >= 10) return `${Math.round(p)}%`;
	if (p >= 0.1) return `${p.toFixed(1)}%`;
	return `${p.toPrecision(2)}%`;
};

