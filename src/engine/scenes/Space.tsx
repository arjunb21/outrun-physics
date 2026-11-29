import React from 'react';
import {AbsoluteFill} from 'remotion';
import type {SceneOf} from '../../storyboard/schema';
import type {TimedCaption} from '../../storyboard/timeline';
import {alpha, mix} from '../../storyboard/palette';
import {GlowClouds, GradientSky} from '../core/Backdrop';
import {Layer} from '../core/Camera';
import {Particles} from '../core/Particles';
import {useLook, useSceneTime} from '../core/context';
import {EASE, lerp, rand, ramp} from '../core/motion';
import {AuditText, Captions, LABEL_BACKING} from '../core/Text';
import {MiniGlobe} from './MiniGlobe';

type Kind = SceneOf<'space'>['visual']['bodies'][number]['kind'];

const BODY: Record<Kind, {a: string; b: string; atmo?: string}> = {
	earth: {a: '#4f8fc8', b: '#0d2a4a', atmo: '#8fd0ff'},
	moon: {a: '#d8d4ca', b: '#5a5750'},
	mars: {a: '#d9774a', b: '#5a2414', atmo: '#ffb08a'},
	venus: {a: '#f0d9a0', b: '#8a6a30', atmo: '#ffe8b0'},
	ice: {a: '#e4f2fa', b: '#6d8ea8', atmo: '#cfeaff'},
	lava: {a: '#ff7a2a', b: '#3a0a04', atmo: '#ff9a5a'},
	gasGiant: {a: '#e0b88a', b: '#6a4428'},
	ringedGiant: {a: '#ead1a0', b: '#7a5a30'},
	sun: {a: '#fff6d8', b: '#ffb030'},
	redDwarf: {a: '#ffb08a', b: '#d0401a'},
	blackHole: {a: '#000000', b: '#000000'},
	asteroid: {a: '#8a8378', b: '#3a3630'},
	comet: {a: '#e8f4ff', b: '#7aa0c0'},
};

/** Planets, moons, stars and black holes; bodies can drift, grow or approach. */
export const Space: React.FC<{scene: SceneOf<'space'>; captions: TimedCaption[]}> = ({scene, captions}) => {
	const v = scene.visual;
	const {palette, fonts} = useLook();
	const {t, dur, seed} = useSceneTime();
	const p = ramp(t, 0, dur, EASE.inOut);
	const light = {left: [-1, -0.2], right: [1, -0.2], top: [0, -1], behind: [0, 0], front: [0, 0]}[v.lightFrom] as [number, number];
	const bodies = v.bodies.map((b) => ({
		...b,
		px: lerp(b.x, b.xEnd ?? b.x, p) * 1920,
		py: lerp(b.y, b.yEnd ?? b.y, p) * 1080,
		r: lerp(b.size, b.sizeEnd ?? b.size, p) * 1080,
	}));
	// Draw the biggest (nearest) last
	const order = bodies.map((b, i) => ({b, i})).sort((a, c) => a.b.r - c.b.r);
	const orbit = v.orbitOf !== undefined ? bodies[v.orbitOf] : undefined;

	return (
		<AbsoluteFill style={{background: '#010208'}}>
			<Layer depth={0.06}>
				<GradientSky top="#010208" bottom={mix('#010208', palette.bg1, 0.35)} glowColor={palette.glow} glowAt={[0.3, 0.4]} glowSize={0.9} />
				<GlowClouds color={palette.glow} strength={0.04 + v.nebula * 0.12} count={5} seed={seed} />
				<GlowClouds color={palette.accent} strength={v.nebula * 0.06} count={3} seed={seed + 'n2'} />
			</Layer>
			<Layer depth={0.1}>
				<Particles kind="stars" seed={seed} intensity={0.3 + v.starDensity * 0.7} />
			</Layer>
			<Layer depth={0.22}>
				<Particles kind="stars" seed={seed + 'near'} intensity={v.starDensity * 0.4} />
			</Layer>
			<Layer depth={0.6}>
				<svg width={1920} height={1080} viewBox="0 0 1920 1080" style={{position: 'absolute', overflow: 'visible'}}>
					{orbit ? <ellipse cx={orbit.px} cy={orbit.py} rx={orbit.r * 3.2} ry={orbit.r * 0.9} fill="none" stroke={alpha(palette.text, 0.22)} strokeWidth={2} strokeDasharray="4 10" /> : null}
					{order.map(({b, i}) => (
						<Body key={i} kind={b.kind} x={b.px} y={b.py} r={b.r} light={light} t={t} id={`${scene.id}-${i}`} seed={seed + i} />
					))}
				</svg>
			</Layer>
			<Layer depth={0.6}>
				{bodies.map((b, i) =>
					b.label ? (
						<AuditText key={i} kind="body-label" color={palette.text} style={{position: 'absolute', left: b.px + b.r * 0.75 + 14, top: b.py - b.r * 0.75 - 40, opacity: ramp(t, 0.6 + i * 0.3, 1.3 + i * 0.3, EASE.out), fontFamily: fonts.body, fontWeight: 800, fontSize: 30, letterSpacing: '0.12em', color: palette.text, textTransform: 'uppercase', whiteSpace: 'nowrap', ...LABEL_BACKING}}>
							{b.label}
						</AuditText>
					) : null,
				)}
			</Layer>
			<Captions captions={captions} zone="bottom" />
		</AbsoluteFill>
	);
};

