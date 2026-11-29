import React, {useMemo} from 'react';
import {AbsoluteFill} from 'remotion';
import type {SceneOf} from '../../storyboard/schema';
import type {TimedCaption} from '../../storyboard/timeline';
import {alpha, mix} from '../../storyboard/palette';
import {Fog} from '../core/Backdrop';
import {Layer} from '../core/Camera';
import {useLook, useSceneTime} from '../core/context';
import {EASE, lerp, rand, ramp, smoothNoise} from '../core/motion';
import {Captions} from '../core/Text';
import {SkyBackdrop, WeatherFront, lightning, skyState} from '../core/Sky';

// ---------- buildings ----------
type Building = {
	x: number;
	w: number;
	h: number;
	roof: 'flat' | 'antenna' | 'spire' | 'stepped' | 'dome' | 'slant';
	cols: number;
	rows: number;
	lit: boolean[];
	broken: number[]; // jagged top offsets when damaged
	tilt: number;
};

const makeRow = (
	seed: string,
	opts: {minH: number; maxH: number; minW: number; maxW: number; gap: number; style: string; damage: number; windows: boolean; lights: number},
): Building[] => {
	const out: Building[] = [];
	let x = -260;
	let i = 0;
	while (x < 2180) {
		const s = `${seed}-${i}`;
		const w = lerp(opts.minW, opts.maxW, rand(s + 'w'));
		const tall = rand(s + 'tall') > 0.82 ? 1.35 : 1;
		const h = lerp(opts.minH, opts.maxH, rand(s + 'h') ** 1.4) * tall * (opts.style === 'old' ? 0.65 : 1);
		const roofs: Building['roof'][] =
			opts.style === 'old' ? ['flat', 'dome', 'slant', 'spire'] : ['flat', 'flat', 'antenna', 'spire', 'stepped', 'slant'];
		const roof = roofs[Math.floor(rand(s + 'roof') * roofs.length)];
		const cols = Math.max(2, Math.floor(w / 15));
		const rows = Math.max(3, Math.floor(h / 22));
		const lit = opts.windows
			? Array.from({length: cols * rows}, (_, k) => rand(`${s}-l${k}`) < opts.lights * (0.55 + 0.45 * rand(s + 'floor' + Math.floor(k / cols))))
			: [];
		const broken = opts.damage > 0 ? Array.from({length: 6}, (_, k) => rand(`${s}-b${k}`) * opts.damage * Math.min(h * 0.5, 160)) : [];
		const tilt = opts.damage > 0.4 ? (rand(s + 'tilt') - 0.5) * opts.damage * 6 : 0;
		out.push({x, w, h, roof, cols, rows, lit, broken, tilt});
		x += w + opts.gap * rand(s + 'gap');
		i++;
	}
	return out;
};

const buildingPath = (b: Building, baseY: number) => {
	const top = baseY - b.h;
	const {x, w} = b;
	if (b.broken.length) {
		const pts = [`M${x},${baseY + 400}`, `L${x},${top + b.broken[0]}`];
		b.broken.forEach((o, k) => pts.push(`L${x + ((k + 1) / (b.broken.length + 1)) * w},${top + o * (k % 2 ? 1 : 0.4)}`));
		pts.push(`L${x + w},${top + b.broken[b.broken.length - 1] * 0.7}`, `L${x + w},${baseY + 400}`, 'Z');
		return pts.join(' ');
	}
	switch (b.roof) {
		case 'spire':
			return `M${x},${baseY + 400} L${x},${top} L${x + w * 0.35},${top} L${x + w * 0.5},${top - b.h * 0.18} L${x + w * 0.65},${top} L${x + w},${top} L${x + w},${baseY + 400} Z`;
		case 'stepped':
			return `M${x},${baseY + 400} L${x},${top + 40} L${x + w * 0.18},${top + 40} L${x + w * 0.18},${top} L${x + w * 0.82},${top} L${x + w * 0.82},${top + 40} L${x + w},${top + 40} L${x + w},${baseY + 400} Z`;
		case 'dome':
			return `M${x},${baseY + 400} L${x},${top} A ${w / 2} ${w / 3} 0 0 1 ${x + w} ${top} L${x + w},${baseY + 400} Z`;
		case 'slant':
			return `M${x},${baseY + 400} L${x},${top + w * 0.3} L${x + w},${top} L${x + w},${baseY + 400} Z`;
		default:
			return `M${x},${baseY + 400} L${x},${top} L${x + w},${top} L${x + w},${baseY + 400} Z`;
	}
};

export type RowProps = {
	buildings: Building[];
	baseY: number;
	color: string;
	windowColor: string;
	windowAlpha: number;
	t: number;
	seed: string;
	edge?: string;
};

const Row: React.FC<RowProps> = (props) => (
	<svg width={1920} height={1080} viewBox="0 0 1920 1080" style={{position: 'absolute', overflow: 'visible'}}>
		<RowShapes {...props} />
	</svg>
);

