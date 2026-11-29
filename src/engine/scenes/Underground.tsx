import React, {useMemo} from 'react';
import {AbsoluteFill} from 'remotion';
import type {SceneOf} from '../../storyboard/schema';
import type {TimedCaption} from '../../storyboard/timeline';
import {alpha, mix} from '../../storyboard/palette';
import {GradientSky} from '../core/Backdrop';
import {Layer} from '../core/Camera';
import {Particles} from '../core/Particles';
import {useLook, useSceneTime} from '../core/context';
import {EASE, lerp, rand, ramp, smoothNoise} from '../core/motion';
import {AuditText, Captions, LABEL_BACKING} from '../core/Text';
import {formatForCaption} from '../../storyboard/format';
import {MiniGlobe} from './MiniGlobe';

const TONE: Record<string, [string, string]> = {
	soil: ['#6a4a2e', '#3e2a19'],
	sediment: ['#9a7c55', '#6b5536'],
	rock: ['#6a6662', '#3f3c3a'],
	crust: ['#7a6656', '#4a3c32'],
	ice: ['#d9e8f1', '#9db8c9'],
	water: ['#2a6a8c', '#123a52'],
	magma: ['#ff7a2a', '#b3300c'],
	mantle: ['#c4552a', '#7a2a12'],
	outerCore: ['#ffa040', '#d4661a'],
	innerCore: ['#fff0b0', '#ffc24a'],
};
const GLOWS = new Set(['magma', 'mantle', 'outerCore', 'innerCore']);

const SURFACE = 230;
const BOTTOM = 1020;

/** Layers beneath our feet, or a cut-away of a whole planet, with a probe going down. */
export const Underground: React.FC<{scene: SceneOf<'underground'>; captions: TimedCaption[]}> = (props) =>
	props.scene.visual.mode === 'planet' ? <PlanetCutaway {...props} /> : <Strata {...props} />;

