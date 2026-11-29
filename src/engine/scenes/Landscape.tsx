import React, {useMemo} from 'react';
import {AbsoluteFill} from 'remotion';
import type {SceneOf} from '../../storyboard/schema';
import type {TimedCaption} from '../../storyboard/timeline';
import {alpha, mix} from '../../storyboard/palette';
import {Layer} from '../core/Camera';
import {Particles} from '../core/Particles';
import {SkyBackdrop, WeatherFront, lightning, skyState} from '../core/Sky';
import {useLook, useSceneTime} from '../core/context';
import {EASE, lerp, rand, ramp, smoothNoise} from '../core/motion';
import {Captions} from '../core/Text';
import {Water} from './Skyline';

type Terrain = SceneOf<'landscape'>['visual']['terrain'];

/** A ridge line across the frame, as an SVG path closed at the bottom. */
const ridge = (seed: string, baseY: number, amp: number, rough: number, freq: number, kind: Terrain) => {
	const pts: string[] = [];
	for (let x = -260; x <= 2180; x += kind === 'desert' || kind === 'ocean' ? 24 : 16) {
		let y: number;
		if (kind === 'desert') y = baseY - amp * (0.5 + 0.5 * Math.sin(x * freq * 0.6 + rand(seed) * 6)) - amp * 0.3 * smoothNoise(seed, x * freq * 0.4);
		else if (kind === 'ocean') y = baseY;
		else {
			const n = smoothNoise(seed, x * freq) * 0.65 + smoothNoise(seed + 'r', x * freq * 3.1) * 0.25 * rough + smoothNoise(seed + 'q', x * freq * 9) * 0.1 * rough;
			y = baseY - amp * (0.5 + 0.5 * n);
		}
		pts.push(`${x},${y.toFixed(1)}`);
	}
	return {d: `M-260,1400 L${pts.join(' L')} L2180,1400 Z`, pts};
};

const PALETTES: Record<Terrain, [string, string, string]> = {
	mountains: ['#5a6a80', '#2c3646', '#141a22'],
	desert: ['#d6a96a', '#a8773e', '#6a4520'],
	ice: ['#dfeaf2', '#aac2d4', '#7d97ad'],
	ocean: ['#2a5a80', '#163a5a', '#0a1e32'],
	forest: ['#3e5a46', '#22382a', '#0f1c14'],
	volcanic: ['#4a3a38', '#2a1e1c', '#120c0b'],
	plains: ['#6f8a52', '#4a6236', '#2a381e'],
};

