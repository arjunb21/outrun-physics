/**
 * Things that keep the viewer anchored:
 *  - Kite: your kite in the foreground, swaying, its string trailing down
 *    toward you (journey.companion = "kite").
 *  - EarthBelow: on up journeys, the real Earth hangs below you and shrinks
 *    with your true height (apparent size ∝ R / (R + h)).
 * (Boundaries on up/down trips are drawn as bands in Landmarks.tsx.)
 */
import React from 'react';
import {smoothNoise} from '../engine/core/motion';
import {MiniGlobe} from '../engine/scenes/MiniGlobe';

const W = 1920;
const H = 1080;
const R_EARTH = 6_371_000;

export const Kite: React.FC<{t: number; seed: string; storm: number; anchor?: [number, number]}> = ({t, seed, storm, anchor}) => {
	const sway = smoothNoise(seed + 'ks', t, 0.6) * (10 + 14 * storm);
	const tilt = smoothNoise(seed + 'kt', t, 0.8) * (6 + 8 * storm);
	const bob = smoothNoise(seed + 'kb', t, 0.5) * 12;
	const cx = 1460 + sway;
	const cy = 640 + bob;
	const s = 150;
	// The string falls away to the lower left, with a slight wave along it
	const w1 = smoothNoise(seed + 'w1', t, 1.3) * 26;
	const w2 = smoothNoise(seed + 'w2', t, 1.1) * 30;
	const tail = Array.from({length: 6}, (_, i) => {
		const k = i + 1;
		return {x: cx + Math.sin(t * 3 + k * 0.9) * (6 + k * 3), y: cy + s * 1.15 + k * 30};
	});
	return (
		<svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{position: 'absolute', inset: 0}}>
			{anchor ? (
				// The string runs all the way down to you, on the Earth below
				<path d={`M${cx},${cy + s * 0.55} C${cx - 60 + w1},${cy + 200} ${anchor[0] + 80 + w2},${anchor[1] - 160} ${anchor[0]},${anchor[1]}`} fill="none" stroke="#f4efe4" strokeWidth={2.5} opacity={0.85} />
			) : (
				<path d={`M${cx},${cy + s * 0.55} C${cx - 140 + w1},${cy + 320} ${cx - 420 + w2},${cy + 380} ${cx - 640},${H + 40}`} fill="none" stroke="#f4efe4" strokeWidth={2.5} opacity={0.85} />
			)}
			<g transform={`rotate(${tilt.toFixed(2)} ${cx} ${cy})`}>
				{/* tail ribbon with gold bows */}
				<path d={`M${cx},${cy + s * 0.95} ${tail.map((p) => `L${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ')}`} fill="none" stroke="#f4efe4" strokeWidth={2} opacity={0.8} />
				{tail.map((p, i) => (
					<polygon key={i} points={`${p.x - 12},${p.y - 6} ${p.x},${p.y} ${p.x - 12},${p.y + 6} ${p.x + 12},${p.y - 6} ${p.x},${p.y} ${p.x + 12},${p.y + 6}`} fill={i % 2 ? '#e9c46a' : '#c84b3a'} />
				))}
				{/* four flat-shaded panels */}
				<polygon points={`${cx},${cy - s * 0.7} ${cx - s * 0.55},${cy - s * 0.05} ${cx},${cy}`} fill="#c84b3a" />
				<polygon points={`${cx},${cy - s * 0.7} ${cx + s * 0.55},${cy - s * 0.05} ${cx},${cy}`} fill="#e05a45" />
				<polygon points={`${cx - s * 0.55},${cy - s * 0.05} ${cx},${cy + s * 0.95} ${cx},${cy}`} fill="#e9c46a" />
				<polygon points={`${cx + s * 0.55},${cy - s * 0.05} ${cx},${cy + s * 0.95} ${cx},${cy}`} fill="#f2d68c" />
				<line x1={cx} y1={cy - s * 0.7} x2={cx} y2={cy + s * 0.95} stroke="#3a2a20" strokeWidth={3} />
				<line x1={cx - s * 0.55} y1={cy - s * 0.05} x2={cx + s * 0.55} y2={cy - s * 0.05} stroke="#3a2a20" strokeWidth={3} />
			</g>
		</svg>
	);
};

/** The Earth below you on up journeys, at its true apparent size. */
/** Where the Earth below is drawn (shared with the kite string). */
export const earthBelowGeometry = (pos: number) => {
	const r = (900 * R_EARTH) / (R_EARTH + Math.max(0, pos));
	const cap = Math.min(380, 2 * r + 120);
	const cx = r > 700 ? W / 2 : 1300;
	return {r, cx, cy: H - cap + r};
};

export const EarthBelow: React.FC<{pos: number; t: number; seed: string}> = ({pos, t, seed}) => {
	const {r, cx: ex, cy} = earthBelowGeometry(pos);
	return (
		<svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{position: 'absolute', inset: 0}}>
			<defs>
				<radialGradient id={`${seed}atm`}>
					<stop offset="0.86" stopColor="#7fc8ff" stopOpacity={0} />
					<stop offset="0.93" stopColor="#7fc8ff" stopOpacity={0.45} />
					<stop offset="1" stopColor="#7fc8ff" stopOpacity={0} />
				</radialGradient>
			</defs>
			<circle cx={ex} cy={cy} r={r * 1.08} fill={`url(#${seed}atm)`} />
			<MiniGlobe x={ex} y={cy} r={r} t={t} id={`${seed}eb`} spin={1.2} lon={-20} lat={25} light={[0.5, -1]} />
		</svg>
	);
};
