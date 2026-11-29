/**
 * Shared sky and weather for outdoor scenes (skyline, landscape): sky colour
 * by time of day, stars, sun and moon on their arcs, drifting clouds,
 * lightning, rain/snow/ash/dust and heat haze.
 */
import React from 'react';
import {AbsoluteFill} from 'remotion';
import {alpha, mix, type Palette} from '../../storyboard/palette';
import {Layer} from './Camera';
import {Particles} from './Particles';
import {EASE, lerp, rand} from './motion';

// ---------- sky colours through the day ----------
type SkyKey = [number, string, string];
const SKY: SkyKey[] = [
	[0, '#04060f', '#0e1830'],
	[4.5, '#070b1e', '#1d2446'],
	[6, '#1f2c5c', '#e48a62'],
	[7.5, '#3a67ad', '#f3c79a'],
	[10, '#3477c9', '#a8d0f0'],
	[14, '#2f6fc4', '#9cc8ee'],
	[17, '#365f9f', '#eec58f'],
	[18.8, '#2b2556', '#ff7848'],
	[20, '#141739', '#7a3b58'],
	[21.5, '#070a1c', '#1b2142'],
	[24, '#04060f', '#0e1830'],
];

export const skyAt = (h: number): [string, string] => {
	for (let i = 0; i < SKY.length - 1; i++) {
		const [h0, t0, b0] = SKY[i];
		const [h1, t1, b1] = SKY[i + 1];
		if (h >= h0 && h <= h1) {
			const k = EASE.soft((h - h0) / (h1 - h0));
			return [mix(t0, t1, k), mix(b0, b1, k)];
		}
	}
	return [SKY[0][1], SKY[0][2]];
};

/** 0 at noon, 1 at midnight */
export const darknessAt = (h: number) => {
	const d = Math.cos(((h - 12) / 24) * Math.PI * 2); // 1 noon, -1 midnight
	return Math.min(1, Math.max(0, (0.25 - d) / 0.9));
};

// ---------- clouds ----------
export const Clouds: React.FC<{cover: number; color: string; t: number; seed: string; y: number}> = ({cover, color, t, seed, y}) => {
	const n = Math.round(5 + cover * 12);
	// Layer box is inset -20% (1.4x the frame); convert frame pixels to box %
	const bx = (px: number) => ((px + 384) / 2688) * 100;
	const by = (px: number) => ((px + 216) / 1512) * 100;
	return (
		<AbsoluteFill style={{inset: '-20%', width: '140%', height: '140%'}}>
			{Array.from({length: n}, (_, i) => {
				const s = `${seed}-c${i}`;
				const speed = 6 + rand(s + 'v') * 14;
				const px = ((rand(s + 'x') * 2600 + t * speed) % 2600) - 340;
				const py = 1080 * (y + (rand(s + 'y') - 0.35) * 0.42);
				const w = 380 + rand(s + 'w') * 520;
				const h = w * (0.16 + rand(s + 'h') * 0.1);
				return (
					<div
						key={i}
						style={{
							position: 'absolute',
							inset: 0,
							background: `radial-gradient(${w}px ${h}px at ${bx(px)}% ${by(py)}%, ${alpha(color, 0.5 * cover)} 0%, ${alpha(color, 0.22 * cover)} 45%, transparent 72%)`,
						}}
					/>
				);
			})}
		</AbsoluteFill>
	);
};

// ---------- lightning ----------
export const strikesFor = (seed: string, dur: number, intensity: number) => {
	const out: {t: number; x: number; s: string}[] = [];
	let tt = 0.6 + rand(seed + 'l0') * 1.2;
	let k = 0;
	while (tt < dur - 0.4) {
		out.push({t: tt, x: 200 + rand(seed + 'lx' + k) * 1500, s: seed + 'bolt' + k});
		tt += lerp(3.2, 1.3, intensity) + rand(seed + 'lg' + k) * 1.6;
		k++;
	}
	return out;
};

export const boltPath = (x: number, s: string) => {
	let px = x;
	let py = -20;
	const pts = [`M${px},${py}`];
	for (let i = 0; i < 14; i++) {
		px += (rand(s + 'bx' + i) - 0.5) * 90;
		py += 32 + rand(s + 'by' + i) * 26;
		pts.push(`L${px.toFixed(1)},${py.toFixed(1)}`);
	}
	return pts.join(' ');
};

