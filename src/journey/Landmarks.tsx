/**
 * The landmark you are approaching: it grows out of the vanishing point and
 * sweeps past to one side at the moment you pass it. Planets, stars and
 * galaxies use a 3D projection; road signs stand on the road; skylines and
 * mountains rise from the horizon; layers are rings you punch through.
 */
import React from 'react';
import {mix} from '../storyboard/palette';
import {rand} from '../engine/core/motion';
import {MiniGlobe} from '../engine/scenes/MiniGlobe';
import {AuditText} from '../engine/core/Text';
import type {Landmark} from './schema';
import {isRoad, worldFamily} from './worlds';
import {JFONTS} from './fonts';

const W = 1920;
const H = 1080;
const F = 700;

const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));

const BODY: Record<string, {light: string; dark: string; R: number; craters?: string; bands?: string[]}> = {
	moon: {light: '#d9d7d0', dark: '#55534f', R: 0.75, craters: '#8f8c86'},
	mercury: {light: '#b3a89c', dark: '#4a433d', R: 0.7, craters: '#7d746b'},
	mars: {light: '#e07a4a', dark: '#5e1f0c', R: 0.8, craters: '#a8482a'},
	venus: {light: '#f3e0aa', dark: '#8a6a32', R: 0.85, bands: ['#e8cf96', '#f6e7bf']},
	gasGiant: {light: '#e8c9a0', dark: '#6e4a2c', R: 1.1, bands: ['#c99b6e', '#e8d3b4', '#b9805a', '#f0dcc0']},
	ringedGiant: {light: '#efdcb0', dark: '#7a6238', R: 1.0, bands: ['#dcc28c', '#f2e4c2', '#c8a874']},
	ice: {light: '#cfe6f5', dark: '#3a5a78', R: 0.8, bands: ['#a9cce6', '#e6f3fb']},
};

const Sphere: React.FC<{id: string; x: number; y: number; r: number; look: string; seed: string}> = ({id, x, y, r, look, seed}) => {
	const B = BODY[look] ?? BODY.moon;
	return (
		<g>
			<defs>
				<radialGradient id={`${id}g`} cx="35%" cy="32%" r="78%">
					<stop offset="0" stopColor={B.light} />
					<stop offset="0.6" stopColor={mix(B.light, B.dark, 0.55)} />
					<stop offset="1" stopColor={B.dark} />
				</radialGradient>
				<clipPath id={`${id}c`}>
					<circle cx={x} cy={y} r={r} />
				</clipPath>
			</defs>
			<circle cx={x} cy={y} r={r * 1.06} fill={B.light} opacity={0.08} />
			<circle cx={x} cy={y} r={r} fill={`url(#${id}g)`} />
			<g clipPath={`url(#${id}c)`}>
				{B.bands
					? B.bands.map((c, i) => <rect key={i} x={x - r} y={y - r + ((i * 2 + 1) * r) / (B.bands!.length + 0.5) - r * 0.08} width={r * 2} height={r * (0.12 + 0.1 * rand(seed + 'b' + i))} fill={c} opacity={0.35} transform={`rotate(-8 ${x} ${y})`} />)
					: null}
				{B.craters
					? Array.from({length: 14}, (_, i) => {
							const a = rand(seed + 'ca' + i) * Math.PI * 2;
							const d = Math.sqrt(rand(seed + 'cd' + i)) * r * 0.85;
							return <circle key={i} cx={x + Math.cos(a) * d} cy={y + Math.sin(a) * d} r={r * (0.04 + rand(seed + 'cr' + i) * 0.12)} fill={B.craters} opacity={0.45} />;
						})
					: null}
				{/* night side */}
				<circle cx={x + r * 0.55} cy={y + r * 0.45} r={r * 1.25} fill="#02030a" opacity={0.55} />
			</g>
		</g>
	);
};

