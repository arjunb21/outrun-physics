/**
 * Plain-language guide to every scene type, given to Claude when it writes
 * a storyboard. Keep it in step with visuals.ts (a check in validate.ts
 * makes sure every scene type has an entry here).
 */
import type {SceneType} from './visuals';

export type CatalogEntry = {
	what: string;
	bestFor: string;
	captions: string;
	tips: string[];
};

export const SCENE_CATALOG: Record<SceneType, CatalogEntry> = {
	titleCard: {
		what: 'A huge cinematic title over an atmospheric backdrop (stars, fog, embers, dust, aurora, ash, snow, rain, bubbles). Words rise in one by one.',
		bestFor: 'Opening each chapter ("kicker": "CHAPTER 3"), and the big twist statement.',
		captions: 'Usually none; at most one short caption at the bottom.',
		tips: ['Title max ~5 words, punchy.', 'Use the subtitle for one line of context.', 'Pick a backdrop that matches the chapter mood.'],
	},
	timelineCounter: {
		what: 'A giant counter rolling from one value to another ("DAY 3 -> DAY 40") with a clock ring and a story-progress bar.',
		bestFor: 'Every jump forward in time. Use it often: it is the spine of the escalating timeline.',
		captions: 'Shown at the TOP of the frame, one short line.',
		tips: ['unit is the time unit (HOUR, DAY, YEAR...).', 'progress = how far through the whole story we are (0..1), increasing through the video.', 'from/to are integers.'],
	},
	bigNumber: {
		what: 'A huge number counts up and lands with a pulse, then a label and an optional human-scale comparison appear.',
		bestFor: 'Every real calculated number. Show the maths result big, then explain it.',
		captions: 'Bottom, max 1-2 short lines that add meaning (not repeat the label).',
		tips: ['value should be "calc:key" for computed values.', 'compact=true shows "3.4 billion"; use compact=false for small numbers like 12.5.', 'unit after the number ("km", "°C", "litres").', 'comparison makes numbers feel real: "enough to fill Lake Geneva 3 times".'],
	},
	skyline: {
		what: 'A living city skyline with sky, sun/moon by time of day, clouds, weather (rain, storm with lightning, snow, fog, heat haze, dust, ash), flood water with reflections, and damage.',
		bestFor: 'Showing what the scenario does to everyday human life and cities.',
		captions: 'Upper-left, 1-3 short lines.',
		tips: ['Animate! Use timeOfDayEnd, floodLevelEnd to make the picture change during the scene.', 'damage 0..1 ruins the skyline; style "ruins" for far-future scenes.', 'weatherIntensity drives how heavy the weather is.'],
	},
	globe: {
		what: 'Planet Earth from space with real coastlines, turning slowly: oceans, ice caps, clouds, day/night with city lights, atmosphere glow, markers, an expanding impact ring, an orbiting moon.',
		bestFor: 'Planet-wide consequences: ice spreading, oceans changing colour, coasts swallowed, an impact, the view from space.',
		captions: 'Lower-left (the globe moves to the right when there are captions).',
		tips: ['Point the camera with centerLat/centerLon at the region that matters.', 'Animate iceCapsEnd, seaLevelEnd or sizeEnd.', 'land/ocean tints: natural, desert, ice, scorched, lush, barren / natural, frozen, boiling, dry, toxic, dark.', 'markers: up to 4 places with short labels (no brands or people).'],
	},
	worldMap: {
		what: 'A flat world map (Equal Earth projection) with real coastlines: sea level, ice reaching down from the poles, a heat/cold colour wash, a zone spreading from a point, labelled markers.',
		bestFor: 'Where on Earth things happen and how far they spread: flood maps, ice ages, heat zones, blast or cloud radius.',
		captions: 'Bottom, under the map.',
		tips: ['iceLatitude: 70 is today, 45 is an ice age, 0 is snowball Earth; animate with iceLatitudeEnd.', 'spread.radiusKm -> radiusKmEnd grows a circle (real km).', 'heat -1..1 tints the world cold or hot.'],
	},
	oceanSection: {
		what: 'A slice through the ocean: surface waves, sun rays, fish and glowing deep-sea life, a depth ruler in metres, the seafloor, optional ice sheet, and a submarine/whale/diver/probe at a depth.',
		bestFor: 'Anything about water depth, oceans draining or freezing, pressure, deep-sea life.',
		captions: 'Lower-left over the deep water.',
		tips: ['maxDepthM sets the scale of the ruler.', 'waterLevel -> waterLevelEnd drains or fills the ocean during the scene.', 'objectDepthM -> objectDepthMEnd moves the object down or up.', 'markDepthM + markLabel draw a labelled line at a depth.'],
	},
	underground: {
		what: 'A cross-section of the ground with labelled layers (soil, rock, ice, water, magma, mantle, core...) and a probe drilling down; or (mode "planet") a cut-away of a whole planet with its layers.',
		bestFor: 'Digging, drilling, what is under our feet, the inside of the Earth.',
		captions: 'Upper-left (strata) or bottom (planet).',
		tips: ['layers go from the surface down; bottomKm is each layer bottom depth.', 'probeKm -> probeKmEnd animates the drill.', 'highlight = layer index to glow.'],
	},
	space: {
		what: 'Deep space with nebula glow and parallax stars, and up to 6 bodies: earth, moon, mars, venus, ice, lava, gasGiant, ringedGiant, sun, redDwarf, blackHole, asteroid, comet. Bodies can move (xEnd, yEnd) and grow (sizeEnd).',
		bestFor: 'Astronomy: the Moon, the Sun, planets, approaching objects, black holes, cosmic timescales.',
		captions: 'Bottom.',
		tips: ['x, y are 0..1 positions; size is radius relative to frame height (0.3 = big planet).', 'Use sizeEnd to make something approach.', 'orbitOf draws an orbit around a body.', 'labels are short names.'],
	},
	landscape: {
		what: 'Open land under the same living sky as the skyline: mountains, desert dunes, ice sheet, open ocean, forest, volcano (with lava glow and ash) or plains; weather, rising water, a bigger or smaller moon.',
		bestFor: 'Nature and the wider world outside cities; deserts spreading, ice ages, volcanic eras, empty far-future Earth.',
		captions: 'Upper-left.',
		tips: ['moonSize changes how big the Moon looks (e.g. 2 = twice as big).', 'waterLevel -> waterLevelEnd floods the land.', 'glow adds a lava/fire glow on the horizon.'],
	},
	statement: {
		what: 'One huge line of text on an atmospheric backdrop. Styles: impact (slams in with a shake), eerie (words fade in slowly), question (accent colour), calm.',
		bestFor: 'The "wait, what?" moments and the twist. Use sparingly so it stays powerful.',
		captions: 'Usually none (the statement is the text).',
		tips: ['Max ~8 words for the main line.', 'subtext adds one quieter line underneath.'],
	},
	scaleCompare: {
		what: 'Side-by-side bars or circles that grow to compare sizes or amounts, with counting value labels.',
		bestFor: 'Making huge or tiny numbers feel real: comparing to familiar things (a house, Everest, the Moon...).',
		captions: 'Top (or bottom if there is a title).',
		tips: ['2-6 items; values can be "calc:key".', 'Use logScale when values differ by more than ~50x.', 'highlight = index of the item to stress.'],
	},
	chart: {
		what: 'A line, area or bar chart that draws itself over time, with axis labels, an optional dashed danger threshold, and the final value called out.',
		bestFor: 'Trends over the timeline: temperature rising, population falling, water level over years.',
		captions: 'Bottom.',
		tips: ['points: 2-16 {x label, y value}; y can be "calc:key".', 'danger + dangerLabel draw a threshold line.'],
	},
	ending: {
		what: 'A calm, slow final scene: a quiet horizon at dawn/dusk/night or deep space, with one last thought fading in.',
		bestFor: 'The last 1-3 scenes of the video: the reflective, calm ending.',
		captions: 'Usually none; use line and subline.',
		tips: ['line is the final thought (max ~14 words).', 'Use long durations (8-12 s) and slow camera moves.'],
	},
};
