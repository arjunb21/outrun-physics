import React, {useMemo} from 'react';
import {AbsoluteFill} from 'remotion';
import type {SceneOf} from '../../storyboard/schema';
import type {TimedCaption} from '../../storyboard/timeline';
import {alpha, mix} from '../../storyboard/palette';
import {Layer} from '../core/Camera';
import {Particles} from '../core/Particles';
import {useLook, useSceneTime} from '../core/context';
import {EASE, lerp, rand, ramp, smoothNoise} from '../core/motion';
import {AuditText, Captions, LABEL_BACKING} from '../core/Text';

const TOP = 170; // sea surface when the ocean is full
const FLOOR = 985; // average seafloor

const WATER: Record<string, [string, string]> = {
	frozen: ['#9cc8dc', '#0c2236'],
	cold: ['#2f7fa6', '#03101f'],
	normal: ['#2a8fb0', '#020c1a'],
	warm: ['#3aa69a', '#04161a'],
	boiling: ['#8fb4b8', '#1b2a2e'],
};

const niceStep = (max: number) => {
	const raw = max / 6;
	const p = 10 ** Math.floor(Math.log10(raw));
	return [1, 2, 2.5, 5, 10].map((m) => m * p).find((s) => s >= raw) ?? raw;
};

/** A slice through the ocean: surface, light rays, life, depth ruler, seafloor. */
export const OceanSection: React.FC<{scene: SceneOf<'oceanSection'>; captions: TimedCaption[]}> = ({scene, captions}) => {
	const v = scene.visual;
	const {palette, fonts} = useLook();
	const {t, dur, seed} = useSceneTime();
	const p = ramp(t, 0, dur, EASE.inOut);
	const level = v.waterLevelEnd !== undefined ? lerp(v.waterLevel, v.waterLevelEnd, p) : v.waterLevel;
	const objDepth = v.objectDepthMEnd !== undefined ? lerp(v.objectDepthM, v.objectDepthMEnd, p) : v.objectDepthM;
	const yOf = (depthM: number) => TOP + (depthM / v.maxDepthM) * (FLOOR - TOP);
	const surfaceY = TOP + (1 - level) * (FLOOR - TOP);
	const [wTop, wDeep] = WATER[v.temperature];
	const waterTop = mix(wTop, palette.water, 0.25);
	const waterDeep = mix(wDeep, palette.bg0, 0.3);
	const id = `o-${scene.id}`;

	const floor = useMemo(() => {
		const pts: string[] = [];
		for (let x = -200; x <= 2120; x += 40) {
			const y = FLOOR + smoothNoise(seed + 'floor', x * 0.003) * 38 + smoothNoise(seed + 'f2', x * 0.013) * 10;
			pts.push(`${x},${y.toFixed(1)}`);
		}
		return `M-200,1300 L${pts.join(' L')} L2120,1300 Z`;
	}, [seed]);

	const wave: string[] = [];
	for (let x = -200; x <= 2120; x += 20) {
		wave.push(`${x},${(surfaceY + Math.sin(x * 0.01 + t * 1.6) * 6 + Math.sin(x * 0.027 - t * 2.3) * 3).toFixed(1)}`);
	}
	const waterPath = `M-200,1300 L${wave.join(' L')} L2120,1300 Z`;
	const step = niceStep(v.maxDepthM);
	const ticks: number[] = [];
	for (let d = 0; d <= v.maxDepthM + 1; d += step) ticks.push(d);
	const iceH = v.iceThicknessM > 0 ? Math.max(10, (v.iceThicknessM / v.maxDepthM) * (FLOOR - TOP)) : 0;
	const fishCount = v.life === 'rich' ? 26 : v.life === 'sparse' ? 10 : 0;
	const appear = ramp(t, 0, 0.7, EASE.out);

	return (
		<AbsoluteFill style={{background: mix('#0b1626', palette.bg0, 0.5)}}>
			<Layer depth={0.2}>
				{/* air above the water */}
				<AbsoluteFill style={{inset: '-10%', width: '120%', height: '120%', background: `linear-gradient(180deg, ${mix('#5d7fa3', palette.bg1, 0.5)} 0%, ${mix('#a9c3d8', palette.bg1, 0.4)} 14%, ${mix('#2a3a4c', palette.bg0, 0.3)} 40%)`}} />
			</Layer>
			<Layer depth={0.6}>
				<svg width={1920} height={1080} viewBox="0 0 1920 1080" style={{position: 'absolute', overflow: 'visible', opacity: appear}}>
					<defs>
						<linearGradient id={`${id}-w`} gradientUnits="userSpaceOnUse" x1="0" y1={surfaceY} x2="0" y2={FLOOR + 60}>
							<stop offset="0" stopColor={waterTop} />
							<stop offset="0.35" stopColor={mix(waterTop, waterDeep, 0.6)} />
							<stop offset="1" stopColor={waterDeep} />
						</linearGradient>
						<linearGradient id={`${id}-ray`} x1="0" y1="0" x2="0" y2="1">
							<stop offset="0" stopColor="#ffffff" stopOpacity={0.22} />
							<stop offset="1" stopColor="#ffffff" stopOpacity={0} />
						</linearGradient>
						<linearGradient id={`${id}-floor`} x1="0" y1="0" x2="0" y2="1">
							<stop offset="0" stopColor={mix('#4a3f33', palette.land, 0.3)} />
							<stop offset="1" stopColor="#120e0b" />
						</linearGradient>
						<clipPath id={`${id}-water`}>
							<path d={waterPath} />
						</clipPath>
					</defs>
					{level > 0.002 ? <path d={waterPath} fill={`url(#${id}-w)`} /> : null}
					{/* light rays from the surface */}
					<g clipPath={`url(#${id}-water)`} style={{mixBlendMode: 'screen'}}>
						{v.temperature !== 'frozen' && v.iceThicknessM === 0
							? Array.from({length: 7}, (_, i) => {
									const x = 160 + i * 260 + Math.sin(t * 0.3 + i) * 40;
									const w = 60 + rand(seed + 'rw' + i) * 90;
									return <polygon key={i} points={`${x},${surfaceY} ${x + w},${surfaceY} ${x + w * 2.6 + 140},${surfaceY + 620} ${x + 100},${surfaceY + 620}`} fill={`url(#${id}-ray)`} opacity={0.5 + 0.3 * Math.sin(t * 0.7 + i * 1.7)} />;
								})
							: null}
						{/* fish near the surface, glowing creatures deep down */}
						{Array.from({length: fishCount}, (_, i) => {
							const depthM = (rand(seed + 'fd' + i) ** 1.8) * Math.min(v.maxDepthM, 1500);
							const y = yOf(depthM) + Math.sin(t * 1.2 + i) * 6;
							if (y < surfaceY + 12) return null;
							const dir = rand(seed + 'fdir' + i) > 0.5 ? 1 : -1;
							const speed = 30 + rand(seed + 'fs' + i) * 60;
							const x = ((rand(seed + 'fx' + i) * 2300 + dir * speed * t) % 2300 + 2300) % 2300 - 190;
							const s = 0.7 + rand(seed + 'fsz' + i) * 0.9;
							return (
								<g key={i} transform={`translate(${x.toFixed(1)} ${y.toFixed(1)}) scale(${dir * s} ${s})`} opacity={0.55}>
									<path d="M-14,0 Q-4,-7 10,0 Q-4,7 -14,0 Z M10,0 L18,-6 L18,6 Z" fill={mix('#0a1a26', waterDeep, 0.3)} />
								</g>
							);
						})}
						{v.maxDepthM > 1200 && v.life !== 'none'
							? Array.from({length: 14}, (_, i) => {
									const y = yOf(1000 + rand(seed + 'jd' + i) * (v.maxDepthM - 1000)) + Math.sin(t * 0.6 + i) * 14;
									const x = rand(seed + 'jx' + i) * 1700 + 60 + Math.sin(t * 0.2 + i) * 30;
									const g = 0.4 + 0.6 * (0.5 + 0.5 * Math.sin(t * 1.5 + i * 2));
									return (
										<g key={'j' + i} opacity={g}>
											<circle cx={x} cy={y} r={14} fill={palette.glow} opacity={0.18} />
											<circle cx={x} cy={y} r={3} fill={mix(palette.glow, '#ffffff', 0.5)} />
										</g>
									);
								})
							: null}
					</g>
					{/* surface line and ice */}
					{level > 0.002 ? <path d={`M${wave.join(' L')}`} stroke={alpha('#ffffff', 0.55)} strokeWidth={2} fill="none" /> : null}
					{iceH > 0 && level > 0.002 ? (
						<g>
							<rect x={-200} y={surfaceY - iceH * 0.1} width={2320} height={iceH} fill="#e3eef6" opacity={0.95} />
							<rect x={-200} y={surfaceY - iceH * 0.1 + iceH - 6} width={2320} height={6} fill="#9fc0d6" opacity={0.8} />
							{Array.from({length: 9}, (_, i) => (
								<line key={i} x1={i * 230 + 40} y1={surfaceY - iceH * 0.1} x2={i * 230 + 40 + (rand(seed + 'ic' + i) - 0.5) * 60} y2={surfaceY + iceH * 0.9} stroke="#b4cbdc" strokeWidth={2} />
							))}
						</g>
					) : null}
					<path d={floor} fill={`url(#${id}-floor)`} />
					{/* the object of interest */}
					{v.object !== 'none' ? <SeaObject kind={v.object} x={960 + Math.sin(t * 0.25) * 120} y={Math.max(surfaceY + 30, yOf(objDepth))} t={t} accent={palette.accent} /> : null}
					{/* highlighted depth */}
					{v.markDepthM !== undefined ? (
						<line x1={0} x2={1700} y1={yOf(v.markDepthM)} y2={yOf(v.markDepthM)} stroke={palette.accent} strokeWidth={2.5} strokeDasharray="14 10" opacity={ramp(t, 0.6, 1.4, EASE.out)} />
					) : null}
				</svg>
			</Layer>
			<Layer depth={0.6}>
				<Particles kind="marineSnow" seed={seed} intensity={0.5} color="#cfe6ee" style={{clipPath: `inset(${surfaceY + 10}px 0 0 0)`}} />
				{v.temperature === 'boiling' ? <Particles kind="bubbles" seed={seed + 'b'} intensity={0.9} color="#e8f4f6" style={{clipPath: `inset(${surfaceY + 10}px 0 0 0)`}} /> : null}
			</Layer>
			{/* depth ruler on the right */}
			<Layer depth={0.6}>
				<div style={{position: 'absolute', left: 1760, top: TOP, width: 2, height: FLOOR - TOP, background: alpha(palette.text, 0.35)}} />
				{ticks.map((d) => (
					<div key={d} style={{position: 'absolute', left: 1748, top: yOf(d) - 1, width: 26, height: 2, background: alpha(palette.text, 0.5)}} />
				))}
				{ticks.map((d, i) =>
					i % (ticks.length > 8 ? 2 : 1) === 0 ? (
						<AuditText key={'l' + d} kind="ruler" color={palette.text} style={{position: 'absolute', right: 1920 - 1736, top: yOf(d) - 19, fontFamily: fonts.body, fontWeight: 700, fontSize: 24, color: palette.text, whiteSpace: 'nowrap', ...LABEL_BACKING, padding: '2px 10px'}}>
							{d === 0 ? 'SEA LEVEL' : `${d.toLocaleString('en-US')} m`}
						</AuditText>
					) : null,
				)}
				{v.markDepthM !== undefined && v.markLabel ? (
					<AuditText kind="mark-label" color={palette.accent} style={{position: 'absolute', left: 120, top: yOf(v.markDepthM) - 54, fontFamily: fonts.body, fontWeight: 800, fontSize: 32, letterSpacing: '0.06em', color: palette.accent, textTransform: 'uppercase', opacity: ramp(t, 0.8, 1.6, EASE.out), ...LABEL_BACKING}}>
						{v.markLabel}
					</AuditText>
				) : null}
			</Layer>
			<Captions captions={captions} zone="lowerLeft" />
		</AbsoluteFill>
	);
};