const Glow: React.FC<{id: string; x: number; y: number; r: number; core: string; halo: string; size?: number}> = ({id, x, y, r, core, halo, size = 3.2}) => (
	<g>
		<defs>
			<radialGradient id={`${id}h`}>
				<stop offset="0" stopColor={halo} stopOpacity={0.75} />
				<stop offset="0.35" stopColor={halo} stopOpacity={0.25} />
				<stop offset="1" stopColor={halo} stopOpacity={0} />
			</radialGradient>
			<radialGradient id={`${id}k`}>
				<stop offset="0" stopColor="#ffffff" />
				<stop offset="0.7" stopColor={core} />
				<stop offset="1" stopColor={halo} />
			</radialGradient>
		</defs>
		<circle cx={x} cy={y} r={r * size} fill={`url(#${id}h)`} />
		<circle cx={x} cy={y} r={r} fill={`url(#${id}k)`} />
	</g>
);

const Galaxy: React.FC<{id: string; x: number; y: number; r: number; seed: string; tilt: number}> = ({id, x, y, r, seed, tilt}) => {
	const dots: React.ReactNode[] = [];
	for (let i = 0; i < 700; i++) {
		const arm = i % 2;
		const u = Math.pow(rand(seed + 'u' + i), 0.8);
		const spread = (rand(seed + 'j' + i) - 0.5) * (0.35 + u * 0.5);
		const a = arm * Math.PI + u * 4.2 + spread;
		const d = (0.08 + u * 0.92) * r;
		const dr = Math.min(3.6, Math.max(0.9, r * 0.005 * (0.5 + rand(seed + 's' + i))));
		const col = u < 0.25 ? '#fff0d0' : rand(seed + 'c' + i) > 0.8 ? '#ffb8d8' : '#cfe0ff';
		dots.push(<circle key={i} cx={x + Math.cos(a) * d} cy={y + Math.sin(a) * d} r={dr} fill={col} opacity={(0.35 + 0.55 * rand(seed + 'o' + i)) * (1 - u * 0.5)} />);
	}
	return (
		<g transform={`rotate(${tilt} ${x} ${y}) translate(${x} ${y}) scale(1 0.42) translate(${-x} ${-y})`}>
			<defs>
				<radialGradient id={`${id}gx`}>
					<stop offset="0" stopColor="#fff6e2" stopOpacity={1} />
					<stop offset="0.12" stopColor="#f6dcae" stopOpacity={0.85} />
					<stop offset="0.45" stopColor="#9a8cc8" stopOpacity={0.35} />
					<stop offset="1" stopColor="#6070b0" stopOpacity={0} />
				</radialGradient>
			</defs>
			<circle cx={x} cy={y} r={r * 1.1} fill={`url(#${id}gx)`} />
			{dots}
		</g>
	);
};

const Nebula: React.FC<{id: string; x: number; y: number; r: number; seed: string}> = ({id, x, y, r, seed}) => {
	const cols = ['#ff5fa8', '#7a5cff', '#3fc8ff', '#ffb36a'];
	return (
		<g>
			<defs>
				{cols.map((c, i) => (
					<radialGradient key={i} id={`${id}n${i}`}>
						<stop offset="0" stopColor={c} stopOpacity={0.55} />
						<stop offset="1" stopColor={c} stopOpacity={0} />
					</radialGradient>
				))}
			</defs>
			{Array.from({length: 9}, (_, i) => (
				<ellipse key={i} cx={x + (rand(seed + 'x' + i) - 0.5) * r * 1.4} cy={y + (rand(seed + 'y' + i) - 0.5) * r} rx={r * (0.5 + rand(seed + 'r' + i) * 0.6)} ry={r * (0.35 + rand(seed + 'q' + i) * 0.4)} fill={`url(#${id}n${i % 4})`} />
			))}
			{Array.from({length: 40}, (_, i) => (
				<circle key={'s' + i} cx={x + (rand(seed + 'sx' + i) - 0.5) * r * 1.6} cy={y + (rand(seed + 'sy' + i) - 0.5) * r * 1.1} r={1 + rand(seed + 'sr' + i) * 2.5} fill="#ffffff" opacity={0.8} />
			))}
		</g>
	);
};

