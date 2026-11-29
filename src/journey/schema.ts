/**
 * The "journey" format: one continuous first-person trip along a single
 * escalating quantity ("you speed up and it never stops"), past real
 * landmarks, with a permanent HUD and short dry captions.
 *
 * Claude writes this JSON. Times are NOT chosen by Claude: the code spaces
 * the landmarks evenly and derives a smooth, physically consistent curve
 * through their real values (see plan.ts).
 */
import {z} from 'zod';
import {PALETTE_FAMILIES} from '../storyboard/schema';

/** How you move: forward (speed/distance), up (rising/growing), down (digging/sinking). */
export const JOURNEY_KINDS = ['forward', 'up', 'down'] as const;

/** Worlds the engine can draw. */
export const WORLDS = [
	'street',
	'highway',
	'countryside',
	'desert',
	'coast',
	'sky',
	'stratosphere',
	'orbit',
	'nearSpace',
	'innerSolar',
	'outerSolar',
	'interstellar',
	'nebula',
	'galaxy',
	'intergalactic',
	'void',
	'soil',
	'rock',
	'mantle',
	'core',
	'shallowSea',
	'deepSea',
	'abyss',
] as const;

/** What the landmark looks like as you pass it. */
export const LANDMARK_LOOKS = [
	'sign',
	'city',
	'mountain',
	'cloud',
	'aircraft',
	'satellite',
	'earth',
	'moon',
	'mars',
	'venus',
	'mercury',
	'sun',
	'gasGiant',
	'ringedGiant',
	'ice',
	'star',
	'redDwarf',
	'nebula',
	'galaxy',
	'cluster',
	'blackHole',
	'layer',
	'creature',
	'wreck',
	'none',
] as const;

const numberOrCalc = z.union([z.number(), z.string().regex(/^calc:[a-zA-Z][a-zA-Z0-9_]*$/)]);

export const journeyCaptionSchema = z.object({
	offsetSec: z.number().min(-25).max(25).describe('Seconds relative to passing the landmark (negative = before)'),
	text: z.string().min(1).max(80).describe('One short, dry, witty line. 12 words max.'),
});

export const landmarkSchema = z.object({
	name: z.string().min(1).max(32).describe('Shown as "TO THE <NAME>" in the HUD and as a label, e.g. "Moon", "speed of sound"'),
	value: numberOrCalc.describe('Real position of the landmark in metres (forward: distance from start; up: height; down: depth). For forward journeys measured from your start.'),
	look: z.enum(LANDMARK_LOOKS),
	world: z.enum(WORLDS).describe('The world you are in while approaching this landmark'),
	chapter: z.string().min(1).max(40).describe('YouTube chapter title for the stretch leading to this landmark'),
	secondary: numberOrCalc.optional().describe('Value of the custom secondary readout at this landmark (only if journey.secondary.mode is "custom")'),
	dramatic: z.boolean().default(false).describe('A big moment: gets a riser and a stronger pass'),
	captions: z.array(journeyCaptionSchema).max(3).default([]),
});

