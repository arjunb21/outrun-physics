/**
 * Real geography for globe and map scenes: Natural Earth land outlines
 * (public domain, via the world-atlas package) and colour sets for land and
 * ocean states (frozen, scorched, drained...).
 */
import {feature} from 'topojson-client';
import type {Topology, GeometryCollection} from 'topojson-specification';
import type {FeatureCollection, MultiPolygon, Polygon} from 'geojson';
import land50 from 'world-atlas/land-50m.json';
import land110 from 'world-atlas/land-110m.json';
import {geoContains} from 'd3-geo';
import {mix, type Palette} from '../../storyboard/palette';
import type {LAND_TINTS, OCEAN_TINTS} from '../../storyboard/visuals';

type LandFC = FeatureCollection<Polygon | MultiPolygon>;

const toFC = (topo: unknown): LandFC => {
	const t = topo as Topology<{land: GeometryCollection}>;
	const f = feature(t, t.objects.land) as unknown;
	return (f as {type: string}).type === 'FeatureCollection' ? (f as LandFC) : ({type: 'FeatureCollection', features: [f]} as LandFC);
};

export const LAND_50 = toFC(land50);
export const LAND_110 = toFC(land110);

/** Deterministic points on land (for city lights). */
let cityCache: [number, number][] | null = null;
export const cityPoints = (): [number, number][] => {
	if (cityCache) return cityCache;
	const pts: [number, number][] = [];
	let s = 12345;
	const rnd = () => ((s = (s * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
	let tries = 0;
	while (pts.length < 420 && tries < 20000) {
		tries++;
		// More lights in the populated mid-latitudes
		const lat = (Math.asin(rnd() * 2 - 1) * 180) / Math.PI * 0.85;
		const lon = rnd() * 360 - 180;
		if (Math.abs(lat) > 62) continue;
		if (LAND_110.features.some((f) => geoContains(f, [lon, lat]))) pts.push([lon, lat]);
	}
	cityCache = pts;
	return pts;
};

export type LandTint = (typeof LAND_TINTS)[number];
export type OceanTint = (typeof OCEAN_TINTS)[number];

export const landColors = (tint: LandTint, p: Palette): [string, string] => {
	switch (tint) {
		case 'desert':
			return ['#c9a56a', '#8a6a3c'];
		case 'ice':
			return ['#eef4fa', '#b9c9d8'];
		case 'scorched':
			return ['#5a2a1c', '#24100c'];
		case 'lush':
			return ['#3f8a4a', '#1f4f2a'];
		case 'barren':
			return ['#8a8378', '#4a4540'];
		default:
			return [mix('#5f8a4c', p.land, 0.35), mix('#8a7a52', p.land, 0.3)];
	}
};

export const oceanColors = (tint: OceanTint, p: Palette): [string, string] => {
	switch (tint) {
		case 'frozen':
			return ['#cfe2f0', '#7d9cb8'];
		case 'boiling':
			return ['#7fa7b0', '#3d5d68'];
		case 'dry':
			return ['#8b7355', '#4e3e2c'];
		case 'toxic':
			return ['#4f7a3a', '#1d3318'];
		case 'dark':
			return ['#0b1a2a', '#03070d'];
		default:
			return [mix('#2f6fa8', p.water, 0.4), mix('#0b2d52', p.water, 0.3)];
	}
};