const BlackHole: React.FC<{id: string; x: number; y: number; r: number}> = ({id, x, y, r}) => (
	<g>
		<defs>
			<radialGradient id={`${id}bh`}>
				<stop offset="0.3" stopColor="#ffffff" stopOpacity={0.95} />
				<stop offset="0.55" stopColor="#ffb05a" stopOpacity={0.8} />
				<stop offset="1" stopColor="#ff5a1a" stopOpacity={0} />
			</radialGradient>
		</defs>
		<ellipse cx={x} cy={y} rx={r * 3.2} ry={r * 0.7} fill={`url(#${id}bh)`} />
		<circle cx={x} cy={y} r={r * 1.12} fill="none" stroke="#ffd9a0" strokeWidth={Math.max(1, r * 0.06)} opacity={0.9} />
		<circle cx={x} cy={y} r={r} fill="#000000" />
		<ellipse cx={x} cy={y + r * 0.08} rx={r * 3.2} ry={r * 0.18} fill="#ffcf8a" opacity={0.55} />
	</g>
);

const Satellite: React.FC<{x: number; y: number; r: number}> = ({x, y, r}) => (
	<g>
		<rect x={x - r * 0.35} y={y - r * 0.18} width={r * 0.7} height={r * 0.36} fill="#d8d8dc" />
		<rect x={x - r * 0.12} y={y - r * 0.4} width={r * 0.24} height={r * 0.8} fill="#b8b8c0" />
		{[-1, 1].map((s) => (
			<g key={s}>
				<rect x={x + s * r * 0.4 - (s < 0 ? r * 1.5 : 0)} y={y - r * 0.28} width={r * 1.5} height={r * 0.56} fill="#2c4f8a" stroke="#9fb6dc" strokeWidth={Math.max(0.5, r * 0.02)} />
				{[1, 2, 3, 4, 5].map((g) => (
					<line key={g} x1={x + s * r * 0.4 - (s < 0 ? r * 1.5 : 0) + (r * 1.5 * g) / 6} y1={y - r * 0.28} x2={x + s * r * 0.4 - (s < 0 ? r * 1.5 : 0) + (r * 1.5 * g) / 6} y2={y + r * 0.28} stroke="#9fb6dc" strokeWidth={Math.max(0.5, r * 0.012)} opacity={0.7} />
				))}
				<line x1={x + s * r * 0.35} y1={y} x2={x + s * r * 0.4} y2={y} stroke="#ccc" strokeWidth={Math.max(1, r * 0.04)} />
			</g>
		))}
	</g>
);

const Cluster: React.FC<{x: number; y: number; r: number; seed: string}> = ({x, y, r, seed}) => (
	<g>
		{Array.from({length: 160}, (_, i) => {
			const a = rand(seed + 'a' + i) * Math.PI * 2;
			const d = Math.pow(rand(seed + 'd' + i), 1.8) * r;
			return <circle key={i} cx={x + Math.cos(a) * d} cy={y + Math.sin(a) * d} r={Math.max(0.8, r * 0.015)} fill={rand(seed + 'c' + i) > 0.7 ? '#ffd9a8' : '#e0e8ff'} opacity={0.85} />;
		})}
	</g>
);

const Plane: React.FC<{x: number; y: number; r: number; flip: boolean}> = ({x, y, r, flip}) => (
	<g transform={`translate(${x} ${y}) scale(${flip ? -1 : 1} 1)`}>
		<polygon points={`${-r},0 ${r},${-r * 0.06} ${r * 1.1},${r * 0.04} ${-r},${r * 0.1}`} fill="#eef1f5" />
		<polygon points={`${-r * 0.1},0 ${r * 0.25},0 ${-r * 0.35},${r * 0.7}`} fill="#cfd5de" />
		<polygon points={`${-r * 0.1},0 ${r * 0.2},0 ${-r * 0.25},${-r * 0.45}`} fill="#dde2ea" />
		<polygon points={`${-r * 0.85},0 ${-r * 0.65},0 ${-r * 0.95},${-r * 0.35}`} fill="#c94a3a" />
	</g>
);