const Strata: React.FC<{scene: SceneOf<'underground'>; captions: TimedCaption[]}> = ({scene, captions}) => {
	const v = scene.visual;
	const {palette, fonts} = useLook();
	const {t, dur, seed} = useSceneTime();
	const p = ramp(t, 0, dur, EASE.inOut);
	const maxKm = v.layers[v.layers.length - 1].bottomKm;
	const minKm = v.layers[0].bottomKm;
	const useSqrt = maxKm / minKm > 25;
	const yOf = (km: number) => SURFACE + (useSqrt ? Math.sqrt(km / maxKm) : km / maxKm) * (BOTTOM - SURFACE);
	const probe = v.probeKmEnd !== undefined && v.probeKm !== undefined ? lerp(v.probeKm, v.probeKmEnd, p) : v.probeKm;

	const boundaries = useMemo(
		() =>
			v.layers.map((l, i) => {
				const pts: string[] = [];
				for (let x = -200; x <= 2120; x += 40) {
					const y = yOf(l.bottomKm) + smoothNoise(seed + 'b' + i, x * 0.004) * 16 * (i === v.layers.length - 1 ? 0 : 1);
					pts.push(`${x},${y.toFixed(1)}`);
				}
				return pts;
			}),
		// eslint-disable-next-line react-hooks/exhaustive-deps
		[seed, v.layers],
	);

	const reveal = ramp(t, 0.2, Math.min(dur * 0.5, 2.6), EASE.inOut);
	const deepest = v.layers[v.layers.length - 1].tone;
	const heatGlow = GLOWS.has(deepest) ? 0.25 + 0.5 * v.heat : 0.15 * v.heat;

	return (
		<AbsoluteFill style={{background: '#0a0706'}}>
			<Layer depth={0.15}>
				<GradientSky top={mix('#0b1424', palette.bg0, 0.4)} bottom={mix('#3a4a5a', palette.bg1, 0.4)} glowAt={[0.5, 0.2]} glowSize={0.5} />
			</Layer>
			<Layer depth={0.6}>
				<svg width={1920} height={1080} viewBox="0 0 1920 1080" style={{position: 'absolute', overflow: 'visible'}}>
					<defs>
						{v.layers.map((l, i) => (
							<linearGradient key={i} id={`${scene.id}-l${i}`} x1="0" y1="0" x2="0" y2="1">
								<stop offset="0" stopColor={TONE[l.tone][0]} />
								<stop offset="1" stopColor={TONE[l.tone][1]} />
							</linearGradient>
						))}
					</defs>
					{/* ground surface */}
					<rect x={-200} y={SURFACE - 6} width={2320} height={12} fill={mix('#3f5a2a', palette.land, 0.4)} />
					{v.layers.map((l, i) => {
						const top = i === 0 ? [`-200,${SURFACE}`, `2120,${SURFACE}`] : [...boundaries[i - 1]].reverse();
						const d = i === 0 ? `M${top[0]} L${boundaries[0].join(' L')} L2120,${SURFACE} Z` : `M${boundaries[i - 1].join(' L')} L${[...boundaries[i]].reverse().join(' L')} Z`;
						const lit = v.highlight === i;
						return (
							<g key={i}>
								<path d={d} fill={`url(#${scene.id}-l${i})`} stroke={alpha('#000000', 0.4)} strokeWidth={2} />
								{/* texture: fine strata lines and pebbles */}
								{Array.from({length: 18}, (_, k) => {
									const y0 = (i === 0 ? SURFACE : yOf(v.layers[i - 1].bottomKm)) + 8;
									const y1 = yOf(l.bottomKm) - 8;
									if (y1 - y0 < 14) return null;
									const y = y0 + rand(seed + i + 'ty' + k) * (y1 - y0);
									const x = rand(seed + i + 'tx' + k) * 1920;
									return <ellipse key={k} cx={x} cy={y} rx={6 + rand(seed + i + 'tr' + k) * 26} ry={2 + rand(seed + i + 'tq' + k) * 4} fill={alpha('#000000', 0.18)} />;
								})}
								{lit ? <path d={d} fill={palette.accent} opacity={0.12 + 0.1 * Math.sin(t * 3)} /> : null}
							</g>
						);
					})}
					{/* heat from below */}
					<rect x={-200} y={BOTTOM - 280} width={2320} height={400} fill={`url(#${scene.id}-heat)`} />
					<defs>
						<linearGradient id={`${scene.id}-heat`} x1="0" y1="0" x2="0" y2="1">
							<stop offset="0" stopColor="#ff5a1a" stopOpacity={0} />
							<stop offset="1" stopColor="#ff5a1a" stopOpacity={heatGlow * (0.8 + 0.2 * Math.sin(t * 1.5))} />
						</linearGradient>
					</defs>
					{/* reveal wipe: the cross-section opens from the top */}
					<rect x={-200} y={SURFACE + 6 + reveal * (BOTTOM - SURFACE + 80)} width={2320} height={1200} fill="#0a0706" />
					{probe !== undefined ? (
						<g>
							<line x1={1240} y1={SURFACE - 60} x2={1240} y2={yOf(probe)} stroke="#d8dde2" strokeWidth={6} />
							<line x1={1240} y1={SURFACE - 60} x2={1240} y2={yOf(probe)} stroke={palette.accent} strokeWidth={2} strokeDasharray="10 14" strokeDashoffset={-t * 60} />
							<circle cx={1240} cy={yOf(probe)} r={14 + 4 * Math.sin(t * 6)} fill={palette.accent} opacity={0.4} />
							<circle cx={1240} cy={yOf(probe)} r={8} fill="#ffffff" />
							<rect x={1210} y={SURFACE - 110} width={60} height={50} rx={6} fill="#2a3138" />
						</g>
					) : null}
				</svg>
			</Layer>
			{GLOWS.has(deepest) ? (
				<Layer depth={0.8}>
					<Particles kind="embers" seed={seed} intensity={v.heat * 0.6} color="#ff9a4a" style={{clipPath: `inset(${(SURFACE + BOTTOM) / 2}px 0 0 0)`}} />
				</Layer>
			) : null}
			<Layer depth={0.6}>
				{v.layers.map((l, i) => {
					const top = i === 0 ? SURFACE : yOf(v.layers[i - 1].bottomKm);
					const mid = (top + yOf(l.bottomKm)) / 2;
					const shown = reveal * (BOTTOM - SURFACE) + SURFACE > mid;
					if (yOf(l.bottomKm) - top < 36) return null;
					return (
						<AuditText key={i} kind="layer-label" color={palette.text} style={{position: 'absolute', left: 110, top: mid - 22, opacity: shown ? ramp(t, 0.4 + i * 0.25, 1.1 + i * 0.25, EASE.out) : 0, fontFamily: fonts.body, fontWeight: 800, fontSize: 30, color: palette.text, whiteSpace: 'nowrap', textTransform: 'uppercase', letterSpacing: '0.05em', ...LABEL_BACKING}}>
							{l.name} <span style={{fontWeight: 500, color: palette.textDim, textTransform: 'none', letterSpacing: 0}}>· to {formatForCaption(l.bottomKm)} km</span>
						</AuditText>
					);
				})}
				{probe !== undefined ? (
					<AuditText kind="probe-readout" color={palette.accent} style={{position: 'absolute', left: 1280, top: Math.min(BOTTOM - 70, yOf(probe)) - 30, fontFamily: fonts.display, fontWeight: fonts.displayWeight, fontSize: 54, color: palette.accent, whiteSpace: 'nowrap', ...LABEL_BACKING}}>
						{formatForCaption(probe)} km
					</AuditText>
				) : null}
			</Layer>
			<Captions captions={captions} zone="upperLeft" />
		</AbsoluteFill>
	);
};