export const HeatHaze: React.FC<{t: number; strength: number}> = ({t, strength}) => (
	<AbsoluteFill style={{mixBlendMode: 'screen'}}>
		{[0, 1, 2, 3, 4].map((i) => {
			const y = 100 - (((t * 4 + i * 20) % 100) + 0);
			return (
				<div
					key={i}
					style={{position: 'absolute', inset: 0, background: `linear-gradient(180deg, transparent ${y - 6}%, ${alpha('#ffb27a', 0.06 * strength)} ${y}%, transparent ${y + 6}%)`}}
				/>
			);
		})}
		<AbsoluteFill style={{background: `linear-gradient(0deg, ${alpha('#ff8a40', 0.18 * strength)} 0%, transparent 60%)`}} />
	</AbsoluteFill>
);

export type Weather = 'clear' | 'cloudy' | 'rain' | 'storm' | 'snow' | 'fog' | 'heat' | 'dust' | 'ash';

const WEATHER_TINT: Record<Weather, [string, number]> = {
	clear: ['#000000', 0],
	cloudy: ['#4a505c', 0.35],
	rain: ['#2a313c', 0.55],
	storm: ['#12161e', 0.75],
	snow: ['#9aa6b8', 0.4],
	fog: ['#8a929e', 0.55],
	heat: ['#e0703a', 0.35],
	dust: ['#a07040', 0.6],
	ash: ['#4a2418', 0.7],
};
const COVER: Record<Weather, number> = {clear: 0.12, cloudy: 0.7, rain: 0.85, storm: 1, snow: 0.75, fog: 0.5, heat: 0.05, dust: 0.3, ash: 0.8};

/** Sky colours, darkness and cloud cover for an hour and weather. */
export const skyState = (hour: number, weather: Weather, wi: number, palette: Palette) => {
	const dark = darknessAt(hour);
	let [skyTop, skyHorizon] = skyAt(hour);
	const [tc, tk0] = WEATHER_TINT[weather];
	const tk = tk0 * wi;
	skyTop = mix(mix(skyTop, tc, tk), palette.bg0, 0.22);
	skyHorizon = mix(mix(skyHorizon, tc, tk * 0.8), palette.bg1, 0.15);
	const cover = COVER[weather] * (0.5 + wi * 0.5);
	const cloudColor = dark > 0.5 ? mix('#2a3346', skyHorizon, 0.3) : mix('#e8edf5', skyHorizon, 0.35);
	return {dark, skyTop, skyHorizon, cover, cloudColor};
};

/** Lightning flash strength at time t (0..1) and the bolt being drawn. */
export const lightning = (seed: string, t: number, dur: number, wi: number, on: boolean) => {
	if (!on) return {flash: 0, bolt: undefined as undefined | {t: number; x: number; s: string}};
	const strikes = strikesFor(seed, dur, wi);
	let flash = 0;
	for (const s of strikes) {
		if (t >= s.t) {
			const d = t - s.t;
			flash = Math.max(flash, Math.exp(-d * 8) * (d < 0.08 || (d > 0.13 && d < 0.2) ? 1 : 0.6));
		}
	}
	return {flash, bolt: strikes.find((s) => t >= s.t && t < s.t + 0.22)};
};

