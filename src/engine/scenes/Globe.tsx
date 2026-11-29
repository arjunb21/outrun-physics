import React, {useMemo} from 'react';
import {AbsoluteFill} from 'remotion';
import {geoCircle, geoGraticule10, geoOrthographic, geoPath} from 'd3-geo';
import type {SceneOf} from '../../storyboard/schema';
import type {TimedCaption} from '../../storyboard/timeline';
import {alpha, mix} from '../../storyboard/palette';
import {GlowClouds, GradientSky} from '../core/Backdrop';
import {Layer} from '../core/Camera';
import {Particles} from '../core/Particles';
import {useLook, useSceneTime} from '../core/context';
import {EASE, lerp, rand, ramp} from '../core/motion';
import {AuditText, Captions, LABEL_BACKING} from '../core/Text';
import {LAND_50, cityPoints, landColors, oceanColors} from './geo';

const ATMOS: Record<string, [string, number]> = {
	blue: ['#7fc4ff', 1],
	thin: ['#a9c8e8', 0.45],
	thick: ['#ffd9a0', 1.6],
	red: ['#ff7a5a', 1.1],
	none: ['#000000', 0],
};

/** Earth (or a changed Earth) from space, turning slowly, with real coastlines. */
export const Globe: React.FC<{scene: SceneOf<'globe'>; captions: TimedCaption[]}> = ({scene, captions}) => {
	const v = scene.visual;
	const {palette, fonts} = useLook();
	const {t, dur, seed} = useSceneTime();
	const p = ramp(t, 0, dur, EASE.inOut);
	const size = v.sizeEnd !== undefined ? lerp(v.size, v.sizeEnd, p) : v.size;
	const ice = v.iceCapsEnd !== undefined ? lerp(v.iceCaps, v.iceCapsEnd, p) : v.iceCaps;
	const sea = v.seaLevelEnd !== undefined ? lerp(v.seaLevel, v.seaLevelEnd, p) : v.seaLevel;
	const hasCaps = captions.length > 0;
	const R = size * 520;
	const cx = hasCaps ? 1180 : 960;
	const cy = 540;
	const rot: [number, number] = [-(v.centerLon + v.spin * t), -v.centerLat];

	const proj = geoOrthographic().scale(R).translate([cx, cy]).rotate(rot).clipAngle(90).precision(0.4);
	const path = geoPath(proj);
	const [landA, landB] = landColors(v.land, palette);
	const [seaA, seaB] = oceanColors(v.ocean, palette);
	const landD = path(LAND_50) ?? '';
	const sphere = path({type: 'Sphere'}) ?? '';
	const grat = path(geoGraticule10()) ?? '';
	const north = ice > 0.01 ? path(geoCircle().center([0, 90]).radius(ice * 75)()) : null;
	const south = ice > 0.01 ? path(geoCircle().center([0, -90]).radius(Math.min(90, ice * 75 + 12))()) : null;

	// Clouds drift a little faster than the ground turns
	const cloudProj = geoOrthographic().scale(R * 1.005).translate([cx, cy]).rotate([rot[0] - t * 3, rot[1]]).clipAngle(90);
	const cloudPath = geoPath(cloudProj);
	const clouds = useMemo(
		() =>
			// Clusters of small puffs read as weather systems, not circles
			Array.from({length: 26}, (_, i) => {
				const lon = rand(seed + 'cl' + i) * 360 - 180;
				const lat = (rand(seed + 'ct' + i) - 0.5) * 130;
				const size = 2 + rand(seed + 'cr' + i) * 5;
				return Array.from({length: 6}, (_, k) => ({
					lon: lon + (rand(seed + 'ck' + i + k) - 0.5) * size * 4,
					lat: lat + (rand(seed + 'cq' + i + k) - 0.5) * size * 1.6,
					r: size * (0.5 + rand(seed + 'cz' + i + k) * 0.7),
				}));
			}).flat(),
		[seed],
	);

	// Day/night: terminator position across the disc
	const xT = cx + R * (1 - 2 * v.nightSide);
	const nightAlpha = v.nightSide > 0.02 ? 0.82 : 0;
	const cities = v.cityLights ? cityPoints() : [];
	const [atmoColor, atmoK] = ATMOS[v.atmosphere];
	const id = `g-${scene.id}`;
	const impactR = v.impact ? v.impact.radiusDeg * ramp(t, 0.3, Math.min(dur, 3.5), EASE.out) : 0;
	const appear = ramp(t, 0, 0.8, EASE.out);

	return (
		<AbsoluteFill>
			<Layer depth={0.1}>
				<GradientSky top="#02030a" bottom={mix('#02030a', palette.bg1, 0.4)} glowAt={[cx / 1920, 0.5]} glowColor={palette.glow} glowSize={0.5} />
				<GlowClouds strength={0.05} seed={seed} />
			</Layer>
			<Layer depth={0.15}>
				<Particles kind="stars" seed={seed} intensity={0.7} />
			</Layer>
			<Layer depth={0.55}>
				<svg width={1920} height={1080} viewBox="0 0 1920 1080" style={{position: 'absolute', overflow: 'visible', opacity: appear}}>
					<defs>
						<radialGradient id={`${id}-sea`} cx="38%" cy="35%" r="75%">
							<stop offset="0" stopColor={seaA} />
							<stop offset="1" stopColor={seaB} />
						</radialGradient>
						<linearGradient id={`${id}-land`} x1="0" y1="0" x2="0" y2="1">
							<stop offset="0" stopColor={landA} />
							<stop offset="1" stopColor={landB} />
						</linearGradient>
						<radialGradient id={`${id}-shade`} cx="35%" cy="32%" r="72%">
							<stop offset="0.55" stopColor="#000" stopOpacity={0} />
							<stop offset="1" stopColor="#000" stopOpacity={0.55} />
						</radialGradient>
						<linearGradient id={`${id}-night`} gradientUnits="userSpaceOnUse" x1={xT - R * 0.18} y1={0} x2={xT + R * 0.18} y2={0}>
							<stop offset="0" stopColor="#01030a" stopOpacity={0} />
							<stop offset="1" stopColor="#01030a" stopOpacity={nightAlpha} />
						</linearGradient>
						<radialGradient id={`${id}-atmo`} cx="50%" cy="50%" r="50%">
							<stop offset={String(0.88)} stopColor={atmoColor} stopOpacity={0} />
							<stop offset={String(0.905)} stopColor={atmoColor} stopOpacity={0.55 * Math.min(1, atmoK)} />
							<stop offset="1" stopColor={atmoColor} stopOpacity={0} />
						</radialGradient>
						<clipPath id={`${id}-clip`}>
							<path d={sphere} />
						</clipPath>
					</defs>
					{/* Atmosphere halo */}
					{atmoK > 0 ? <circle cx={cx} cy={cy} r={R * 1.12} fill={`url(#${id}-atmo)`} /> : null}
					{atmoK > 0 ? <circle cx={cx} cy={cy} r={R * (1.02 + 0.08 * atmoK)} fill="none" stroke={alpha(atmoColor, 0.08 * atmoK)} strokeWidth={R * 0.06} /> : null}
					<path d={sphere} fill={`url(#${id}-sea)`} />
					<g clipPath={`url(#${id}-clip)`}>
						<path d={grat} fill="none" stroke={alpha('#ffffff', 0.05)} strokeWidth={1} />
						<path
							d={landD}
							fill={`url(#${id}-land)`}
							stroke={sea >= 0 ? seaA : landA}
							strokeWidth={Math.abs(sea) * R * 0.022}
							strokeLinejoin="round"
							paintOrder={sea >= 0 ? 'fill' : 'stroke'}
						/>
						{north ? <path d={north} fill="#e8f0f7" opacity={0.72} stroke="#e8f0f7" strokeOpacity={0.3} strokeWidth={R * 0.03} /> : null}
						{south ? <path d={south} fill="#e8f0f7" opacity={0.72} stroke="#e8f0f7" strokeOpacity={0.3} strokeWidth={R * 0.03} /> : null}
						{v.ocean === 'boiling'
							? Array.from({length: 26}, (_, i) => {
									const ph = (t * 0.4 + rand(seed + 'st' + i)) % 1;
									const pt = proj([rand(seed + 'sx' + i) * 360 - 180, (rand(seed + 'sy' + i) - 0.5) * 120]);
									return pt ? <circle key={i} cx={pt[0]} cy={pt[1] - ph * 30} r={8 + ph * 26} fill="#ffffff" opacity={0.18 * Math.sin(Math.PI * ph)} /> : null;
								})
							: null}
						{/* Clouds */}
						{v.clouds > 0.02
							? clouds.map((c, i) => {
									const d = cloudPath(geoCircle().center([c.lon, c.lat]).radius(c.r)());
									return d ? <path key={i} d={d} fill="#ffffff" opacity={0.12 * v.clouds + 0.05} /> : null;
								})
							: null}
						{/* Impact shock ring */}
						{v.impact && impactR > 0.1 ? (
							<>
								<path d={path(geoCircle().center([v.impact.lon, v.impact.lat]).radius(impactR)()) ?? ''} fill={alpha('#ff8a3a', 0.22 * (1 - p))} stroke="#ffd08a" strokeWidth={3} />
								<path d={path(geoCircle().center([v.impact.lon, v.impact.lat]).radius(Math.max(0.5, impactR * 0.25))()) ?? ''} fill="#fff1c8" opacity={0.9 * (1 - ramp(t, 0.3, 2.5, EASE.out))} />
							</>
						) : null}
						{/* Night side and city lights */}
						<rect x={cx - R} y={cy - R} width={R * 2} height={R * 2} fill={`url(#${id}-night)`} />
						{cities.map(([lon, lat], i) => {
							const pt = proj([lon, lat]);
							if (!pt) return null;
							const nightK = Math.min(1, Math.max(0, (pt[0] - xT) / (R * 0.2)));
							if (nightK <= 0) return null;
							return <circle key={i} cx={pt[0]} cy={pt[1]} r={1.4 + (i % 3) * 0.5} fill="#ffcf7a" opacity={nightK * (0.55 + 0.35 * rand(seed + 'cy' + i))} />;
						})}
						<rect x={cx - R} y={cy - R} width={R * 2} height={R * 2} fill={`url(#${id}-shade)`} />
					</g>
					{/* Thin bright rim on the lit side */}
					<path d={sphere} fill="none" stroke={alpha(atmoK > 0 ? atmoColor : '#ffffff', 0.35)} strokeWidth={2} />
					{v.showMoon ? <OrbitingMoon cx={cx} cy={cy} R={R} t={t} /> : null}
				</svg>
			</Layer>
			{/* Markers with labels */}
			<Layer depth={0.55}>
				{v.markers.map((m, i) => {
					const pt = proj([m.lon, m.lat]);
					if (!pt) return null;
					const a = ramp(t, 0.6 + i * 0.4, 1.3 + i * 0.4, EASE.out);
					const pulse = 0.5 + 0.5 * Math.sin(t * 3 + i);
					return (
						<div key={i} style={{position: 'absolute', left: pt[0], top: pt[1], opacity: a}}>
							<div style={{position: 'absolute', left: -9, top: -9, width: 18, height: 18, borderRadius: 9, background: palette.accent, boxShadow: `0 0 ${12 + pulse * 16}px ${palette.accent}`}} />
							<div style={{position: 'absolute', left: -9 - pulse * 10, top: -9 - pulse * 10, width: 18 + pulse * 20, height: 18 + pulse * 20, borderRadius: '50%', border: `2px solid ${alpha(palette.accent, 0.6 * (1 - pulse))}`}} />
							{m.label ? (
								<AuditText kind="marker" color={palette.text} style={{position: 'absolute', left: 22, top: -22, whiteSpace: 'nowrap', fontFamily: fonts.body, fontWeight: 800, fontSize: 30, letterSpacing: '0.06em', color: palette.text, textTransform: 'uppercase', ...LABEL_BACKING}}>
									{m.label}
								</AuditText>
							) : null}
						</div>
					);
				})}
			</Layer>
			<Captions captions={captions} zone={hasCaps ? 'lowerLeft' : 'bottom'} />
		</AbsoluteFill>
	);
};

const OrbitingMoon: React.FC<{cx: number; cy: number; R: number; t: number}> = ({cx, cy, R, t}) => {
	const a = t * 0.25 + 2.2;
	const x = cx + Math.cos(a) * R * 1.55;
	const y = cy + Math.sin(a) * R * 0.28 - R * 0.15;
	const behind = Math.sin(a) < 0 && Math.abs(x - cx) < R;
	if (behind) return null;
	const r = R * 0.14;
	return (
		<g>
			<circle cx={x} cy={y} r={r} fill="#c9c6bd" />
			<circle cx={x + r * 0.25} cy={y - r * 0.2} r={r * 0.25} fill="#a9a59b" />
			<circle cx={x - r * 0.35} cy={y + r * 0.3} r={r * 0.18} fill="#aaa69c" />
			<circle cx={x} cy={y} r={r} fill="none" stroke="#000" strokeOpacity={0.4} strokeWidth={r * 0.5} strokeDasharray={`${r * 1.6} ${r * 10}`} transform={`rotate(-30 ${x} ${y})`} />
		</g>
	);
};
