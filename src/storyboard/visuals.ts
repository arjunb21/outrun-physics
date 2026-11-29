/**
 * Visual parameters for every scene type the engine can draw.
 * Adding a scene type = add its schema here + its component in
 * src/engine/scenes/index.ts + a description in catalog.ts.
 */
import {z} from 'zod';

const numberOrCalc = z.union([
	z.number(),
	z.string().regex(/^calc:[a-zA-Z][a-zA-Z0-9_]*$/, 'must look like "calc:key"'),
]);

const unit01 = z.number().min(0).max(1);

export const BACKDROPS = [
	'stars',
	'fog',
	'embers',
	'dust',
	'aurora',
	'ash',
	'snow',
	'rain',
	'bubbles',
	'plain',
] as const;

export const titleCardVisual = z.object({
	title: z.string().min(1).max(44),
	kicker: z
		.string()
		.max(32)
		.optional()
		.describe('Small line above the title, e.g. "CHAPTER 3"'),
	subtitle: z.string().max(70).optional(),
	backdrop: z.enum(BACKDROPS).default('stars'),
	intensity: unit01.default(0.5),
});

export const timelineCounterVisual = z.object({
	unit: z
		.string()
		.min(1)
		.max(12)
		.describe('e.g. "DAY", "HOUR", "YEAR", "MINUTE"'),
	from: z.number().min(0),
	to: z.number().min(0),
	prefix: z.string().max(12).optional().describe('e.g. "T+" or "~"'),
	subtitle: z
		.string()
		.max(60)
		.optional()
		.describe('Small line under the counter, e.g. "after the Moon vanished"'),
	progress: unit01
		.default(0.5)
		.describe('Where we are on the whole story timeline (0 start, 1 end), drawn as a bar'),
	backdrop: z.enum(BACKDROPS).default('dust'),
});

export const bigNumberVisual = z.object({
	value: numberOrCalc.describe('The number to show. Use "calc:key" for computed values.'),
	decimals: z.number().int().min(0).max(3).default(0),
	prefix: z.string().max(6).optional(),
	unit: z
		.string()
		.max(24)
		.optional()
		.describe('Unit shown after the number, e.g. "km", "°C", "litres"'),
	label: z.string().max(70).describe('What the number means, shown under it'),
	compact: z
		.boolean()
		.default(true)
		.describe('Show 3,400,000,000 as "3.4 billion"'),
	countUp: z.boolean().default(true),
	comparison: z
		.string()
		.max(80)
		.optional()
		.describe('An optional human-scale comparison line, e.g. "enough to fill 1.4 million Olympic pools"'),
	backdrop: z.enum(BACKDROPS).default('dust'),
});

export const WEATHER = [
	'clear',
	'cloudy',
	'rain',
	'storm',
	'snow',
	'fog',
	'heat',
	'dust',
	'ash',
] as const;

export const skylineVisual = z.object({
	timeOfDay: z
		.number()
		.min(0)
		.max(24)
		.default(20)
		.describe('Hour of day: 6 dawn, 12 noon, 19 sunset, 23 night'),
	timeOfDayEnd: z
		.number()
		.min(0)
		.max(24)
		.optional()
		.describe('If set, the sky animates to this hour during the scene'),
	weather: z.enum(WEATHER).default('clear'),
	weatherIntensity: unit01.default(0.5),
	floodLevel: unit01
		.default(0)
		.describe('Water level over the city, 0 = none, 1 = buildings mostly under water'),
	floodLevelEnd: unit01.optional().describe('Animate the flood to this level'),
	lights: unit01.default(0.7).describe('How many windows are lit'),
	damage: unit01.default(0).describe('0 intact, 1 ruined skyline'),
	style: z.enum(['modern', 'old', 'coastal', 'ruins']).default('modern'),
	showSun: z.boolean().default(true),
	showMoon: z.boolean().default(true),
});


const lat = z.number().min(-90).max(90);
const lon = z.number().min(-180).max(180);
const marker = z.object({lat, lon, label: z.string().max(28).optional()});

export const LAND_TINTS = ['natural', 'desert', 'ice', 'scorched', 'lush', 'barren'] as const;
export const OCEAN_TINTS = ['natural', 'frozen', 'boiling', 'dry', 'toxic', 'dark'] as const;

