/**
 * Sky and space worlds: the climb above the clouds, the curve of the Earth
 * at the edge of space, orbit, and a 3D star tunnel that rushes past you,
 * tinted for each region (solar system, nebula, galaxy, intergalactic, void).
 */
import React from 'react';
import {mix} from '../../storyboard/palette';
import {rand} from '../../engine/core/motion';
import {MiniGlobe} from '../../engine/scenes/MiniGlobe';

const W = 1920;
const H = 1080;

/** Above the clouds: a cloud deck rushing beneath you, sky darkening as you climb. */
export const SkyWorld: React.FC<{flow: number; speed: number; t: number; seed: string; height: number}> = ({flow, speed, t, seed, height}) => {
	// height 0..1 from low sky to the edge of space
	const top = mix('#4d86c9', '#050b1c', height);
	const horizonC = mix('#cfe3f4', '#22508a', height);
	const horizonY = 560 + height * 140;
	const curve = height * 900;
	const clouds: React.ReactNode[] = [];
	const f = 900;
	const camAbove = 1;
	for (let i = 0; i < 70; i++) {
		const k = seed + 'cd' + i;
		const z = ((rand(k + 'z') * 60 - flow * 6) % 60 + 60) % 60 + 0.8;
		const x = (rand(k + 'x') - 0.5) * 120;
		const sx = W / 2 + (f * x) / z;
		const sy = horizonY + (f * camAbove) / z;
		const s = (f / z) * (1.5 + rand(k + 's') * 2.5);
		const o = Math.min(1, (60 - z) / 15) * (1 - height * 0.85);
		clouds.push({z, el: <ellipse key={i} cx={sx} cy={sy} rx={s * 1.8} ry={s * 0.35} fill={mix('#ffffff', horizonC, 0.25)} opacity={0.85 * o} />} as never);
	}
	(clouds as unknown as {z: number; el: React.ReactNode}[]).sort((a, b) => b.z - a.z);
	return (
		<svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{position: 'absolute', inset: 0}}>
			<defs>
				<linearGradient id={`${seed}sk`} x1="0" y1="0" x2="0" y2="1">
					<stop offset="0" stopColor={top} />
					<stop offset={String(horizonY / H)} stopColor={horizonC} />
					<stop offset="1" stopColor={mix(horizonC, '#ffffff', 0.4 * (1 - height))} />
				</linearGradient>
			</defs>
			<rect width={W} height={H} fill={`url(#${seed}sk)`} />
			{height > 0.4
				? Array.from({length: 120}, (_, i) => <circle key={'st' + i} cx={rand(seed + 'sx' + i) * W} cy={rand(seed + 'sy' + i) * horizonY * 0.8} r={0.6 + rand(seed + 'sr' + i)} fill="#ffffff" opacity={(height - 0.4) * 1.4 * (0.4 + 0.6 * rand(seed + 'so' + i))} />)
				: null}
			{/* the ground far below, curving away as you climb */}
			<path d={`M-200,${horizonY} Q${W / 2},${horizonY - curve} ${W + 200},${horizonY} L${W + 200},${H} L-200,${H} Z`} fill={mix('#d8e6f2', '#2c4a6e', Math.pow(height, 1.4) * 0.9)} opacity={0.9} />
			<path d={`M-200,${horizonY} Q${W / 2},${horizonY - curve} ${W + 200},${horizonY}`} stroke={mix('#ffffff', '#8fd0ff', height)} strokeWidth={6 + height * 10} fill="none" opacity={0.5} />
			{(clouds as unknown as {el: React.ReactNode}[]).map((c) => c.el)}
			{speed > 0 ? null : null}
			{t < 0 ? null : null}
		</svg>
	);
};

/** Orbit: the curve of a real-coastline Earth below, black sky above. */
export const OrbitWorld: React.FC<{t: number; seed: string; away: number}> = ({t, seed, away}) => {
	// away 0..1: Earth shrinks behind you as you leave
	const r = 2600 - away * 2350;
	const cy = 1080 + r - 420 + away * 650;
	return (
		<svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{position: 'absolute', inset: 0}}>
			<rect width={W} height={H} fill="#02040a" />
			{Array.from({length: 260}, (_, i) => <circle key={i} cx={rand(seed + 'ox' + i) * W} cy={rand(seed + 'oy' + i) * H} r={0.5 + rand(seed + 'or' + i) * 1.2} fill="#ffffff" opacity={0.3 + 0.6 * rand(seed + 'oo' + i)} />)}
			<MiniGlobe x={W / 2} y={cy} r={r} t={t} id={`${seed}orb`} spin={1.5} lon={-20} lat={20} light={[0.6, -1]} />
		</svg>
	);
};