export const journeySchema = z.object({
	kind: z.enum(JOURNEY_KINDS),
	primary: z.object({
		label: z.string().max(24).describe('e.g. "YOUR SPEED", "YOUR HEIGHT", "YOUR DEPTH"'),
		format: z.enum(['speed', 'height', 'depth', 'distance']).describe('speed = shown as your speed (forward journeys); otherwise your position'),
	}),
	secondary: z
		.object({
			mode: z.enum(['none', 'homeClock', 'custom']).describe('homeClock = how far clocks at home run ahead (relativity, forward journeys near light speed); custom = your own quantity with a value per landmark'),
			label: z.string().max(32).optional(),
			unit: z.string().max(16).optional(),
		})
		.default({mode: 'none'}),
	comparisons: z
		.array(
			z.object({
				atValue: numberOrCalc.describe('Threshold in SI units of the primary readout (m/s for speed, metres for height/depth/distance)'),
				text: z.string().min(1).max(40).describe('Shown once you pass the threshold, e.g. "FASTER THAN A CHEETAH" at 31 m/s'),
			}),
		)
		.max(30)
		.default([])
		.describe('Real comparisons that appear under your value once true'),
	companion: z.enum(['none', 'kite', 'newt']).default('none').describe('Something of yours always on screen: "kite" draws your kite in the foreground with its string trailing down to you'),
	startValue: z.number().positive().describe('Your position at the start, in metres (e.g. 1 for one metre down the street)'),
	startWorld: z.enum(WORLDS),
	startCaptions: z.array(z.object({atSec: z.number().min(0).max(30), text: z.string().min(1).max(80)})).max(4).default([]),
	landmarks: z.array(landmarkSchema).min(8).max(20),
	bet: z
		.object({
			question: z.string().min(10).max(70).describe('Asked before the trip starts, e.g. "When your watch hits 9:00, where are you?"'),
			options: z.array(z.string().min(1).max(30)).length(3).describe('Three short, plausible answers; only one is right'),
			answer: z.number().int().min(0).max(2).describe('Index (0-2) of the right option'),
		})
		.optional()
		.describe('THE QUICK BET: shown right after the hook, revealed at the very end'),
	realityChecks: z
		.array(
			z.object({
				landmark: z.number().int().min(1).max(20).describe('1-based number of the landmark this belongs to'),
				offsetSec: z.number().min(-15).max(15).describe('Seconds relative to passing that landmark'),
				text: z.string().min(10).max(90).describe('What would REALLY happen to you right here, with a real number. 14 words max.'),
				tag: z.string().min(12).max(48).optional().describe('The punchline after it; always starts with "Hypothetically," e.g. "Hypothetically, bring a cardigan." Defaults to "Hypothetically, you\'re fine."'),
			}),
		)
		.max(5)
		.default([])
		.describe('REALITY CHECKS: red stamps that interrupt the trip with what would actually happen, followed by "Hypothetically, you\'re fine."'),
	twists: z
		.array(z.string().min(10).max(130))
		.max(3)
		.default([])
		.describe('THE BIG PICTURE: about every 3.5-4 minutes the trip zooms out to a to-scale diagram; one twist line for each, in order'),
	hookLine: z.string().min(1).max(60).describe('The single line over the flash-forward at the very start, e.g. "You can\'t slow down."'),
	endingCaptions: z.array(z.string().min(1).max(80)).min(1).max(4).describe('Calm final lines after the last landmark'),
	closingLine: z.string().min(10).max(160).describe('One punchy last sentence for the description, e.g. "You ran for nine minutes. At home, sixteen billion years went by."'),
	realNotes: z.string().max(900).describe('For the description: which numbers are real (with values)'),
	notRealNotes: z.string().max(600).describe('For the description: what is simplified or invented for the picture'),
});

export const journeyMetaSchema = z.object({
	title: z.string().min(5).max(100),
	slug: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/).max(60),
	summary: z.string().min(20).max(1000),
	thumbnailText: z.string().min(2).max(40).describe('A short italic question for the thumbnail, e.g. "Can you make it across?"'),
	palette: z.enum(PALETTE_FAMILIES).default('abyss'),
	seed: z.number().int().min(0).max(999999).default(1),
});

export const journeyStoryboardSchema = z.object({
	format: z.literal('journey'),
	/** Which daily series this episode belongs to */
	series: z.enum(['journey', 'character', 'viewer']).default('journey'),
	/** Viewer episodes: the question and who asked it */
	askedBy: z.object({name: z.string().min(1).max(40), question: z.string().min(5).max(160)}).optional(),
	/** Target length; the landmarks are spaced to fit it */
	targetSec: z.number().min(240).max(1200).default(540),
	meta: journeyMetaSchema,
	journey: journeySchema,
});

export type JourneyStoryboard = z.infer<typeof journeyStoryboardSchema>;
export type Journey = z.infer<typeof journeySchema>;
export type Landmark = z.infer<typeof landmarkSchema>;
export type World = (typeof WORLDS)[number];
export type LandmarkLook = (typeof LANDMARK_LOOKS)[number];