export const globeVisual = z.object({
	centerLat: lat.default(20).describe('Latitude facing the camera'),
	centerLon: lon.default(0).describe('Longitude facing the camera'),
	spin: z.number().min(-30).max(30).default(4).describe('Degrees per second the globe turns'),
	land: z.enum(LAND_TINTS).default('natural'),
	ocean: z.enum(OCEAN_TINTS).default('natural'),
	iceCaps: unit01.default(0.25).describe('Polar ice extent, 0 none, 0.25 today, 1 snowball Earth'),
	iceCapsEnd: unit01.optional(),
	seaLevel: z.number().min(-1).max(1).default(0).describe('-1 oceans retreat (more land), 0 today, 1 coasts swallowed'),
	seaLevelEnd: z.number().min(-1).max(1).optional(),
	clouds: unit01.default(0.4),
	nightSide: unit01.default(0.5).describe('How much of the globe is in shadow (0 fully lit)'),
	cityLights: z.boolean().default(true),
	atmosphere: z.enum(['blue', 'thin', 'thick', 'red', 'none']).default('blue'),
	size: z.number().min(0.3).max(1.6).default(0.9).describe('Globe size relative to the frame height'),
	sizeEnd: z.number().min(0.3).max(1.6).optional(),
	markers: z.array(marker).max(4).default([]),
	impact: z.object({lat, lon, radiusDeg: z.number().min(1).max(90)}).optional().describe('An expanding shock ring from a point'),
	showMoon: z.boolean().default(false),
});

export const worldMapVisual = z.object({
	centerLon: lon.default(10),
	land: z.enum(LAND_TINTS).default('natural'),
	ocean: z.enum(OCEAN_TINTS).default('natural'),
	seaLevel: z.number().min(-1).max(1).default(0).describe('-1 oceans retreat, 0 today, 1 coasts swallowed'),
	seaLevelEnd: z.number().min(-1).max(1).optional(),
	iceLatitude: z.number().min(0).max(90).default(70).describe('Ice covers everything poleward of this latitude (today ~70, ice age ~45, snowball ~0)'),
	iceLatitudeEnd: z.number().min(0).max(90).optional(),
	heat: z.number().min(-1).max(1).default(0).describe('Colour overlay: -1 deep freeze, 0 normal, 1 scorching'),
	heatEnd: z.number().min(-1).max(1).optional(),
	spread: z
		.object({lat, lon, radiusKm: z.number().min(0).max(20000), radiusKmEnd: z.number().min(0).max(20000), label: z.string().max(28).optional()})
		.optional()
		.describe('A circle spreading from a point (impact zone, cloud, flood front)'),
	markers: z.array(marker).max(5).default([]),
	grid: z.boolean().default(true),
});

export const oceanSectionVisual = z.object({
	maxDepthM: z.number().min(10).max(12000).default(4000).describe('Depth at the bottom of the frame, in metres'),
	waterLevel: unit01.default(1).describe('1 = full ocean, 0 = completely drained'),
	waterLevelEnd: unit01.optional(),
	temperature: z.enum(['frozen', 'cold', 'normal', 'warm', 'boiling']).default('normal'),
	iceThicknessM: z.number().min(0).max(5000).default(0),
	life: z.enum(['none', 'sparse', 'rich']).default('sparse'),
	object: z.enum(['none', 'submarine', 'whale', 'diver', 'probe']).default('none'),
	objectDepthM: z.number().min(0).max(12000).default(200),
	objectDepthMEnd: z.number().min(0).max(12000).optional(),
	markDepthM: z.number().min(0).max(12000).optional().describe('Highlight one depth with a labelled line'),
	markLabel: z.string().max(30).optional(),
});

export const STRATA_TONES = ['soil', 'sediment', 'rock', 'ice', 'water', 'magma', 'mantle', 'outerCore', 'innerCore', 'crust'] as const;

export const undergroundVisual = z.object({
	mode: z.enum(['strata', 'planet']).default('strata').describe('strata = flat layers below the ground; planet = cut-away of a whole planet'),
	layers: z
		.array(z.object({name: z.string().max(24), bottomKm: z.number().min(0.001).max(7000), tone: z.enum(STRATA_TONES)}))
		.min(1)
		.max(7)
		.describe('From the surface down; bottomKm is the depth of the layer bottom'),
	probeKm: z.number().min(0).max(7000).optional().describe('A drill/probe going down to this depth'),
	probeKmEnd: z.number().min(0).max(7000).optional(),
	highlight: z.number().int().min(0).max(6).optional().describe('Index of a layer to glow'),
	heat: unit01.default(0.5),
});