const Whale: React.FC<{x: number; y: number; r: number; glow: boolean; flip: boolean}> = ({x, y, r, glow, flip}) => (
	<g transform={`translate(${x} ${y}) scale(${flip ? -1 : 1} 1)`} opacity={0.85}>
		<path d={`M${-r},0 Q${-r * 0.4},${-r * 0.42} ${r * 0.6},${-r * 0.12} Q${r * 0.85},${-r * 0.05} ${r * 1.05},${-r * 0.32} L${r * 1.1},${r * 0.22} Q${r * 0.8},${r * 0.05} ${r * 0.55},${r * 0.12} Q${-r * 0.3},${r * 0.34} ${-r},0 Z`} fill={glow ? 'none' : '#0a1c2e'} stroke={glow ? '#5ff0ff' : 'none'} strokeWidth={Math.max(1, r * 0.02)} />
	</g>
);

const Wreck: React.FC<{x: number; y: number; r: number}> = ({x, y, r}) => (
	<g opacity={0.8}>
		<path d={`M${x - r},${y} L${x + r},${y - r * 0.08} L${x + r * 0.8},${y + r * 0.25} L${x - r * 0.85},${y + r * 0.3} Z`} fill="#1a2a33" />
		<rect x={x - r * 0.3} y={y - r * 0.32} width={r * 0.35} height={r * 0.3} fill="#16242c" />
		<rect x={x + r * 0.15} y={y - r * 0.6} width={r * 0.06} height={r * 0.55} fill="#16242c" transform={`rotate(14 ${x + r * 0.18} ${y})`} />
	</g>
);

/** Ground-plane projection matching the road worlds' camera at rest. */
const roadProj = (x: number, y: number, z: number): [number, number] => [W / 2 + (1150 * x) / z, 545 + (1150 * (1.5 - y)) / z];

const RoadSign: React.FC<{name: string; d: number; side: number}> = ({name, d, side}) => {
	const z = 1.4 + 300 * Math.pow(d, 1.6);
	const x0 = side * 7;
	const bw = Math.min(13, 2.4 + name.length * 0.46);
	const [lx, ty] = roadProj(x0 - bw / 2, 7.2, z);
	const [rx, by] = roadProj(x0 + bw / 2, 4.6, z);
	const [px, gy] = roadProj(x0, 0, z);
	const fs = (by - ty) * 0.3;
	const o = clamp((1 - d) * 8, 0, 1);
	return (
		<g opacity={o}>
			<rect x={px - (rx - lx) * 0.36} y={by} width={Math.max(1, (rx - lx) * 0.025)} height={gy - by} fill="#8a8f96" />
			<rect x={px + (rx - lx) * 0.33} y={by} width={Math.max(1, (rx - lx) * 0.025)} height={gy - by} fill="#8a8f96" />
			<rect x={lx} y={ty} width={rx - lx} height={by - ty} rx={(by - ty) * 0.06} fill="#1f6b3e" stroke="#f2f2f2" strokeWidth={Math.max(0.6, (by - ty) * 0.03)} />
			<text x={(lx + rx) / 2} y={(ty + by) / 2 + fs * 0.36} textAnchor="middle" fontFamily={JFONTS.sans} fontWeight={700} fontSize={fs} fill="#ffffff" letterSpacing={fs * 0.04}>
				{name.toUpperCase()}
			</text>
		</g>
	);
};