const PlanetCutaway: React.FC<{scene: SceneOf<'underground'>; captions: TimedCaption[]}> = ({scene, captions}) => {
	const v = scene.visual;
	const {palette, fonts} = useLook();
	const {t, dur, seed} = useSceneTime();
	const total = v.layers[v.layers.length - 1].bottomKm;
	const cx = 1240;
	const cy = 560;
	const R = 430;
	const open = ramp(t, 0.3, Math.min(2.5, dur * 0.45), EASE.inOut);
	const a0 = -Math.PI * 0.62;
	const a1 = a0 + open * Math.PI * 0.55;
	// Radii of layer tops (layer i spans from depth top_i to bottom_i)
	const rAt = (depthKm: number) => R * (1 - depthKm / total);
	const wedge = (r: number) => `M${cx},${cy} L${cx + Math.cos(a0) * r},${cy + Math.sin(a0) * r} A${r},${r} 0 0 1 ${cx + Math.cos(a1) * r},${cy + Math.sin(a1) * r} Z`;
	const probe = v.probeKmEnd !== undefined && v.probeKm !== undefined ? lerp(v.probeKm, v.probeKmEnd, ramp(t, 0, dur, EASE.inOut)) : v.probeKm;
	return (
		<AbsoluteFill>
			<Layer depth={0.1}>
				<GradientSky top="#02030a" bottom={mix('#02030a', palette.bg1, 0.5)} glowAt={[cx / 1920, cy / 1080]} glowSize={0.45} />
				<Particles kind="stars" seed={seed} intensity={0.6} />
			</Layer>
			<Layer depth={0.55}>
				<svg width={1920} height={1080} viewBox="0 0 1920 1080" style={{position: 'absolute', overflow: 'visible'}}>
					<defs>
						<radialGradient id={`${scene.id}-surf`} cx="35%" cy="30%" r="80%">
							<stop offset="0" stopColor={mix('#4f86b0', palette.water, 0.3)} />
							<stop offset="1" stopColor="#06121e" />
						</radialGradient>
					</defs>
					<circle cx={cx} cy={cy} r={R * 1.04} fill={alpha('#8fc8ff', 0.08)} />
					<MiniGlobe x={cx} y={cy} r={R} t={t} id={scene.id} spin={2} light={[-1, -0.4]} />
					{v.layers.map((l, i) => {
						const top = i === 0 ? 0 : v.layers[i - 1].bottomKm;
						const lit = v.highlight === i;
						return <path key={i} d={wedge(rAt(top))} fill={TONE[l.tone][0]} stroke={alpha('#000000', 0.35)} strokeWidth={2} opacity={lit ? 1 : 0.95} />;
					})}
					{v.highlight !== undefined ? <path d={wedge(rAt(v.highlight === 0 ? 0 : v.layers[v.highlight - 1].bottomKm))} fill={palette.accent} opacity={0.1 + 0.08 * Math.sin(t * 3)} /> : null}
					{probe !== undefined ? <circle cx={cx + Math.cos((a0 + a1) / 2) * rAt(probe)} cy={cy + Math.sin((a0 + a1) / 2) * rAt(probe)} r={9} fill="#ffffff" stroke={palette.accent} strokeWidth={4} /> : null}
				</svg>
			</Layer>
			<Layer depth={0.55}>
				{v.layers.map((l, i) => {
					const top = i === 0 ? 0 : v.layers[i - 1].bottomKm;
					const rMid = (rAt(top) + rAt(l.bottomKm)) / 2;
					const ang = a0 + 0.15;
					const px = cx + Math.cos(ang) * rMid;
					const py = cy + Math.sin(ang) * rMid;
					const ly = 200 + i * 110;
					const a = ramp(t, 0.8 + i * 0.3, 1.5 + i * 0.3, EASE.out) * open;
					return (
						<React.Fragment key={i}>
							<svg width={1920} height={1080} style={{position: 'absolute', opacity: a}}>
								<polyline points={`${px},${py} ${px - 120},${ly + 20} 640,${ly + 20}`} fill="none" stroke={alpha(palette.text, 0.5)} strokeWidth={2} />
								<circle cx={px} cy={py} r={5} fill={palette.text} />
							</svg>
							<AuditText kind="layer-label" color={palette.text} style={{position: 'absolute', left: 140, top: ly - 8, width: 500, opacity: a, fontFamily: fonts.body, fontWeight: 800, fontSize: 32, color: palette.text, textTransform: 'uppercase', letterSpacing: '0.05em', textShadow: '0 2px 10px rgba(0,0,0,0.85)'}}>
								{l.name}
								<div style={{fontWeight: 500, fontSize: 24, color: palette.textDim, textTransform: 'none', letterSpacing: 0}}>{`${formatForCaption(top)}–${formatForCaption(l.bottomKm)} km deep`}</div>
							</AuditText>
						</React.Fragment>
					);
				})}
			</Layer>
			<Captions captions={captions} zone="bottom" />
		</AbsoluteFill>
	);
};