const SeaObject: React.FC<{kind: string; x: number; y: number; t: number; accent: string}> = ({kind, x, y, t, accent}) => {
	const bob = Math.sin(t * 1.1) * 4;
	if (kind === 'whale') {
		const tail = Math.sin(t * 1.6) * 10;
		return (
			<g transform={`translate(${x} ${y + bob})`} opacity={0.9}>
				<path d={`M-170,0 Q-120,-55 40,-40 Q120,-30 150,0 Q120,30 40,36 Q-120,48 -170,0 Z`} fill="#0d1d2a" />
				<path d={`M-165,0 L-235,${-30 + tail} L-215,0 L-235,${30 + tail} Z`} fill="#0d1d2a" />
				<circle cx={95} cy={-6} r={4} fill="#9fc0d6" />
			</g>
		);
	}
	if (kind === 'diver') {
		return (
			<g transform={`translate(${x} ${y + bob}) rotate(-10)`} opacity={0.92}>
				<ellipse cx={0} cy={0} rx={46} ry={12} fill="#11202c" />
				<circle cx={50} cy={-2} r={11} fill="#11202c" />
				<rect x={-20} y={-24} width={34} height={12} rx={6} fill="#1c3242" />
				<path d={`M-46,0 L-80,${-12 + Math.sin(t * 4) * 8} L-80,${12 + Math.sin(t * 4) * 8} Z`} fill="#11202c" />
			</g>
		);
	}
	const isSub = kind === 'submarine';
	return (
		<g transform={`translate(${x} ${y + bob})`}>
			<polygon points={`${isSub ? 120 : 30},0 ${isSub ? 620 : 420},-110 ${isSub ? 620 : 420},110`} fill={accent} opacity={0.08} />
			{isSub ? (
				<>
					<rect x={-120} y={-28} width={240} height={56} rx={28} fill="#1d2b36" />
					<rect x={-30} y={-58} width={60} height={34} rx={8} fill="#1d2b36" />
					<circle cx={118} cy={0} r={6} fill={accent} />
				</>
			) : (
				<>
					<rect x={-26} y={-40} width={52} height={80} rx={10} fill="#2a3640" />
					<line x1={0} y1={-40} x2={0} y2={-900} stroke="#8aa0b0" strokeWidth={1.5} opacity={0.6} />
					<circle cx={26} cy={0} r={6} fill={accent} />
				</>
			)}
		</g>
	);
};
