/**
 * Atmospheric backgrounds: deep gradients, drifting glow clouds, fog banks,
 * auroras and a particle layer. Built from cheap radial gradients (no CSS
 * blur), so they stay fast to render at 1080p60.
 */
import React from 'react';
import {AbsoluteFill} from 'remotion';
import type {BACKDROPS} from '../../storyboard/visuals';
import {alpha, mix} from '../../storyboard/palette';
import {Layer} from './Camera';
import {Particles} from './Particles';
import {useLook, useSceneTime} from './context';
import {smoothNoise} from './motion';

export type BackdropKind = (typeof BACKDROPS)[number];

export const GradientSky: React.FC<{top?: string; bottom?: string; glowAt?: [number, number]; glowColor?: string; glowSize?: number}> = ({
	top,
	bottom,
	glowAt = [0.5, 0.55],
	glowColor,
	glowSize = 0.7,
}) => {
	const {palette} = useLook();
	const t0 = top ?? palette.bg0;
	const b0 = bottom ?? palette.bg1;
	const g = glowColor ?? palette.glow;
	return (
		<AbsoluteFill
			style={{
				inset: '-10%',
				width: '120%',
				height: '120%',
				background: `radial-gradient(ellipse ${glowSize * 100}% ${glowSize * 80}% at ${glowAt[0] * 100}% ${glowAt[1] * 100}%, ${alpha(g, 0.22)} 0%, ${alpha(g, 0.07)} 40%, transparent 70%), linear-gradient(180deg, ${t0} 0%, ${mix(t0, b0, 0.5)} 55%, ${b0} 100%)`,
			}}
		/>
	);
};

/** Large soft clouds of colour that drift slowly. */
export const GlowClouds: React.FC<{color?: string; count?: number; strength?: number; seed?: string}> = ({color, count = 4, strength = 0.16, seed = 'gc'}) => {
	const {palette} = useLook();
	const {t} = useSceneTime();
	const c = color ?? palette.glow;
	return (
		<AbsoluteFill style={{inset: '-15%', width: '130%', height: '130%'}}>
			{Array.from({length: count}, (_, i) => {
				const x = 50 + smoothNoise(seed + i + 'x', t, 0.03) * 40;
				const y = 50 + smoothNoise(seed + i + 'y', t, 0.025) * 30;
				const s = 45 + i * 12;
				return (
					<div
						key={i}
						style={{
							position: 'absolute',
							inset: 0,
							background: `radial-gradient(ellipse ${s}% ${s * 0.6}% at ${x}% ${y}%, ${alpha(c, strength)} 0%, transparent 70%)`,
						}}
					/>
				);
			})}
		</AbsoluteFill>
	);
};

/** Horizontal fog banks that slide past at different speeds. */
export const Fog: React.FC<{color?: string; density?: number; y?: number; seed?: string}> = ({color = '#c9d2e0', density = 0.5, y = 0.62, seed = 'fog'}) => {
	const {t} = useSceneTime();
	return (
		<AbsoluteFill style={{inset: '-20%', width: '140%', height: '140%'}}>
			{[0, 1, 2, 3].map((i) => {
				const speed = 6 + i * 5;
				const x = ((t * speed + i * 37) % 160) - 30;
				const yy = y * 100 + smoothNoise(seed + i, t, 0.05) * 6 + (i - 1.5) * 7;
				return (
					<div
						key={i}
						style={{
							position: 'absolute',
							inset: 0,
							background: `radial-gradient(ellipse 70% 12% at ${x}% ${yy}%, ${alpha(color, 0.18 * density)} 0%, transparent 70%), radial-gradient(ellipse 60% 10% at ${x - 55}% ${yy + 4}%, ${alpha(color, 0.14 * density)} 0%, transparent 70%)`,
						}}
					/>
				);
			})}
		</AbsoluteFill>
	);
};

/** Wavy aurora curtains. */
export const Aurora: React.FC<{color?: string; color2?: string; strength?: number}> = ({color, color2, strength = 0.6}) => {
	const {palette} = useLook();
	const {t} = useSceneTime();
	const c1 = color ?? palette.accent;
	const c2 = color2 ?? palette.primary;
	const bands = [0, 1, 2];
	return (
		<AbsoluteFill style={{mixBlendMode: 'screen'}}>
			<svg width={1920} height={1080} viewBox="0 0 1920 1080">
				<defs>
					{bands.map((b) => (
						<linearGradient key={b} id={`aur${b}`} x1="0" y1="0" x2="0" y2="1">
							<stop offset="0" stopColor={b === 1 ? c2 : c1} stopOpacity={0} />
							<stop offset="0.55" stopColor={b === 1 ? c2 : c1} stopOpacity={0.5 * strength} />
							<stop offset="1" stopColor={b === 1 ? c2 : c1} stopOpacity={0} />
						</linearGradient>
					))}
				</defs>
				{bands.map((b) => {
					const pts: string[] = [];
					const baseY = 260 + b * 70;
					for (let x = -100; x <= 2020; x += 40) {
						const y =
							baseY +
							Math.sin(x * 0.0025 + t * (0.25 + b * 0.07) + b) * 70 +
							Math.sin(x * 0.007 - t * 0.35) * 25;
						pts.push(`${x},${y.toFixed(1)}`);
					}
					const top = pts.map((p) => {
						const [x, y] = p.split(',').map(Number);
						return `${x},${(y - 260 - b * 30).toFixed(1)}`;
					});
					const d = `M${top.join(' L')} L${pts.reverse().join(' L')} Z`;
					return <path key={b} d={d} fill={`url(#aur${b})`} />;
				})}
			</svg>
		</AbsoluteFill>
	);
};

/** A complete parallax backdrop for text-centred scenes. */
export const Backdrop: React.FC<{kind: BackdropKind; intensity?: number; seed?: string}> = ({kind, intensity = 0.5, seed = 'bd'}) => {
	const {palette} = useLook();
	const particleKind =
		kind === 'stars'
			? 'stars'
			: kind === 'embers'
				? 'embers'
				: kind === 'dust'
					? 'dust'
					: kind === 'ash'
						? 'ash'
						: kind === 'snow'
							? 'snow'
							: kind === 'rain'
								? 'rain'
								: kind === 'bubbles'
									? 'bubbles'
									: null;
	const particleColor =
		kind === 'embers' ? mix(palette.accent, '#ff7a2a', 0.5) : kind === 'ash' ? '#a9a3a0' : kind === 'rain' ? '#bcd3ee' : '#ffffff';
	return (
		<>
			<Layer depth={0.2}>
				<GradientSky />
				<GlowClouds seed={seed} strength={0.1 + intensity * 0.1} />
			</Layer>
			{kind === 'aurora' ? (
				<Layer depth={0.3}>
					<Particles kind="stars" seed={seed} intensity={0.4} />
					<Aurora strength={0.5 + intensity * 0.5} />
				</Layer>
			) : null}
			{kind === 'fog' ? (
				<Layer depth={0.5}>
					<Fog density={0.6 + intensity * 0.6} y={0.55} seed={seed} />
				</Layer>
			) : null}
			{particleKind ? (
				<>
					<Layer depth={0.4}>
						<Particles kind={particleKind} seed={seed} intensity={intensity} color={particleColor} />
					</Layer>
					{particleKind !== 'stars' ? (
						<Layer depth={1.3}>
							<Particles kind={particleKind} seed={seed + 'near'} intensity={intensity} color={particleColor} near opacity={0.7} />
						</Layer>
					) : null}
				</>
			) : null}
		</>
	);
};