const Skyline: React.FC<{d: number; seed: string; mountains: boolean}> = ({d, seed, mountains}) => {
	const s = 0.2 + 2.2 * Math.pow(1 - d, 2.2);
	const o = clamp((1 - d) * 5, 0, 1) * clamp(d * 12, 0, 1);
	const base = 548;
	const parts: React.ReactNode[] = [];
	if (mountains) {
		for (let i = 0; i < 7; i++) {
			const cx = W / 2 + (i - 3) * 260 * s + (rand(seed + 'mx' + i) - 0.5) * 120 * s;
			const h = (120 + rand(seed + 'mh' + i) * 160) * s;
			const w = (220 + rand(seed + 'mw' + i) * 120) * s;
			parts.push(<polygon key={i} points={`${cx - w},${base} ${cx},${base - h} ${cx + w},${base}`} fill={mix('#5a6a86', '#8fa0b8', rand(seed + 'mc' + i))} />);
			parts.push(<polygon key={'s' + i} points={`${cx - w * 0.22},${base - h * 0.78} ${cx},${base - h} ${cx + w * 0.22},${base - h * 0.78}`} fill="#f2f5fa" />);
		}
	} else {
		for (let i = 0; i < 26; i++) {
			const bx = W / 2 + (i - 13) * 46 * s;
			const h = (40 + Math.pow(rand(seed + 'bh' + i), 2) * 190 * (1 - Math.abs(i - 13) / 16)) * s;
			const bw = 40 * s;
			parts.push(<rect key={i} x={bx} y={base - h} width={bw} height={h} fill={mix('#2c3446', '#4a5470', rand(seed + 'bc' + i))} />);
			for (let wy = 0; wy < Math.floor(h / (14 * s)); wy++) {
				if (rand(seed + 'w' + i + '_' + wy) > 0.55) parts.push(<rect key={`w${i}_${wy}`} x={bx + bw * 0.25} y={base - h + 6 * s + wy * 14 * s} width={bw * 0.5} height={4 * s} fill="#ffd98a" opacity={0.7} />);
			}
		}
	}
	return <g opacity={o}>{parts}</g>;
};

export type ApproachInfo = {i: number; d: number; landmark: Landmark};

/** Which landmarks are on screen at journey time tt, and how close (d: 1 far .. 0 passing). */
export const approaching = (landmarks: Landmark[], passTimes: number[], tt: number, spacing: number): ApproachInfo[] => {
	const A = Math.min(15, spacing * 0.5);
	const out: ApproachInfo[] = [];
	landmarks.forEach((l, i) => {
		const u = (passTimes[i] - tt) / A;
		if (u <= 1 && u >= -0.12) out.push({i, d: u, landmark: l});
	});
	return out;
};

