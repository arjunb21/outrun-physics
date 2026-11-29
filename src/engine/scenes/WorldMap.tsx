import React from 'react';
import {AbsoluteFill} from 'remotion';
import {geoCircle, geoEqualEarth, geoGraticule10, geoPath} from 'd3-geo';
import type {SceneOf} from '../../storyboard/schema';
import type {TimedCaption} from '../../storyboard/timeline';
import {alpha} from '../../storyboard/palette';
import {GradientSky} from '../core/Backdrop';
import {Layer} from '../core/Camera';
import {useLook, useSceneTime} from '../core/context';
import {EASE, lerp, ramp} from '../core/motion';
import {AuditText, Captions} from '../core/Text';
import {LAND_50, landColors, oceanColors} from './geo';

/** A world map that shows how the planet changes: coasts, ice, heat, a spreading zone. */
export const WorldMap: React.FC<{scene: SceneOf<'worldMap'>; captions: TimedCaption[]}> = ({scene, captions}) => {
	const v = scene.visual;
	const {palette, fonts} = useLook();
	const {t, dur} = useSceneTime();
	const p = ramp(t, 0, dur, EASE.inOut);
	const sea = v.seaLevelEnd !== undefined ? lerp(v.seaLevel, v.seaLevelEnd, p) : v.seaLevel;
	const iceLat = v.iceLatitudeEnd !== undefined ? lerp(v.iceLatitude, v.iceLatitudeEnd, p) : v.iceLatitude;
	const heat = v.heatEnd !== undefined ? lerp(v.heat, v.heatEnd, p) : v.heat;

	// Map sits a little high to leave room for captions underneath
	const proj = geoEqualEarth().rotate([-v.centerLon, 0]).fitExtent([[150, 90], [1770, 860]], {type: 'Sphere'});
	const path = geoPath(proj);
	const sphere = path({type: 'Sphere'}) ?? '';
	const [landA, landB] = landColors(v.land, palette);
	const [seaA, seaB] = oceanColors(v.ocean, palette);
	const id = `m-${scene.id}`;
	// Equal Earth parallels are straight lines, so ice bands are simple rectangles
	const yNorth = proj([0, iceLat])?.[1] ?? 0;
	const ySouth = proj([0, -iceLat])?.[1] ?? 1080;
	const heatColor = heat >= 0 ? '#ff5a1f' : '#9fd8ff';
	const spreadR = v.spread ? (lerp(v.spread.radiusKm, v.spread.radiusKmEnd, ramp(t, 0.3, dur - 0.5, EASE.inOut)) / 6371) * (180 / Math.PI) : 0;
	const spreadCenter = v.spread ? proj([v.spread.lon, v.spread.lat]) : null;
	const appear = ramp(t, 0, 0.9, EASE.out);

	return (
		<AbsoluteFill>
			<Layer depth={0.15}>
				<GradientSky glowAt={[0.5, 0.45]} glowSize={0.8} />
			</Layer>
			<Layer depth={0.5}>
				<svg width={1920} height={1080} viewBox="0 0 1920 1080" style={{position: 'absolute', overflow: 'visible', opacity: appear}}>
					<defs>
						<linearGradient id={`${id}-sea`} x1="0" y1="0" x2="0" y2="1">
							<stop offset="0" stopColor={seaB} />
							<stop offset="0.5" stopColor={seaA} />
							<stop offset="1" stopColor={seaB} />
						</linearGradient>
						<linearGradient id={`${id}-land`} x1="0" y1="0" x2="0" y2="1">
							<stop offset="0" stopColor={landB} />
							<stop offset="0.5" stopColor={landA} />
							<stop offset="1" stopColor={landB} />
						</linearGradient>
						<linearGradient id={`${id}-heat`} x1="0" y1="0" x2="0" y2="1">
							<stop offset="0" stopColor={heatColor} stopOpacity={heat < 0 ? 0.6 * -heat : 0.1 * heat} />
							<stop offset="0.5" stopColor={heatColor} stopOpacity={heat >= 0 ? 0.55 * heat : 0.2 * -heat} />
							<stop offset="1" stopColor={heatColor} stopOpacity={heat < 0 ? 0.6 * -heat : 0.1 * heat} />
						</linearGradient>
						<clipPath id={`${id}-clip`}>
							<path d={sphere} />
						</clipPath>
					</defs>
					<path d={sphere} fill={alpha('#000000', 0.35)} transform="translate(0 14)" />
					<path d={sphere} fill={`url(#${id}-sea)`} />
					<g clipPath={`url(#${id}-clip)`}>
						{v.grid ? <path d={path(geoGraticule10()) ?? ''} fill="none" stroke={alpha('#ffffff', 0.07)} strokeWidth={1} /> : null}
						<path d={path(LAND_50) ?? ''} fill={`url(#${id}-land)`} stroke={sea >= 0 ? seaA : landA} strokeWidth={Math.abs(sea) * 9} strokeLinejoin="round" paintOrder={sea >= 0 ? 'fill' : 'stroke'} />
						{/* Ice sheets poleward of iceLatitude */}
						{iceLat < 89.5 ? (
							<>
								<rect x={0} y={0} width={1920} height={yNorth} fill="#eef5fb" opacity={0.9} />
								<rect x={0} y={ySouth} width={1920} height={1080 - ySouth} fill="#eef5fb" opacity={0.9} />
								<rect x={0} y={yNorth} width={1920} height={10} fill="#eef5fb" opacity={0.35} />
								<rect x={0} y={ySouth - 10} width={1920} height={10} fill="#eef5fb" opacity={0.35} />
							</>
						) : null}
						{Math.abs(heat) > 0.01 ? <rect x={0} y={0} width={1920} height={1080} fill={`url(#${id}-heat)`} style={{mixBlendMode: heat >= 0 ? 'screen' : 'normal'}} /> : null}
						{v.spread && spreadR > 0.05 ? (
							<>
								<path d={path(geoCircle().center([v.spread.lon, v.spread.lat]).radius(spreadR)()) ?? ''} fill={alpha(palette.danger, 0.28)} stroke={palette.danger} strokeWidth={3} />
								<path d={path(geoCircle().center([v.spread.lon, v.spread.lat]).radius(spreadR * (0.6 + 0.4 * ((t * 0.8) % 1)))()) ?? ''} fill="none" stroke={alpha(palette.danger, 0.5 * (1 - ((t * 0.8) % 1)))} strokeWidth={2} />
							</>
						) : null}
					</g>
					<path d={sphere} fill="none" stroke={alpha(palette.text, 0.25)} strokeWidth={2} />
				</svg>
			</Layer>
			<Layer depth={0.5}>
				{[...v.markers, ...(v.spread?.label && spreadCenter ? [{lat: v.spread.lat, lon: v.spread.lon, label: v.spread.label}] : [])].map((m, i) => {
					const pt = proj([m.lon, m.lat]);
					if (!pt) return null;
					const a = ramp(t, 0.5 + i * 0.35, 1.2 + i * 0.35, EASE.out);
					return (
						<div key={i} style={{position: 'absolute', left: pt[0], top: pt[1], opacity: a}}>
							<div style={{position: 'absolute', left: -8, top: -8, width: 16, height: 16, borderRadius: 8, background: palette.accent, boxShadow: `0 0 18px ${palette.accent}`, border: '2px solid #000'}} />
							{m.label ? (
								<AuditText kind="marker" color={palette.text} style={{position: 'absolute', left: 18, top: -40, whiteSpace: 'nowrap', fontFamily: fonts.body, fontWeight: 800, fontSize: 28, letterSpacing: '0.05em', color: palette.text, textTransform: 'uppercase', padding: '4px 10px', background: alpha('#000000', 0.55), borderLeft: `3px solid ${palette.accent}`}}>
									{m.label}
								</AuditText>
							) : null}
						</div>
					);
				})}
			</Layer>
			<Captions captions={captions} zone="bottom" />
		</AbsoluteFill>
	);
};