/** Open land under a living sky: mountains, dunes, ice, sea, forest, volcanoes. */
export const Landscape: React.FC<{scene: SceneOf<'landscape'>; captions: TimedCaption[]}> = ({scene, captions}) => {
	const v = scene.visual;
	const {palette} = useLook();
	const {t, dur, seed} = useSceneTime();
	const p = ramp(t, 0, dur, EASE.inOut);
	const hour = v.timeOfDayEnd !== undefined ? lerp(v.timeOfDay, v.timeOfDayEnd, p) : v.timeOfDay;
	const water = v.waterLevelEnd !== undefined ? lerp(v.waterLevel, v.waterLevelEnd, p) : v.waterLevel;
	const wi = v.weatherIntensity;
	const sky = skyState(hour, v.weather, wi, palette);
	const {flash, bolt} = lightning(seed, t, dur, wi, v.weather === 'storm');
	const [c1, c2, c3] = PALETTES[v.terrain];
	// Distant layers take on the sky colour (aerial perspective); light fades at night
	const dayK = 1 - sky.dark * 0.75;
	const tone = (c: string, haze: number) => mix(mix(c, '#05070b', 1 - dayK), sky.skyHorizon, haze);
	const layers = useMemo(() => {
		const k = v.terrain;
		return [
			ridge(seed + 'far', 760, k === 'ocean' ? 0 : 300, 1, 0.0016, k),
			ridge(seed + 'mid', 850, k === 'ocean' ? 0 : 230, 0.9, 0.0022, k === 'ocean' ? 'ocean' : k),
			ridge(seed + 'near', 960, k === 'ocean' ? 0 : 170, 0.7, 0.003, k === 'ocean' ? 'ocean' : k),
		];
	}, [seed, v.terrain]);
	const waterY = lerp(1120, 640, water);
	const glow = v.terrain === 'volcanic' ? Math.max(0.35, v.glow) : v.glow;

	return (
		<AbsoluteFill style={{background: sky.skyTop}}>
			<SkyBackdrop hour={hour} sky={sky} t={t} seed={seed} showSun={v.showSun} showMoon={v.showMoon} moonSize={v.moonSize} bolt={bolt} horizonY={780} />
			{glow > 0.01 ? (
				<Layer depth={0.25}>
					<AbsoluteFill style={{background: `radial-gradient(ellipse 60% 30% at 50% 78%, ${alpha('#ff6a20', 0.45 * glow * (0.85 + 0.15 * Math.sin(t * 2)))} 0%, transparent 70%)`}} />
				</Layer>
			) : null}
			{v.terrain === 'ocean' ? (
				<Layer depth={0.5}>
					<Water y={740} color={mix(palette.water, sky.skyHorizon, 0.3)} sky={sky.skyHorizon} t={t} seed={seed} lights={0} reflect={{buildings: [], baseY: 740, color: '#000', windowColor: '#000', windowAlpha: 0, t, seed}} />
				</Layer>
			) : (
				<>
					<Layer depth={0.3}>
						<svg width={1920} height={1080} style={{position: 'absolute', overflow: 'visible'}}>
							<defs>
								{[0, 1, 2].map((i) => (
									<linearGradient key={i} id={`${seed}-ridge${i}`} x1="0" y1="0" x2="0" y2="1">
										<stop offset="0" stopColor={mix(tone([c1, c2, c3][i], [0.55, 0.3, 0.1][i]), sky.skyHorizon, 0.25 * dayK + 0.1)} />
										<stop offset="1" stopColor={mix(tone([c1, c2, c3][i], [0.55, 0.3, 0.1][i]), '#000000', 0.35)} />
									</linearGradient>
								))}
							</defs>
							<path d={layers[0].d} fill={`url(#${seed}-ridge0)`} />
							<path d={`M${layers[0].pts.join(' L')}`} fill="none" stroke={alpha(mix('#ffffff', sky.skyHorizon, 0.5), 0.22)} strokeWidth={2} />
							{v.terrain === 'mountains' || v.terrain === 'ice' ? <path d={layers[0].d} fill="#ffffff" opacity={0.18 * dayK} style={{clipPath: 'inset(0 0 52% 0)'}} /> : null}
						</svg>
					</Layer>
					<Layer depth={0.6}>
						<svg width={1920} height={1080} style={{position: 'absolute', overflow: 'visible'}}>
							<path d={layers[1].d} fill={`url(#${seed}-ridge1)`} />
							<path d={`M${layers[1].pts.join(' L')}`} fill="none" stroke={alpha(mix('#ffffff', sky.skyHorizon, 0.5), 0.14)} strokeWidth={2} />
							<rect x={-260} y={790} width={2440} height={120} fill={alpha(sky.skyHorizon, 0.18)} style={{filter: 'none'}} />
						</svg>
					</Layer>
					{v.terrain === 'volcanic' ? (
						<Layer depth={0.7}>
							<Volcano t={t} glow={glow} seed={seed} />
						</Layer>
					) : null}
					<Layer depth={1}>
						<svg width={1920} height={1080} style={{position: 'absolute', overflow: 'visible'}}>
							<path d={layers[2].d} fill={`url(#${seed}-ridge2)`} />
							{v.terrain === 'forest'
								? layers[2].pts.filter((_, i) => i % 2 === 0).map((pt, i) => {
										const [x, y] = pt.split(',').map(Number);
										const h = 40 + rand(seed + 'tr' + i) * 60;
										return <polygon key={i} points={`${x - h * 0.22},${y + 6} ${x},${y - h} ${x + h * 0.22},${y + 6}`} fill={tone('#0b1610', 0.05)} />;
									})
								: null}
						</svg>
					</Layer>
				</>
			)}
			{water > 0.001 && v.terrain !== 'ocean' ? (
				<Layer depth={1}>
					<Water y={waterY} color={mix(palette.water, sky.skyHorizon, 0.35)} sky={sky.skyHorizon} t={t} seed={seed} lights={0} reflect={{buildings: [], baseY: waterY, color: '#000', windowColor: '#000', windowAlpha: 0, t, seed}} />
				</Layer>
			) : null}
			{v.terrain === 'volcanic' ? (
				<Layer depth={0.9}>
					<Particles kind="embers" seed={seed} intensity={0.5 + glow * 0.5} color="#ff8a3a" />
				</Layer>
			) : null}
			<WeatherFront weather={v.weather} wi={wi} seed={seed} t={t} flash={flash} />
			<Captions captions={captions} zone="upperLeft" />
		</AbsoluteFill>
	);
};

const Volcano: React.FC<{t: number; glow: number; seed: string}> = ({t, glow, seed}) => {
	const cx = 1180;
	const top = 470;
	return (
		<svg width={1920} height={1080} style={{position: 'absolute', overflow: 'visible'}}>
			<defs>
				<radialGradient id={`${seed}-crater`}>
					<stop offset="0" stopColor="#ffd27a" stopOpacity={0.9 * glow} />
					<stop offset="1" stopColor="#ff4a10" stopOpacity={0} />
				</radialGradient>
			</defs>
			<circle cx={cx} cy={top} r={160} fill={`url(#${seed}-crater)`} opacity={0.8 + 0.2 * Math.sin(t * 3)} />
			<path d={`M${cx - 620},1100 L${cx - 70},${top + 6} L${cx + 70},${top + 6} L${cx + 640},1100 Z`} fill="#1a1110" />
			{[0, 1, 2].map((i) => (
				<path key={i} d={`M${cx - 30 + i * 30},${top + 8} q${-40 + i * 40},140 ${-90 + i * 90},${300 + i * 40}`} stroke="#ff7a2a" strokeWidth={5} fill="none" opacity={glow * (0.6 + 0.3 * Math.sin(t * 2 + i))} />
			))}
			{/* ash column */}
			{Array.from({length: 7}, (_, i) => {
				const k = (t * 0.12 + i / 7) % 1;
				return <circle key={'a' + i} cx={cx + Math.sin(i * 2.3 + t * 0.2) * 60 * k} cy={top - k * 420} r={60 + k * 160} fill="#2a2220" opacity={0.55 * (1 - k)} />;
			})}
		</svg>
	);
};