export const LandmarkLayer: React.FC<{items: ApproachInfo[]; world: string; t: number; seed: string; labels: boolean; kind?: string}> = ({items, world, t, seed, labels, kind = 'forward'}) => {
	const svg: React.ReactNode[] = [];
	const tags: React.ReactNode[] = [];
	for (const {i, d, landmark: l} of items) {
		const k = `${seed}lm${i}`;
		const side = i % 2 === 0 ? 1 : -1;
		const fadeIn = clamp((1 - d) * 6, 0, 1);
		if (l.look === 'none') continue;
		if (l.look === 'sign') {
			if (isRoad(world)) svg.push(<RoadSign key={k} name={l.name} d={Math.max(0, d)} side={1} />);
			continue;
		}
		if (l.look === 'city' || l.look === 'mountain') {
			svg.push(<Skyline key={k} d={Math.max(0, d)} seed={k} mountains={l.look === 'mountain'} />);
			if (labels && d > 0.12 && d < 0.85) tags.push(<Tag key={k + 't'} name={l.name} x={W / 2} y={380} o={clamp((0.85 - d) * 6, 0, 1) * clamp((d - 0.12) * 8, 0, 1)} align="center" />);
			continue;
		}
		if (l.look === 'layer' && (kind === 'up' || kind === 'down') && worldFamily(world) !== 'shaft') {
			// Going up or down: a horizontal boundary that you rise (sink) through
			const p = d >= 0 ? Math.pow(1 - Math.min(1, d), 1.5) : 1;
			let y = -60 + (H * 0.6 + 60) * p + (d < 0 ? -d * H * 3 : 0);
			if (kind === 'down') y = H - y;
			// Fade in below the readout (never a line through the HUD) and out after passing
			const o = fadeIn * clamp(d * 12 + 1.4, 0, 1) * clamp((kind === 'down' ? 880 - y : y - 330) / 140, 0, 1);
			svg.push(
				<g key={k} opacity={o}>
					<defs>
						<linearGradient id={`${k}bg`} x1="0" y1="0" x2="0" y2="1">
							<stop offset="0" stopColor="#bfe6ff" stopOpacity={0} />
							<stop offset="0.5" stopColor="#bfe6ff" stopOpacity={0.45} />
							<stop offset="1" stopColor="#bfe6ff" stopOpacity={0} />
						</linearGradient>
					</defs>
					<rect x={0} y={y - 70} width={W} height={140} fill={`url(#${k}bg)`} />
					<line x1={0} y1={y} x2={W} y2={y} stroke="#ffffff" strokeWidth={3} opacity={0.85} strokeDasharray="28 14" />
				</g>,
			);
			if (labels && d > 0.04 && y > 420 && y < 800) tags.push(<Tag key={k + 't'} name={l.name} x={W / 2} y={y - 50} o={o * clamp((d - 0.04) * 12, 0, 1)} align="center" />);
			continue;
		}
		if (l.look === 'layer') {
			// A boundary you punch through: a ring rushing out from the centre
			const z = 0.05 + 8 * Math.max(0, d);
			const r = (F * 1.1) / z;
			const o = fadeIn * clamp(d * 10 + 0.3, 0, 1);
			svg.push(
				<g key={k} opacity={o}>
					<circle cx={W / 2} cy={H / 2} r={r} fill="none" stroke="#bfe6ff" strokeWidth={Math.max(2, r * 0.05)} opacity={0.5} />
					<circle cx={W / 2} cy={H / 2} r={r * 0.97} fill="none" stroke="#ffffff" strokeWidth={Math.max(1, r * 0.01)} opacity={0.8} />
				</g>,
			);
			if (labels && r < 700 && r > 60) tags.push(<Tag key={k + 't'} name={l.name} x={W / 2} y={clamp(H / 2 - r - 40, 360, 760)} o={o * clamp((700 - r) / 200, 0, 1)} align="center" />);
			continue;
		}
		if (l.look === 'cloud') {
			const z = 0.08 + 9 * Math.max(0, d);
			const s = F / z;
			const o = fadeIn * clamp(d * 14, 0, 1);
			svg.push(
				<g key={k} opacity={o}>
					{Array.from({length: 9}, (_, c) => (
						<ellipse key={c} cx={W / 2 + (rand(k + 'x' + c) - 0.5) * s * 2.4} cy={H / 2 + 60 + (rand(k + 'y' + c) - 0.5) * s * 0.5} rx={s * (0.7 + rand(k + 'r' + c) * 0.6)} ry={s * (0.25 + rand(k + 'q' + c) * 0.2)} fill="#ffffff" opacity={0.85} />
					))}
				</g>,
			);
			continue;
		}
		// Bodies in 3D, passing to one side
		const z = 0.1 + 9 * Math.pow(Math.max(0, d), 1.25) + (d < 0 ? d * 0.6 : 0);
		if (z <= 0.02) continue;
		const ox = side * (l.look === 'galaxy' || l.look === 'nebula' ? 1.6 : l.look === 'satellite' ? 2.0 : 1.35);
		const oy = l.look === 'aircraft' || l.look === 'creature' || l.look === 'wreck' ? 0.45 : -0.3 + (i % 3) * 0.2;
		const R = ({sun: 1.0, star: 0.45, redDwarf: 0.4, galaxy: 2.6, nebula: 2.8, cluster: 1.6, blackHole: 0.6, satellite: 0.5, aircraft: 0.6, creature: 0.9, wreck: 1.1, earth: 0.85} as Record<string, number>)[l.look] ?? BODY[l.look]?.R ?? 0.8;
		const x = W / 2 + (F * ox) / z;
		const y = H / 2 + (F * oy) / z;
		const r = (F * R) / z;
		if (x + r * 3 < -200 || x - r * 3 > W + 200 || r > 9000) continue;
		const id = `${k}b`;
		let el: React.ReactNode;
		switch (l.look) {
			case 'sun':
				el = <Glow id={id} x={x} y={y} r={r} core="#fff1b8" halo="#ffb84a" size={3.6} />;
				break;
			case 'star':
				el = <Glow id={id} x={x} y={y} r={r} core="#e6eeff" halo="#9ab8ff" size={4} />;
				break;
			case 'redDwarf':
				el = <Glow id={id} x={x} y={y} r={r} core="#ffb08a" halo="#ff5a2a" size={3.4} />;
				break;
			case 'earth':
				el = <MiniGlobe x={x} y={y} r={r} t={t} id={id} spin={2} light={[-1, -0.4]} />;
				break;
			case 'galaxy':
				el = <Galaxy id={id} x={x} y={y} r={r} seed={k} tilt={side * 18} />;
				break;
			case 'nebula':
				el = <Nebula id={id} x={x} y={y} r={r} seed={k} />;
				break;
			case 'cluster':
				el = <Cluster x={x} y={y} r={r} seed={k} />;
				break;
			case 'blackHole':
				el = <BlackHole id={id} x={x} y={y} r={r} />;
				break;
			case 'satellite':
				el = <Satellite x={x} y={y} r={r} />;
				break;
			case 'aircraft':
				el = <Plane x={x} y={y} r={r} flip={side < 0} />;
				break;
			case 'creature':
				el = <Whale x={x} y={y} r={r} glow={world === 'abyss' || world === 'deepSea'} flip={side < 0} />;
				break;
			case 'wreck':
				el = <Wreck x={x} y={y} r={r} />;
				break;
			case 'ringedGiant':
				el = (
					<g>
						<ellipse cx={x} cy={y} rx={r * 2.1} ry={r * 0.45} fill="none" stroke="#d9c49a" strokeWidth={Math.max(1, r * 0.22)} opacity={0.55} transform={`rotate(-14 ${x} ${y})`} />
						<Sphere id={id} x={x} y={y} r={r} look={l.look} seed={k} />
						<path d={`M${x - r * 2.1},${y} A${r * 2.1},${r * 0.45} 0 0 0 ${x + r * 2.1},${y}`} fill="none" stroke="#e8d6ae" strokeWidth={Math.max(1, r * 0.22)} opacity={0.7} transform={`rotate(-14 ${x} ${y})`} />
					</g>
				);
				break;
			default:
				el = <Sphere id={id} x={x} y={y} r={r} look={l.look} seed={k} />;
		}
		svg.push(<g key={k} opacity={fadeIn}>{el}</g>);
		if (labels && d > 0.04 && r < 520) {
			// Keep the whole label on screen (Inter 700 24px with 0.24em tracking ≈ 20.5 px per letter)
			const tw = l.name.length * 24 + 34;
			const lx = side > 0 ? clamp(x + r + 40, 120, W - 110 - tw) : clamp(x - r - 40, 110 + tw, W - 120);
			const ly = clamp(y - r * 0.4, 330, 760);
			tags.push(<Tag key={k + 't'} name={l.name} x={lx} y={ly} o={fadeIn * clamp((d - 0.04) * 10, 0, 1)} align={side > 0 ? 'left' : 'right'} />);
		}
	}
	return (
		<>
			<svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{position: 'absolute', inset: 0}}>
				{svg}
			</svg>
			{tags}
		</>
	);
};

const Tag: React.FC<{name: string; x: number; y: number; o: number; align: 'left' | 'right' | 'center'}> = ({name, x, y, o, align}) => {
	if (o <= 0.01) return null;
	const style: React.CSSProperties = {
		position: 'absolute',
		top: y - 18,
		fontFamily: JFONTS.brand,
		fontWeight: 700,
		fontSize: 26,
		letterSpacing: '0.16em',
		color: '#ffe2a0',
		opacity: o,
		whiteSpace: 'nowrap',
		textShadow: '0 1px 4px rgba(0,0,0,0.9), 0 0 18px rgba(0,0,0,0.8)',
		background: 'rgba(4,6,12,0.62)',
		padding: '3px 10px',
		borderRadius: 4,
	};
	if (align === 'left') style.left = x;
	else if (align === 'right') style.right = W - x;
	else {
		// Centred on x, sized to the text (so the box never spans the HUD)
		style.left = x;
		style.transform = 'translateX(-50%)';
	}
	return (
		<AuditText kind="landmark-label" color="#ffe2a0" style={style}>
			{name.toUpperCase()}
		</AuditText>
	);
};
