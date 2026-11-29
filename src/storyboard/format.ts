/**
 * How computed numbers are written inside captions ("{calc:key}").
 * Shared by the pipeline (to resolve placeholders) and shown to Claude so it
 * knows exactly how each value will read on screen.
 */
const SCALES: [number, string][] = [
	[1e18, 'quintillion'],
	[1e15, 'quadrillion'],
	[1e12, 'trillion'],
	[1e9, 'billion'],
	[1e6, 'million'],
];

const sig = (v: number, digits: number) => {
	if (v === 0) return '0';
	const d = Math.max(0, digits - 1 - Math.floor(Math.log10(Math.abs(v))));
	const s = v.toLocaleString('en-US', {minimumFractionDigits: 0, maximumFractionDigits: Math.min(6, d)});
	return s;
};

export const formatForCaption = (v: number): string => {
	const a = Math.abs(v);
	if (!Number.isFinite(v)) return String(v);
	if (a >= 1e21) {
		const e = Math.floor(Math.log10(a));
		return `${sig(v / 10 ** e, 2)} × 10^${e}`;
	}
	for (const [s, w] of SCALES) if (a >= s) return `${sig(v / s, 3)} ${w}`;
	if (a >= 1000) return Math.round(v).toLocaleString('en-US');
	if (a >= 1) return sig(v, 3);
	return sig(v, 2);
};