/** Everything behind the ground: gradient, stars, sun, moon, clouds, lightning bolt. */
export const SkyBackdrop: React.FC<{
	hour: number;
	sky: ReturnType<typeof skyState>;
	t: number;
	seed: string;
	showSun: boolean;
	showMoon: boolean;
	moonSize?: number;
	bolt?: {t: number; x: number; s: string};
	horizonY?: number;
}> = ({hour, sky, t, seed, showSun, showMoon, moonSize = 1, bolt, horizonY = 900}) => {
	const {skyTop, skyHorizon, dark, cover, cloudColor} = sky;
	const sunA = ((hour - 6) / 12) * Math.PI;
	const sunX = 960 - Math.cos(sunA) * 900;
	const sunY = 760 - Math.sin(sunA) * 620;
	const moonA = ((((hour + 12) % 24) - 6) / 12) * Math.PI;
	const moonX = 960 - Math.cos(moonA) * 820;
	const moonY = 760 - Math.sin(moonA) * 560;
	const mr = 34 * moonSize;
	return (
		<>
			<Layer depth={0.08}>
				<AbsoluteFill style={{inset: '-10%', width: '120%', height: '120%', background: `linear-gradient(180deg, ${skyTop} 0%, ${mix(skyTop, skyHorizon, 0.55)} 50%, ${skyHorizon} 78%, ${skyHorizon} 100%)`}} />
				{dark > 0.05 ? <Particles kind="stars" seed={seed} intensity={0.6} opacity={dark * (1 - cover * 0.8)} /> : null}
			</Layer>
			<Layer depth={0.12}>
				{showSun && sunY < horizonY ? (
					<AbsoluteFill style={{background: `radial-gradient(circle at ${sunX}px ${sunY}px, ${alpha('#fff4d6', 0.95 * (1 - cover * 0.7))} 0px, ${alpha('#ffd28a', 0.6 * (1 - cover * 0.6))} 38px, ${alpha('#ff9a50', 0.18)} 120px, transparent 420px)`}} />
				) : null}
				{showMoon && moonY < horizonY && dark > 0.2 ? (
					<>
						<AbsoluteFill style={{background: `radial-gradient(circle at ${moonX}px ${moonY}px, ${alpha('#c8d4ff', 0.16 * dark)} ${mr}px, transparent ${mr * 7}px)`}} />
						<svg width={1920} height={1080} style={{position: 'absolute', opacity: dark * (1 - cover * 0.6)}}>
							<circle cx={moonX} cy={moonY} r={mr} fill="#f1eee4" />
							<circle cx={moonX - mr * 0.3} cy={moonY - mr * 0.2} r={mr * 0.28} fill="#d8d3c4" />
							<circle cx={moonX + mr * 0.25} cy={moonY + mr * 0.15} r={mr * 0.22} fill="#dcd7c8" />
							<circle cx={moonX + mr * 0.05} cy={moonY - mr * 0.45} r={mr * 0.14} fill="#dad5c6" />
							<circle cx={moonX - mr * 0.35} cy={moonY + mr * 0.4} r={mr * 0.1} fill="#d6d1c2" />
						</svg>
					</>
				) : null}
			</Layer>
			<Layer depth={0.2}>
				<Clouds cover={cover} color={cloudColor} t={t} seed={seed} y={0.3} />
			</Layer>
			{bolt ? (
				<Layer depth={0.25}>
					<svg width={1920} height={1080} style={{position: 'absolute'}}>
						<path d={boltPath(bolt.x, bolt.s)} stroke="#eef4ff" strokeWidth={4} fill="none" opacity={1 - (t - bolt.t) / 0.22} />
						<path d={boltPath(bolt.x, bolt.s)} stroke="#9fc4ff" strokeWidth={14} fill="none" opacity={0.25 * (1 - (t - bolt.t) / 0.22)} />
					</svg>
				</Layer>
			) : null}
		</>
	);
};

/** Weather in front of everything: precipitation layers, haze, lightning flash. */
export const WeatherFront: React.FC<{weather: Weather; wi: number; seed: string; t: number; flash: number}> = ({weather, wi, seed, t, flash}) => (
	<>
		{weather === 'rain' || weather === 'storm' ? (
			<>
				<Layer depth={0.5}>
					<Particles kind="rain" seed={seed} intensity={wi} wind={weather === 'storm' ? 260 : 60} color="#c8d8ee" />
				</Layer>
				<Layer depth={1.3}>
					<Particles kind="rain" seed={seed + 'n'} intensity={wi} wind={weather === 'storm' ? 320 : 80} color="#dde8f6" near opacity={0.6} />
				</Layer>
			</>
		) : null}
		{weather === 'snow' ? (
			<>
				<Layer depth={0.5}>
					<Particles kind="snow" seed={seed} intensity={wi} wind={30} />
				</Layer>
				<Layer depth={1.3}>
					<Particles kind="snow" seed={seed + 'n'} intensity={wi} wind={40} near opacity={0.8} />
				</Layer>
			</>
		) : null}
		{weather === 'ash' ? (
			<Layer depth={0.8}>
				<Particles kind="ash" seed={seed} intensity={wi} wind={20} color="#b8aaa2" />
				<Particles kind="embers" seed={seed + 'e'} intensity={wi * 0.6} color="#ff8a3a" />
			</Layer>
		) : null}
		{weather === 'dust' ? (
			<Layer depth={0.8}>
				<Particles kind="dust" seed={seed} intensity={0.6 + wi * 0.4} wind={90} color="#e8c48a" />
			</Layer>
		) : null}
		{weather === 'heat' ? <HeatHaze t={t} strength={wi} /> : null}
		{flash > 0.01 ? <AbsoluteFill style={{background: '#dfe8ff', opacity: flash * 0.55, mixBlendMode: 'screen'}} /> : null}
	</>
);
