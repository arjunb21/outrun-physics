/**
 * The RACE format: 2-3 impossible premises race to the same finish line
 * ("Speeding up vs doubling in size: who reaches the Moon first?").
 *
 * Each racer follows a real physics law with real parameters; the code
 * simulates the race (positions, lead changes, who wins) and Claude writes
 * the commentary against that timeline. The winner is never written by
 * Claude: it is computed.
 */
import {z} from 'zod';
import {journeyMetaSchema, LANDMARK_LOOKS, WORLDS, JOURNEY_KINDS} from '../journey/schema';

const numberOrCalc = z.union([z.number(), z.string().regex(/^calc:[a-zA-Z][a-zA-Z0-9_]*$/)]);

export const LAW_TYPES = ['accel', 'double', 'speed', 'power'] as const;

export const lawSchema = z.object({
	type: z.enum(LAW_TYPES).describe(
		'accel = constant acceleration (relativistic: never exceeds light speed), param = acceleration in m/s^2. double = distance doubles every `param` seconds (exponential growth). speed = constant speed, param = m/s. power = distance grows as start * (1 + t/param)^exponent',
	),
	param: numberOrCalc.describe('See type: m/s^2, doubling time in s, m/s, or time scale in s'),
	exponent: z.number().min(1.1).max(6).optional().describe('Only for power'),
	start: numberOrCalc.optional().describe('Distance at time zero in metres (double/power need > 0; default 1)'),
});

export const racerSchema = z.object({
	name: z.string().min(2).max(22).describe('Short upper-case-ready label, e.g. "SPEEDING UP", "DOUBLING"'),
	who: z.string().min(2).max(60).describe('Who or what races, e.g. "you on a bike that never stops accelerating"'),
	law: lawSchema,
	lawText: z.string().min(5).max(90).describe('The rule in plain words with the real number, e.g. "Accelerates at 1 g, forever"'),
});

export const raceCaptionSchema = z.object({
	event: z.string().min(1).max(12).describe('Id of an event from the race timeline you were given (e.g. "E7"), or "start"'),
	offsetSec: z.number().min(-10).max(12).default(0),
	text: z.string().min(1).max(90).describe('Commentary, 14 words max'),
});

export const raceCheckpointSchema = z.object({
	name: z.string().min(1).max(28),
	value: numberOrCalc.describe('Distance from the start in metres'),
	look: z.enum(LANDMARK_LOOKS),
	world: z.enum(WORLDS).describe('The world racers are in while approaching this checkpoint'),
});

export const raceSchema = z.object({
	kind: z.enum(JOURNEY_KINDS).describe('Direction for every racer'),
	quantityLabel: z.string().max(26).describe('e.g. "DISTANCE", "HEIGHT", "DEPTH"'),
	startWorld: z.enum(WORLDS),
	finish: z.object({name: z.string().min(2).max(28), value: numberOrCalc}).describe('The finish line, e.g. the Moon at 384,400 km'),
	racers: z.array(racerSchema).min(2).max(3),
	checkpoints: z.array(raceCheckpointSchema).min(6).max(14).describe('Shared landmarks on the way, increasing, all below the finish'),
	captions: z.array(raceCaptionSchema).max(60).default([]),
	realityChecks: z
		.array(z.object({event: z.string().max(12), offsetSec: z.number().min(-10).max(12).default(0), text: z.string().min(10).max(90), tag: z.string().min(12).max(48).optional()}))
		.max(5)
		.default([]),
	twists: z.array(z.string().min(10).max(130)).max(3).default([]),
	hookLine: z.string().min(1).max(60),
	endingCaptions: z.array(z.string().min(1).max(90)).min(1).max(3),
	closingLine: z.string().min(10).max(160),
	realNotes: z.string().max(900),
	notRealNotes: z.string().max(600),
	nextVote: z.string().min(10).max(120).describe('The call to action for the next race, e.g. "Who should race next? Pick two in the comments."'),
});

export const raceStoryboardSchema = z.object({
	format: z.literal('race'),
	targetSec: z.number().min(240).max(1200).default(540),
	meta: journeyMetaSchema,
	race: raceSchema,
});

export type RaceStoryboard = z.infer<typeof raceStoryboardSchema>;
export type Race = z.infer<typeof raceSchema>;
export type Racer = z.infer<typeof racerSchema>;
