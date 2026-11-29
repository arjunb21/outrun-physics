/**
 * A small real-coastline Earth (Natural Earth 1:110m) for use inside other
 * scenes: the space view and the planet cut-away. Soft day/night terminator.
 */
import React from 'react';
import {geoOrthographic, geoPath} from 'd3-geo';
import {mix} from '../../storyboard/palette';
import {LAND_110} from './geo';

export const MiniGlobe: React.FC<{
	x: number;
	y: number;
	r: number;
	t: number;
	id: string;
	/** Direction the light comes from, unit-ish vector in screen space */
	light?: [number, number];
	spin?: number;
	lon?: number;
	lat?: number;
	sea?: string;
	land?: string;
	shade?: boolean;
}> = ({x, y, r, t, id, light = [-1, -0.25], spin = 6, lon = -30, lat = 15, sea = '#2f6fa8', land = '#5f8a4c', shade = true}) => {
	const proj = geoOrthographic().scale(r).translate([x, y]).rotate([-(lon + spin * t), -lat]).clipAngle(90);
	const path = geoPath(proj);
	const len = Math.hypot(light[0], light[1]) || 1;
	const lx = light[0] / len;
	const ly = light[1] / len;
	return (
		<g>
			<defs>
				<radialGradient id={`${id}-mg-sea`} cx={`${50 + lx * 18}%`} cy={`${50 + ly * 18}%`} r="75%">
					<stop offset="0" stopColor={mix(sea, '#ffffff', 0.15)} />
					<stop offset="1" stopColor={mix(sea, '#000000', 0.55)} />
				</radialGradient>
				{/* Soft terminator: dark on the side away from the light */}
				<linearGradient id={`${id}-mg-night`} gradientUnits="userSpaceOnUse" x1={x + lx * r * 0.15} y1={y + ly * r * 0.15} x2={x - lx * r * 0.65} y2={y - ly * r * 0.65}>
					<stop offset="0" stopColor="#01030a" stopOpacity={0} />
					<stop offset="1" stopColor="#01030a" stopOpacity={0.88} />
				</linearGradient>
				<radialGradient id={`${id}-mg-atmo`}>
					<stop offset="0.9" stopColor="#8fd0ff" stopOpacity={0} />
					<stop offset="0.95" stopColor="#8fd0ff" stopOpacity={0.5} />
					<stop offset="1" stopColor="#8fd0ff" stopOpacity={0} />
				</radialGradient>
				<clipPath id={`${id}-mg-clip`}>
					<circle cx={x} cy={y} r={r} />
				</clipPath>
			</defs>
			<circle cx={x} cy={y} r={r * 1.1} fill={`url(#${id}-mg-atmo)`} />
			<circle cx={x} cy={y} r={r} fill={`url(#${id}-mg-sea)`} />
			<g clipPath={`url(#${id}-mg-clip)`}>
				<path d={path(LAND_110) ?? ''} fill={land} />
				{shade ? <rect x={x - r} y={y - r} width={r * 2} height={r * 2} fill={`url(#${id}-mg-night)`} /> : null}
			</g>
		</g>
	);
};