export const RowShapes: React.FC<RowProps> = ({buildings, baseY, color, windowColor, windowAlpha, t, seed, edge}) => (
	<>
		{buildings.map((b, i) => (
			<g key={i} transform={b.tilt ? `rotate(${b.tilt} ${b.x + b.w / 2} ${baseY})` : undefined}>
				<path d={buildingPath(b, baseY)} fill={color} stroke={edge} strokeWidth={edge ? 1 : 0} />
				{b.roof === 'antenna' && !b.broken.length ? (
					<>
						<line x1={b.x + b.w * 0.5} y1={baseY - b.h} x2={b.x + b.w * 0.5} y2={baseY - b.h - 70} stroke={color} strokeWidth={3} />
						<circle cx={b.x + b.w * 0.5} cy={baseY - b.h - 70} r={3.5} fill="#ff4a3a" opacity={0.5 + 0.5 * Math.sin(t * 3 + i)} />
					</>
				) : null}
				{windowAlpha > 0.01 && b.lit.length
					? b.lit.map((on, k) => {
							if (!on) return null;
							const c = k % b.cols;
							const r = Math.floor(k / b.cols);
							const cw = b.w / b.cols;
							const wy = baseY - b.h + 14 + r * 22;
							if (wy > baseY + 300) return null;
							// a rare slow flicker so the city feels alive
							const flick = rand(`${seed}-f${i}-${k}`) > 0.985 ? 0.4 + 0.6 * (0.5 + 0.5 * Math.sin(t * 2.1 + k)) : 1;
							return <rect key={k} x={b.x + c * cw + cw * 0.28} y={wy} width={cw * 0.44} height={9} fill={windowColor} opacity={windowAlpha * flick * (0.55 + 0.45 * rand(`${seed}-o${i}-${k}`))} />;
						})
					: null}
			</g>
		))}
	</>
);

export const Skyline: React.FC<{scene: SceneOf<'skyline'>; captions: TimedCaption[]}> = ({scene, captions}) => {
	const v = scene.visual;
	const {palette} = useLook();
	const {t, dur, seed} = useSceneTime();
	const p = ramp(t, 0, dur, EASE.inOut);
	const hour = v.timeOfDayEnd !== undefined ? lerp(v.timeOfDay, v.timeOfDayEnd, p) : v.timeOfDay;
	const flood = v.floodLevelEnd !== undefined ? lerp(v.floodLevel, v.floodLevelEnd, p) : v.floodLevel;
	const wi = v.weatherIntensity;
	const sky = skyState(hour, v.weather, wi, palette);
	const {dark, skyHorizon} = sky;

	const style = v.style === 'ruins' ? 'modern' : v.style;
	const damage = v.style === 'ruins' ? Math.max(0.7, v.damage) : v.damage;
	const lights = v.lights * (1 - damage * 0.8) * (0.25 + dark * 0.75);

	const rows = useMemo(
		() => ({
			far: makeRow(seed + 'far', {minH: 120, maxH: 320, minW: 40, maxW: 110, gap: 10, style, damage: damage * 0.6, windows: false, lights: 0}),
			mid: makeRow(seed + 'mid', {minH: 160, maxH: 430, minW: 60, maxW: 140, gap: 18, style, damage, windows: true, lights: v.lights}),
			near: makeRow(seed + 'near', {minH: 200, maxH: 560, minW: 90, maxW: 200, gap: 30, style, damage, windows: true, lights: v.lights}),
		}),
		[seed, style, damage, v.lights],
	);

	const horizonY = 830;
	const farColor = mix(skyHorizon, '#05070c', 0.45);
	const midColor = mix(skyHorizon, '#04050a', 0.68);
	const nearColor = mix(skyHorizon, '#020306', 0.85);
	const windowColor = v.weather === 'ash' || v.weather === 'heat' ? '#ffb070' : '#ffd88a';
	const waterY = lerp(1120, 470, flood);
	const waterColor = mix(palette.water, skyHorizon, 0.35);
	const {flash, bolt} = lightning(seed, t, dur, wi, v.weather === 'storm');

	return (
		<AbsoluteFill style={{background: sky.skyTop}}>
			<SkyBackdrop hour={hour} sky={sky} t={t} seed={seed} showSun={v.showSun} showMoon={v.showMoon} bolt={bolt} />
			<Layer depth={0.35}>
				<Row buildings={rows.far} baseY={horizonY} color={farColor} windowColor={windowColor} windowAlpha={0} t={t} seed={seed + 'f'} />
				{v.weather === 'fog' || v.weather === 'dust' || v.weather === 'heat' ? (
					<AbsoluteFill style={{background: `linear-gradient(180deg, transparent 45%, ${alpha(skyHorizon, 0.55 * wi)} 75%, transparent 95%)`}} />
				) : null}
			</Layer>
			<Layer depth={0.6}>
				<Row buildings={rows.mid} baseY={horizonY + 50} color={midColor} windowColor={windowColor} windowAlpha={lights * 0.7} t={t} seed={seed + 'm'} />
			</Layer>
			{v.weather === 'fog' ? (
				<Layer depth={0.7}>
					<Fog density={0.8 + wi} y={0.72} seed={seed} color={mix('#c9d2e0', skyHorizon, 0.4)} />
				</Layer>
			) : null}
			<Layer depth={1}>
				<Row buildings={rows.near} baseY={horizonY + 130} color={nearColor} windowColor={windowColor} windowAlpha={lights} t={t} seed={seed + 'n'} edge={alpha(skyHorizon, 0.12)} />
			</Layer>
			{flood > 0.001 ? (
				<Layer depth={1}>
					<Water y={waterY} color={waterColor} sky={skyHorizon} t={t} seed={seed} lights={lights} reflect={{buildings: rows.near, baseY: horizonY + 130, color: nearColor, windowColor, windowAlpha: lights, t, seed: seed + 'n'}} />
				</Layer>
			) : null}
			<WeatherFront weather={v.weather} wi={wi} seed={seed} t={t} flash={flash} />
			<Captions captions={captions} zone="upperLeft" />
		</AbsoluteFill>
	);
};