export const BODY_KINDS = ['earth', 'moon', 'mars', 'venus', 'ice', 'lava', 'gasGiant', 'ringedGiant', 'sun', 'redDwarf', 'blackHole', 'asteroid', 'comet'] as const;

export const spaceVisual = z.object({
	bodies: z
		.array(
			z.object({
				kind: z.enum(BODY_KINDS),
				label: z.string().max(24).optional(),
				x: unit01.describe('0 left .. 1 right'),
				y: unit01.describe('0 top .. 1 bottom'),
				size: z.number().min(0.005).max(2).describe('Radius relative to frame height'),
				xEnd: unit01.optional(),
				yEnd: unit01.optional(),
				sizeEnd: z.number().min(0.005).max(2).optional(),
			}),
		)
		.min(1)
		.max(6),
	lightFrom: z.enum(['left', 'right', 'top', 'behind', 'front']).default('left'),
	orbitOf: z.number().int().min(0).max(5).optional().describe('Draw an orbit path around this body index'),
	nebula: unit01.default(0.3),
	starDensity: unit01.default(0.6),
});

export const landscapeVisual = z.object({
	terrain: z.enum(['mountains', 'desert', 'ice', 'ocean', 'forest', 'volcanic', 'plains']).default('mountains'),
	timeOfDay: z.number().min(0).max(24).default(17),
	timeOfDayEnd: z.number().min(0).max(24).optional(),
	weather: z.enum(WEATHER).default('clear'),
	weatherIntensity: unit01.default(0.5),
	waterLevel: unit01.default(0).describe('Water rising over the land, 0 none'),
	waterLevelEnd: unit01.optional(),
	glow: unit01.default(0).describe('Lava/fire glow on the horizon'),
	showSun: z.boolean().default(true),
	showMoon: z.boolean().default(true),
	moonSize: z.number().min(0.3).max(6).default(1).describe('1 = Moon as seen today'),
});

export const statementVisual = z.object({
	text: z.string().min(1).max(70).describe('The big line. Short and shocking.'),
	subtext: z.string().max(90).optional(),
	style: z.enum(['impact', 'eerie', 'question', 'calm']).default('impact'),
	backdrop: z.enum(BACKDROPS).default('dust'),
});

export const scaleCompareVisual = z.object({
	title: z.string().max(50).optional(),
	items: z
		.array(z.object({label: z.string().max(26), value: numberOrCalc, unit: z.string().max(14).optional()}))
		.min(2)
		.max(6),
	shape: z.enum(['bars', 'circles']).default('bars').describe('bars for heights/amounts, circles for sizes/areas'),
	logScale: z.boolean().default(false).describe('Use when values differ by more than ~50x'),
	highlight: z.number().int().min(0).max(5).optional(),
});

export const chartVisual = z.object({
	title: z.string().max(50).optional(),
	kind: z.enum(['line', 'area', 'bars']).default('area'),
	points: z
		.array(z.object({x: z.string().max(14).describe('Label on the x axis'), y: numberOrCalc}))
		.min(2)
		.max(16),
	yUnit: z.string().max(14).optional(),
	highlightLast: z.boolean().default(true),
	danger: z.number().optional().describe('Draw a danger threshold line at this y value'),
	dangerLabel: z.string().max(24).optional(),
});

export const endingVisual = z.object({
	line: z.string().min(1).max(80).describe('The final thought'),
	subline: z.string().max(90).optional(),
	setting: z.enum(['dawn', 'dusk', 'night', 'space']).default('dawn'),
});

export const VISUAL_SCHEMAS = {
	titleCard: titleCardVisual,
	timelineCounter: timelineCounterVisual,
	bigNumber: bigNumberVisual,
	skyline: skylineVisual,
	globe: globeVisual,
	worldMap: worldMapVisual,
	oceanSection: oceanSectionVisual,
	underground: undergroundVisual,
	space: spaceVisual,
	landscape: landscapeVisual,
	statement: statementVisual,
	scaleCompare: scaleCompareVisual,
	chart: chartVisual,
	ending: endingVisual,
} as const;

export type SceneType = keyof typeof VISUAL_SCHEMAS;
export const SCENE_TYPES = Object.keys(VISUAL_SCHEMAS) as SceneType[];