const TINTS: Record<string, {bg: string; glow: string; glow2: string; star: string; density: number}> = {
	nearSpace: {bg: '#02040a', glow: '#1a2f55', glow2: '#000000', star: '#ffffff', density: 0.6},
	innerSolar: {bg: '#05040a', glow: '#3a2410', glow2: '#120a1c', star: '#fff6e0', density: 0.6},
	outerSolar: {bg: '#02040c', glow: '#0c1e3a', glow2: '#070a18', star: '#dfe9ff', density: 0.7},
	interstellar: {bg: '#010208', glow: '#14203f', glow2: '#1b0f28', star: '#ffffff', density: 1},
	nebula: {bg: '#090312', glow: '#7a2a6a', glow2: '#1f4a7a', star: '#ffe8f6', density: 1},
	galaxy: {bg: '#07050a', glow: '#6a4a2a', glow2: '#2a2050', star: '#fff0d8', density: 1.2},
	intergalactic: {bg: '#010103', glow: '#0e0e24', glow2: '#000000', star: '#cfd8ff', density: 0.35},
	void: {bg: '#000000', glow: '#050508', glow2: '#000000', star: '#9aa4c0', density: 0.12},
};

/** A 3D star field rushing at you; streak length follows how fast you escalate. */
export const SpaceWorld: React.FC<{region: string; flow: number; flowSpeed: number; t: number; seed: string}> = ({region, flow, flowSpeed, t, seed}) => {
	const T = TINTS[region] ?? TINTS.interstellar;
	const n = Math.round(520 * T.density);
	const f = 700;
	const Z = 40;
	const streak = Math.min(1, flowSpeed / 3.5);
	const stars: React.ReactNode[] = [];
	for (let i = 0; i < n; i++) {
		const k = seed + 'ss' + i;
		const x = (rand(k + 'x') - 0.5) * 60;
		const y = (rand(k + 'y') - 0.5) * 34;
		const z = ((rand(k + 'z') * Z - flow * 4) % Z + Z) % Z + 0.2;
		const z2 = z + 0.6 + streak * 5;
		const sx = W / 2 + (f * x) / z;
		const sy = H / 2 + (f * y) / z;
		const ex = W / 2 + (f * x) / z2;
		const ey = H / 2 + (f * y) / z2;
		const near = 1 - z / Z;
		const o = Math.min(1, near * 1.6) * (0.35 + 0.65 * rand(k + 'b'));
		if (sx < -50 || sx > W + 50 || sy < -50 || sy > H + 50) continue;
		stars.push(<line key={i} x1={ex} y1={ey} x2={sx} y2={sy} stroke={T.star} strokeWidth={0.6 + near * 1.8} strokeLinecap="round" opacity={o} />);
	}
	const g = 0.8 + 0.2 * Math.sin(t * 0.3);
	return (
		<svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{position: 'absolute', inset: 0}}>
			<defs>
				<radialGradient id={`${seed}${region}g1`} cx="45%" cy="45%" r="65%">
					<stop offset="0" stopColor={T.glow} stopOpacity={0.9 * g} />
					<stop offset="1" stopColor={T.bg} stopOpacity={0} />
				</radialGradient>
				<radialGradient id={`${seed}${region}g2`} cx="70%" cy="65%" r="55%">
					<stop offset="0" stopColor={T.glow2} stopOpacity={0.8} />
					<stop offset="1" stopColor={T.bg} stopOpacity={0} />
				</radialGradient>
				<radialGradient id={`${seed}gxg`}>
					<stop offset="0" stopColor="#fff0d8" stopOpacity={0.9} />
					<stop offset="0.3" stopColor="#c8b8ff" stopOpacity={0.35} />
					<stop offset="1" stopColor="#8090ff" stopOpacity={0} />
				</radialGradient>
			</defs>
			<rect width={W} height={H} fill={T.bg} />
			<rect width={W} height={H} fill={`url(#${seed}${region}g1)`} />
			<rect width={W} height={H} fill={`url(#${seed}${region}g2)`} />
			{region === 'galaxy' ? <ellipse cx={W / 2} cy={H / 2} rx={W * 0.9} ry={130} fill="#f5d9b0" opacity={0.08} transform={`rotate(-12 ${W / 2} ${H / 2})`} /> : null}
			{region === 'intergalactic' || region === 'void'
				? Array.from({length: region === 'void' ? 8 : 34}, (_, i) => {
						const k = seed + 'gx' + i;
						const z = ((rand(k + 'z') * Z - flow * 1.2) % Z + Z) % Z + 1;
						const x = W / 2 + (f * (rand(k + 'x') - 0.5) * 70) / z;
						const y = H / 2 + (f * (rand(k + 'y') - 0.5) * 40) / z;
						const s = Math.min(90, (f / z) * 0.35);
						const o = Math.min(1, (1 - z / Z) * 2.2) * (region === 'void' ? 0.5 : 0.9);
						return (
							<g key={'gx' + i} opacity={o} transform={`rotate(${rand(k + 'r') * 180} ${x} ${y})`}>
								<ellipse cx={x} cy={y} rx={s * 2} ry={s * 0.6} fill={`url(#${seed}gxg)`} />
								<circle cx={x} cy={y} r={Math.max(0.8, s * 0.14)} fill="#fff4e0" />
							</g>
						);
					})
				: null}
			{stars}
		</svg>
	);
};