export const Water: React.FC<{y: number; color: string; sky: string; t: number; seed: string; lights: number; reflect: RowProps}> = ({y, color, sky, t, seed, lights, reflect}) => {
	const pts: string[] = [];
	for (let x = -200; x <= 2120; x += 24) {
		const yy = y + Math.sin(x * 0.012 + t * 1.4) * 3.5 + Math.sin(x * 0.031 - t * 2.1) * 1.8 + smoothNoise(seed + 'w', x * 0.002 + t * 0.2) * 2.5;
		pts.push(`${x},${yy.toFixed(2)}`);
	}
	const surface = `M-200,1500 L${pts.join(' L')} L2120,1500 Z`;
	const deep = mix(color, '#01040a', 0.72);
	const top = mix(mix(color, sky, 0.55), '#000000', 0.35);
	const clipId = `wclip-${seed}`;
	const gradId = `wgrad-${seed}`;
	return (
		<svg width={1920} height={1080} viewBox="0 0 1920 1080" style={{position: 'absolute', overflow: 'visible'}}>
			<defs>
				<linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1" gradientUnits="userSpaceOnUse">
					<stop offset={String(Math.max(0, (y - 20) / 1500))} stopColor={top} />
					<stop offset={String(Math.min(1, (y + 220) / 1500))} stopColor={mix(color, '#02060c', 0.55)} />
					<stop offset="1" stopColor={deep} />
				</linearGradient>
				<clipPath id={clipId}>
					<path d={surface} />
				</clipPath>
			</defs>
			<path d={surface} fill={`url(#${gradId})`} opacity={0.97} />
			{/* Mirrored city, stretched and faded: the water reflects what is above it */}
			<g clipPath={`url(#${clipId})`} opacity={0.32}>
				<g transform={`translate(0 ${(2 * y).toFixed(1)}) scale(1 -1.15) translate(0 ${(-y * 0.13).toFixed(1)})`}>
					<RowShapes {...reflect} color={mix(reflect.color, top, 0.35)} />
				</g>
			</g>
			{/* Moving ripple highlights */}
			<g clipPath={`url(#${clipId})`}>
				{Array.from({length: 42}, (_, i) => {
					const depth = rand(seed + 'rd' + i);
					const yy = y + 8 + depth ** 1.6 * 520;
					const len = 40 + rand(seed + 'rl' + i) * 160 * (1 - depth * 0.5);
					const x = ((rand(seed + 'rx' + i) * 2300 + t * (12 + depth * 20)) % 2300) - 190;
					const a = (0.08 + 0.16 * (1 - depth)) * (0.5 + 0.5 * Math.sin(t * 1.3 + i));
					return <rect key={i} x={x} y={yy} width={len} height={1.6 + (1 - depth) * 1.4} rx={1} fill={mix('#ffffff', sky, 0.4)} opacity={a} />;
				})}
				{/* Light streaks from lit windows */}
				{Array.from({length: 22}, (_, i) => {
					const x = (i / 22) * 2100 - 90 + rand(seed + 'sx' + i) * 50;
					const a = lights * (0.2 + 0.3 * (0.5 + 0.5 * Math.sin(t * 1.7 + i * 1.3)));
					return <rect key={'s' + i} x={x} y={y + 4} width={2 + rand(seed + 'sw' + i) * 4} height={50 + rand(seed + 'sh' + i) * 140} fill="#ffd88a" opacity={a * 0.35} />;
				})}
			</g>
			<path d={`M${pts.join(' L')}`} stroke={alpha(mix('#ffffff', sky, 0.3), 0.45)} strokeWidth={1.6} fill="none" />
		</svg>
	);
};

