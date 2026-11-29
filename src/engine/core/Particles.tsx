/**
 * Deterministic particle systems drawn in SVG: rain, snow, dust, embers,
 * stars, ash, bubbles, marine snow, sparks. Positions are pure functions of
 * time, so every frame is reproducible and motion is perfectly continuous
 * at 60 fps (no per-frame randomness, no popping).
 */
import React, {useMemo} from 'react';
import {AbsoluteFill} from 'remotion';
import {mod, rand} from './motion';
import {useSceneTime} from './context';

export type ParticleKind =
	| 'rain'
	| 'snow'
	| 'dust'
	| 'embers'
	| 'stars'
	| 'ash'
	| 'bubbles'
	| 'marineSnow'
	| 'sparks';

type P = {x: number; y: number; r: number; v: number; ph: number; a: number; w: number};

const W = 1920;
const H = 1080;
const M = 120; // off-screen margin so wrapping never shows

export const Particles: React.FC<{
	kind: ParticleKind;
	count?: number;
	color?: string;
	intensity?: number;
	/** Wind in px/s, positive = to the right */
	wind?: number;
	seed?: string;
	/** Bigger, faster, blurrier-looking particles for a near layer */
	near?: boolean;
	opacity?: number;
	style?: React.CSSProperties;
}> = ({kind, count, color = '#ffffff', intensity = 0.5, wind = 0, seed = 'p', near = false, opacity = 1, style}) => {
	const {t, dur} = useSceneTime();
	const n = Math.round(
		(count ?? defaultCount(kind)) * (0.35 + intensity * 0.9) * (near ? 0.35 : 1),
	);
	const ps = useMemo<P[]>(
		() =>
			Array.from({length: n}, (_, i) => {
				const s = `${seed}-${kind}-${near ? 'n' : 'f'}-${i}`;
				return {
					x: rand(s + 'x') * (W + 2 * M) - M,
					y: rand(s + 'y') * (H + 2 * M) - M,
					r: rand(s + 'r'),
					v: rand(s + 'v'),
					ph: rand(s + 'p') * Math.PI * 2,
					a: rand(s + 'a'),
					w: rand(s + 'w'),
				};
			}),
		[n, seed, kind, near],
	);
	// Particles fade in over the first half second of the scene and out at the end
	const life = Math.min(1, t / 0.6, Math.max(0, (dur - t) / 0.6));
	const scale = near ? 2.2 : 1;
	const wrapW = W + 2 * M;
	const wrapH = H + 2 * M;

	const els: React.ReactNode[] = [];
	ps.forEach((p, i) => {
		switch (kind) {
			case 'rain': {
				const speed = (1500 + p.v * 900) * scale;
				const len = (28 + p.r * 40) * scale;
				const drift = wind + 120;
				const x = mod(p.x + drift * t, wrapW) - M;
				const y = mod(p.y + speed * t, wrapH) - M;
				const dx = (drift / speed) * len;
				els.push(
					<line key={i} x1={x} y1={y} x2={x + dx} y2={y + len} stroke={color} strokeWidth={(0.9 + p.r * 1.3) * scale} strokeLinecap="round" opacity={0.18 + p.a * 0.32} />,
				);
				break;
			}
			case 'snow':
			case 'ash': {
				const isAsh = kind === 'ash';
				const speed = (isAsh ? 25 + p.v * 45 : 45 + p.v * 70) * scale;
				const sway = Math.sin(t * (0.6 + p.w * 0.8) + p.ph) * (20 + p.r * 30);
				const x = mod(p.x + wind * t + sway, wrapW) - M;
				const y = mod(p.y + speed * t, wrapH) - M;
				const r = (isAsh ? 1.2 + p.r * 2.6 : 1.4 + p.r * 3.4) * scale;
				if (isAsh) {
					const rot = (t * (40 + p.w * 90) + p.ph * 57) % 360;
					els.push(
						<ellipse key={i} cx={x} cy={y} rx={r * 1.6} ry={r * 0.7} fill={color} opacity={0.35 + p.a * 0.45} transform={`rotate(${rot.toFixed(1)} ${x.toFixed(1)} ${y.toFixed(1)})`} />,
					);
				} else {
					els.push(<circle key={i} cx={x} cy={y} r={r} fill={color} opacity={0.45 + p.a * 0.5} />);
				}
				break;
			}
			case 'dust':
			case 'marineSnow': {
				const isMarine = kind === 'marineSnow';
				const vx = (p.v - 0.5) * 22 + wind * 0.3;
				const vy = isMarine ? 10 + p.v * 18 : (p.w - 0.6) * 14;
				const x = mod(p.x + vx * t + Math.sin(t * 0.3 + p.ph) * 18, wrapW) - M;
				const y = mod(p.y + vy * t + Math.cos(t * 0.25 + p.ph) * 12, wrapH) - M;
				const tw = 0.55 + 0.45 * Math.sin(t * (0.8 + p.w * 1.6) + p.ph);
				const r = (0.8 + p.r * 2.2) * scale;
				els.push(<circle key={i} cx={x} cy={y} r={r} fill={color} opacity={(0.12 + p.a * 0.45) * tw} />);
				break;
			}
			case 'embers':
			case 'sparks': {
				const isSpark = kind === 'sparks';
				const speed = (isSpark ? 160 + p.v * 260 : 40 + p.v * 110) * scale;
				const sway = Math.sin(t * (1.2 + p.w * 1.5) + p.ph) * (isSpark ? 8 : 26);
				const x = mod(p.x + wind * t + sway, wrapW) - M;
				const y = mod(p.y - speed * t, wrapH) - M;
				const flicker = 0.55 + 0.45 * Math.sin(t * (5 + p.w * 7) + p.ph);
				const r = (isSpark ? 0.9 + p.r * 1.4 : 1.3 + p.r * 2.8) * scale;
				els.push(
					<g key={i} opacity={(0.4 + p.a * 0.6) * flicker}>
						<circle cx={x} cy={y} r={r * 3.2} fill={color} opacity={0.18} />
						<circle cx={x} cy={y} r={r} fill={color} />
					</g>,
				);
				break;
			}
			case 'bubbles': {
				const speed = (35 + p.v * 70) * scale;
				const sway = Math.sin(t * (1 + p.w) + p.ph) * 14;
				const x = mod(p.x + sway, wrapW) - M;
				const y = mod(p.y - speed * t, wrapH) - M;
				const r = (2 + p.r * 7) * scale;
				els.push(<circle key={i} cx={x} cy={y} r={r} fill="none" stroke={color} strokeWidth={1.2} opacity={0.25 + p.a * 0.35} />);
				break;
			}
			case 'stars': {
				const x = p.x;
				const y = p.y;
				const tw = 0.6 + 0.4 * Math.sin(t * (0.5 + p.w * 2.2) + p.ph);
				const big = p.r > 0.965;
				const r = big ? 1.8 + p.v * 1.2 : 0.5 + p.r * 1.3;
				els.push(
					<g key={i} opacity={(0.35 + p.a * 0.65) * tw}>
						{big ? <circle cx={x} cy={y} r={r * 4} fill={color} opacity={0.12} /> : null}
						<circle cx={x} cy={y} r={r} fill={color} />
					</g>,
				);
				break;
			}
		}
	});

	return (
		<AbsoluteFill style={{opacity: life * opacity, ...style}}>
			<svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{overflow: 'visible'}}>
				{els}
			</svg>
		</AbsoluteFill>
	);
};

const defaultCount = (k: ParticleKind) => {
	switch (k) {
		case 'rain':
			return 420;
		case 'snow':
			return 260;
		case 'ash':
			return 200;
		case 'dust':
			return 140;
		case 'marineSnow':
			return 220;
		case 'embers':
			return 90;
		case 'sparks':
			return 70;
		case 'bubbles':
			return 60;
		case 'stars':
			return 420;
	}
};