const Body: React.FC<{kind: Kind; x: number; y: number; r: number; light: [number, number]; t: number; id: string; seed: string}> = ({kind, x, y, r, light, t, id, seed}) => {
	const c = BODY[kind];
	const lx = 50 + light[0] * 22;
	const ly = 50 + light[1] * 22;
	if (kind === 'sun' || kind === 'redDwarf') {
		const pulse = 1 + 0.02 * Math.sin(t * 1.4);
		return (
			<g>
				<defs>
					<radialGradient id={`${id}-c`}>
						<stop offset="0" stopColor={c.a} stopOpacity={0.9} />
						<stop offset="0.35" stopColor={c.b} stopOpacity={0.35} />
						<stop offset="1" stopColor={c.b} stopOpacity={0} />
					</radialGradient>
					<radialGradient id={`${id}-d`} cx="45%" cy="45%">
						<stop offset="0" stopColor="#ffffff" />
						<stop offset="0.7" stopColor={c.a} />
						<stop offset="1" stopColor={c.b} />
					</radialGradient>
				</defs>
				<circle cx={x} cy={y} r={r * 4 * pulse} fill={`url(#${id}-c)`} />
				<circle cx={x} cy={y} r={r} fill={`url(#${id}-d)`} />
			</g>
		);
	}
	if (kind === 'blackHole') {
		const rot = t * 8;
		return (
			<g>
				<defs>
					<radialGradient id={`${id}-glow`}>
						<stop offset="0.3" stopColor="#ffb060" stopOpacity={0.6} />
						<stop offset="0.55" stopColor="#ff6a2a" stopOpacity={0.25} />
						<stop offset="1" stopColor="#ff6a2a" stopOpacity={0} />
					</radialGradient>
				</defs>
				<circle cx={x} cy={y} r={r * 3} fill={`url(#${id}-glow)`} />
				<ellipse cx={x} cy={y} rx={r * 2.7} ry={r * 0.55} fill="none" stroke="#ffd29a" strokeWidth={r * 0.28} opacity={0.75} transform={`rotate(${-12 + Math.sin(rot * 0.01) * 2} ${x} ${y})`} />
				<circle cx={x} cy={y} r={r * 1.08} fill="none" stroke="#ffe8c0" strokeWidth={r * 0.06} opacity={0.9} />
				<circle cx={x} cy={y} r={r} fill="#000000" />
				<path d={`M${x - r * 2.7},${y} A${r * 2.7},${r * 0.55} 0 0 0 ${x + r * 2.7},${y}`} fill="none" stroke="#fff0d0" strokeWidth={r * 0.22} opacity={0.85} transform={`rotate(-12 ${x} ${y})`} />
			</g>
		);
	}
	if (kind === 'comet') {
		return (
			<g>
				<defs>
					<linearGradient id={`${id}-tail`} x1="1" y1="0" x2="0" y2="0">
						<stop offset="0" stopColor="#e8f4ff" stopOpacity={0.7} />
						<stop offset="1" stopColor="#e8f4ff" stopOpacity={0} />
					</linearGradient>
				</defs>
				<polygon points={`${x},${y - r} ${x},${y + r} ${x - r * 30},${y + r * 6} ${x - r * 30},${y - r * 2}`} fill={`url(#${id}-tail)`} />
				<circle cx={x} cy={y} r={r} fill="#ffffff" />
			</g>
		);
	}
	if (kind === 'asteroid') {
		const pts = Array.from({length: 11}, (_, i) => {
			const a = (i / 11) * Math.PI * 2 + t * 0.15;
			const rr = r * (0.75 + rand(seed + 'a' + i) * 0.35);
			return `${(x + Math.cos(a) * rr).toFixed(1)},${(y + Math.sin(a) * rr * 0.8).toFixed(1)}`;
		});
		return (
			<g>
				<defs>
					<radialGradient id={`${id}-a`} cx={`${lx}%`} cy={`${ly}%`} r="75%">
						<stop offset="0" stopColor={c.a} />
						<stop offset="1" stopColor="#0a0908" />
					</radialGradient>
				</defs>
				<polygon points={pts.join(' ')} fill={`url(#${id}-a)`} />
			</g>
		);
	}
	if (kind === 'earth') {
		const lit = light[0] !== 0 || light[1] !== 0;
		return <MiniGlobe x={x} y={y} r={r} t={t} id={id} light={lit ? light : [-1, 0]} shade={lit} />;
	}
	const rings = kind === 'ringedGiant';
	const len = Math.hypot(light[0], light[1]) || 1;
	const ux = light[0] / len;
	const uy = light[1] / len;
	const shaded = light[0] !== 0 || light[1] !== 0;
	const bands = kind === 'gasGiant' || rings;
	return (
		<g>
			<defs>
				<radialGradient id={`${id}-s`} cx={`${lx}%`} cy={`${ly}%`} r="80%">
					<stop offset="0" stopColor={mix(c.a, '#ffffff', 0.15)} />
					<stop offset="0.55" stopColor={c.a} />
					<stop offset="1" stopColor={mix(c.b, '#000000', 0.6)} />
				</radialGradient>
				<clipPath id={`${id}-clip`}>
					<circle cx={x} cy={y} r={r} />
				</clipPath>
				<linearGradient id={`${id}-night`} gradientUnits="userSpaceOnUse" x1={x + ux * r * 0.15} y1={y + uy * r * 0.15} x2={x - ux * r * 0.7} y2={y - uy * r * 0.7}>
					<stop offset="0" stopColor="#000000" stopOpacity={0} />
					<stop offset="1" stopColor="#000000" stopOpacity={0.9} />
				</linearGradient>
				{c.atmo ? (
					<radialGradient id={`${id}-atmo`}>
						<stop offset="0.9" stopColor={c.atmo} stopOpacity={0} />
						<stop offset="0.94" stopColor={c.atmo} stopOpacity={0.45} />
						<stop offset="1" stopColor={c.atmo} stopOpacity={0} />
					</radialGradient>
				) : null}
			</defs>
			{rings ? <ellipse cx={x} cy={y} rx={r * 2.2} ry={r * 0.45} fill="none" stroke={alpha(c.a, 0.55)} strokeWidth={r * 0.28} transform={`rotate(-14 ${x} ${y})`} /> : null}
			{c.atmo ? <circle cx={x} cy={y} r={r * 1.1} fill={`url(#${id}-atmo)`} /> : null}
			<circle cx={x} cy={y} r={r} fill={`url(#${id}-s)`} />
			<g clipPath={`url(#${id}-clip)`}>
				{bands
					? Array.from({length: 9}, (_, i) => (
							<rect key={i} x={x - r * 1.2} y={y - r + (i / 9) * 2 * r + Math.sin(t * 0.3 + i) * 2} width={r * 2.4} height={r * (0.06 + rand(seed + 'b' + i) * 0.1)} fill={i % 2 ? mix(c.b, '#000000', 0.2) : mix(c.a, '#ffffff', 0.2)} opacity={0.35} />
						))
					: null}
				{kind === 'moon' || kind === 'mars' || kind === 'ice'
					? Array.from({length: 8}, (_, i) => (
							<circle key={i} cx={x + (rand(seed + 'cx' + i) - 0.5) * r * 1.5} cy={y + (rand(seed + 'cy' + i) - 0.5) * r * 1.5} r={r * (0.05 + rand(seed + 'cr' + i) * 0.12)} fill={mix(c.b, '#000000', 0.1)} opacity={0.35} />
						))
					: null}
				{kind === 'lava'
					? Array.from({length: 6}, (_, i) => (
							<path key={i} d={`M${x - r + rand(seed + 'lx' + i) * r * 2},${y - r} q${r * 0.2},${r} ${-r * 0.1},${r * 2}`} stroke="#ffcf6a" strokeWidth={r * 0.03} fill="none" opacity={0.5 + 0.3 * Math.sin(t * 2 + i)} />
						))
					: null}
				{/* night side with a soft terminator */}
				{shaded ? <rect x={x - r} y={y - r} width={r * 2} height={r * 2} fill={`url(#${id}-night)`} /> : null}
			</g>
			{rings ? <path d={`M${x - r * 2.2},${y} A${r * 2.2},${r * 0.45} 0 0 0 ${x + r * 2.2},${y}`} fill="none" stroke={alpha(c.a, 0.75)} strokeWidth={r * 0.28} transform={`rotate(-14 ${x} ${y})`} /> : null}
		</g>
	);
};
