/**
 * Going down: a shaft through the ground (soil, rock, mantle, core) seen
 * looking straight down, rings of wall rushing past; and the ocean
 * (shallow, deep, abyss) with light fading and marine snow drifting up.
 */
import React from 'react';
import {mix} from '../../storyboard/palette';
import {rand} from '../../engine/core/motion';

const W = 1920;
const H = 1080;

const GROUND: Record<string, {a: string; b: string; glow: string; hot: number}> = {
	soil: {a: '#4a3020', b: '#8a6440', glow: '#000000', hot: 0},
	rock: {a: '#3a3a44', b: '#8a8478', glow: '#000000', hot: 0},
	mantle: {a: '#7a2a10', b: '#c4501a', glow: '#ff7a2a', hot: 0.6},
	core: {a: '#c46a18', b: '#ffd27a', glow: '#fff1c0', hot: 1},
};

export const ShaftWorld: React.FC<{layer: string; flow: number; flowSpeed: number; t: number; seed: string}> = ({layer, flow, flowSpeed, t, seed}) => {
	const G = GROUND[layer] ?? GROUND.rock;
	const f = 620;
	const R = 3;
	const Z = 30;
	const rings: React.ReactNode[] = [];
	const step = 0.9;
	const off = (flow * 3) % step;
	// Near (big) rings first, far (small) rings on top, so the shaft recedes into the distance
	for (let k = 0; k <= Math.ceil(Z / step); k++) {
		const z = k * step - off + 0.4;
		if (z <= 0.2) continue;
		const r = (f * R) / z;
		if (r > 2600) continue;
		const idx = Math.floor((flow * 3) / step) + k;
		// Strata: bands of similar rock with the odd bright or dark seam
		const band = Math.floor(idx / 4);
		const shade = Math.min(1, Math.max(0, 0.2 + 0.6 * rand(seed + layer + 'band' + band) + (rand(seed + layer + 'ring' + idx) - 0.5) * 0.35));
		const fog = Math.min(1, z / Z);
		const c = mix(mix(G.a, G.b, shade), G.hot > 0 ? G.glow : '#000000', G.hot > 0 ? fog * 0.7 : fog * 0.9);
		rings.push(<circle key={k} cx={W / 2} cy={H / 2} r={r} fill={c} />);
	}
	// Rocks and sparks flying past toward you
	const bits: React.ReactNode[] = [];
	const streak = Math.min(1, flowSpeed / 3.5);
	for (let i = 0; i < 140; i++) {
		const k = seed + layer + 'bit' + i;
		const a = rand(k + 'a') * Math.PI * 2;
		const rr = R * (0.4 + rand(k + 'r') * 0.55);
		const z = ((rand(k + 'z') * Z - flow * 3) % Z + Z) % Z + 0.3;
		const z2 = z + 0.3 + streak * 2.5;
		const x1 = W / 2 + (f * Math.cos(a) * rr) / z;
		const y1 = H / 2 + (f * Math.sin(a) * rr) / z;
		const x2 = W / 2 + (f * Math.cos(a) * rr) / z2;
		const y2 = H / 2 + (f * Math.sin(a) * rr) / z2;
		const near = 1 - z / Z;
		bits.push(<line key={i} x1={x2} y1={y2} x2={x1} y2={y1} stroke={G.hot > 0 ? mix(G.glow, '#ffffff', 0.3) : mix(G.b, '#ffffff', 0.25)} strokeWidth={1 + near * 4} strokeLinecap="round" opacity={near * (G.hot > 0 ? 0.9 : 0.6)} />);
	}
	const pulse = 0.85 + 0.15 * Math.sin(t * 1.3);
	return (
		<svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{position: 'absolute', inset: 0}}>
			<defs>
				<radialGradient id={`${seed}${layer}sh`} cx="50%" cy="50%" r="20%">
					<stop offset="0" stopColor={G.hot > 0 ? G.glow : '#000000'} stopOpacity={G.hot > 0 ? 0.9 * pulse : 1} />
					<stop offset="1" stopColor={G.hot > 0 ? G.glow : '#000000'} stopOpacity={0} />
				</radialGradient>
			</defs>
			<rect width={W} height={H} fill={G.a} />
			{rings}
			<circle cx={W / 2} cy={H / 2} r={420} fill={`url(#${seed}${layer}sh)`} />
			{bits}
		</svg>
	);
};

const SEA: Record<string, {top: string; bottom: string; light: number; snow: number; glow: number}> = {
	shallowSea: {top: '#2f9ec4', bottom: '#0b4a72', light: 1, snow: 0.5, glow: 0},
	deepSea: {top: '#0b2f55', bottom: '#020c1c', light: 0.25, snow: 0.8, glow: 0.3},
	abyss: {top: '#020a16', bottom: '#000003', light: 0, snow: 0.6, glow: 1},
};

export const SeaWorld: React.FC<{zone: string; flow: number; flowSpeed: number; t: number; seed: string}> = ({zone, flow, flowSpeed, t, seed}) => {
	const S = SEA[zone] ?? SEA.deepSea;
	const streak = Math.min(1, flowSpeed / 3.5);
	const snow: React.ReactNode[] = [];
	for (let i = 0; i < 220; i++) {
		const k = seed + zone + 'sn' + i;
		const x = rand(k + 'x') * W + Math.sin(t * 0.4 + i) * 8;
		const sp = 0.6 + rand(k + 's') * 0.8;
		const y = H - ((((rand(k + 'y') * H + flow * 160 * sp) % (H + 60)) + H + 60) % (H + 60)) + 30;
		const len = 2 + streak * 40 * sp;
		snow.push(<line key={i} x1={x} y1={y} x2={x} y2={y + len} stroke="#dfefff" strokeWidth={1 + rand(k + 'w') * 2} strokeLinecap="round" opacity={S.snow * (0.25 + 0.5 * rand(k + 'o'))} />);
	}
	const glows: React.ReactNode[] = [];
	if (S.glow > 0) {
		for (let i = 0; i < 26; i++) {
			const k = seed + zone + 'bl' + i;
			const blink = Math.max(0, Math.sin(t * (0.6 + rand(k + 'f')) + rand(k + 'p') * 7));
			const y = (((rand(k + 'y') * H - flow * 90) % H) + H) % H;
			glows.push(<circle key={i} cx={rand(k + 'x') * W} cy={y} r={3 + rand(k + 'r') * 5} fill={rand(k + 'c') > 0.5 ? '#5ff0ff' : '#7aa8ff'} opacity={S.glow * blink * 0.8} />);
		}
	}
	return (
		<svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{position: 'absolute', inset: 0}}>
			<defs>
				<linearGradient id={`${seed}${zone}sea`} x1="0" y1="0" x2="0" y2="1">
					<stop offset="0" stopColor={S.top} />
					<stop offset="1" stopColor={S.bottom} />
				</linearGradient>
				<filter id={`${seed}${zone}blur`}><feGaussianBlur stdDeviation="6" /></filter>
			</defs>
			<rect width={W} height={H} fill={`url(#${seed}${zone}sea)`} />
			{S.light > 0
				? Array.from({length: 7}, (_, i) => {
						const x = 200 + i * 260 + Math.sin(t * 0.3 + i * 1.7) * 60;
						return <polygon key={'ray' + i} points={`${x - 40},0 ${x + 40},0 ${x + 220},${H} ${x - 120},${H}`} fill="#bff3ff" opacity={0.06 * S.light * (0.6 + 0.4 * Math.sin(t * 0.8 + i))} filter={`url(#${seed}${zone}blur)`} />;
					})
				: null}
			{glows}
			{snow}
		</svg>
	);
};
