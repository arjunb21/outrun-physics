/**
 * The storyboard: the one contract between the idea engine (Claude) and the
 * video engine (Remotion). Claude writes JSON that must pass this schema.
 *
 * Rules that keep videos readable and smooth are enforced here or in
 * `validate.ts` (cross-field checks such as reading time).
 *
 * Numbers that come from real calculations are written as references:
 *   - in a number field:   "calc:ocean_volume_km3"
 *   - inside caption text: "{calc:ocean_volume_km3}"
 * The pipeline replaces them with values computed in code (see pipeline/idea/calc.ts),
 * so the engine itself only ever sees plain numbers and finished text.
 */
import {z} from 'zod';
import {
	VISUAL_SCHEMAS,
	SCENE_TYPES,
	type SceneType,
} from './visuals';

export {SCENE_TYPES};
export type {SceneType};

/** A number, or a reference to a computed value: "calc:key". */
export const numberOrCalc = z.union([
	z.number(),
	z.string().regex(/^calc:[a-zA-Z][a-zA-Z0-9_]*$/, 'must look like "calc:key"'),
]);

export const CAPTION_STYLES = ['line', 'headline', 'whisper', 'label'] as const;

export const captionSchema = z.object({
	text: z
		.string()
		.min(1)
		.max(90)
		.describe(
			'One short punchy line shown on screen. Max ~12 words. May contain {calc:key} placeholders.',
		),
	style: z
		.enum(CAPTION_STYLES)
		.default('line')
		.describe(
			'line = normal caption; headline = big statement; whisper = small eerie aside; label = small factual tag',
		),
	emphasis: z
		.string()
		.max(40)
		.optional()
		.describe('A word or short phrase from the text to highlight in the accent colour.'),
});

export const CAMERA_MOVES = [
	'still',
	'drift',
	'slowZoomIn',
	'slowZoomOut',
	'pushIn',
	'pullBack',
	'panLeft',
	'panRight',
	'tiltUp',
	'tiltDown',
	'orbit',
	'shake',
] as const;

export const cameraSchema = z.object({
	move: z.enum(CAMERA_MOVES).default('drift'),
	intensity: z.number().min(0).max(1).default(0.5),
});

export const AUDIO_MOODS = [
	'calm',
	'wonder',
	'eerie',
	'tension',
	'dread',
	'chaos',
	'awe',
	'melancholy',
	'hope',
	'silence',
] as const;

export const AMBIENCES = [
	'rain',
	'storm',
	'wind',
	'ocean',
	'rumble',
	'fire',
	'space',
	'city',
	'underwater',
	'heartbeat',
	'ice',
	'birds',
] as const;

export const AUDIO_CUES = [
	'none',
	'riser',
	'hit',
	'whoosh',
	'boom',
	'tick',
	'glitch',
	'swell',
	'drop',
] as const;

export const audioSchema = z.object({
	mood: z.enum(AUDIO_MOODS).default('wonder'),
	intensity: z.number().min(0).max(1).default(0.5),
	ambience: z.array(z.enum(AMBIENCES)).max(3).default([]),
	cue: z
		.enum(AUDIO_CUES)
		.default('none')
		.describe(
			'riser builds up during this scene into the next one; hit/boom/glitch/drop land at the start of this scene; whoosh accompanies the transition in; tick for counters; swell for emotional lifts',
		),
});

export const TRANSITIONS = [
	'cut',
	'fade',
	'dipToBlack',
	'flash',
	'zoomThrough',
	'slide',
	'wipe',
	'glitch',
	'rewind',
] as const;

export const TONES = ['normal', 'warm', 'cold', 'danger', 'calm'] as const;

const sceneBase = {
	id: z.string().min(1).max(40).describe('Unique id, e.g. "c2-s04"'),
	chapter: z
		.number()
		.int()
		.min(0)
		.max(10)
		.describe('0 = cold open, 1..N = chapter index'),
	durationSec: z
		.number()
		.min(2.5)
		.max(14)
		.describe('On-screen time. The picture must change meaningfully every 3-6 s.'),
	captions: z.array(captionSchema).max(3).default([]),
	camera: cameraSchema.default({move: 'drift', intensity: 0.5}),
	audio: audioSchema.default({
		mood: 'wonder',
		intensity: 0.5,
		ambience: [],
		cue: 'none',
	}),
	transitionIn: z.enum(TRANSITIONS).default('fade'),
	tone: z.enum(TONES).default('normal'),
	reveal: z
		.boolean()
		.default(false)
		.describe('Marks a surprise / "wait, what?" moment.'),
	thumbnailCandidate: z.boolean().default(false),
};

const sceneOf = <T extends SceneType>(type: T) =>
	z.object({
		type: z.literal(type),
		...sceneBase,
		visual: VISUAL_SCHEMAS[type],
	});

/**
 * Every scene type, listed explicitly so TypeScript knows each one's exact
 * visual parameters. Add new scene types here and in visuals.ts.
 */
export const sceneSchema = z.discriminatedUnion('type', [
	sceneOf('titleCard'),
	sceneOf('timelineCounter'),
	sceneOf('bigNumber'),
	sceneOf('skyline'),
	sceneOf('globe'),
	sceneOf('worldMap'),
	sceneOf('oceanSection'),
	sceneOf('underground'),
	sceneOf('space'),
	sceneOf('landscape'),
	sceneOf('statement'),
	sceneOf('scaleCompare'),
	sceneOf('chart'),
	sceneOf('ending'),
]);

export const PALETTE_FAMILIES = [
	'abyss',
	'inferno',
	'glacier',
	'dune',
	'nebula',
	'toxic',
	'eclipse',
	'storm',
	'verdant',
	'bloodmoon',
] as const;

export const FONT_PAIRS = [
	'bebas-inter',
	'anton-inter',
	'oswald-barlow',
	'bigshoulders-barlow',
	'archivo-archivo',
] as const;

export const chapterSchema = z.object({
	index: z.number().int().min(1).max(10),
	title: z.string().min(1).max(48),
	timeLabel: z
		.string()
		.min(1)
		.max(24)
		.describe('Where we are on the timeline, e.g. "HOUR 1", "DAY 3", "YEAR 10,000"'),
});

export const metaSchema = z.object({
	title: z.string().min(5).max(100).describe('The "What if...?" question as the video title'),
	slug: z
		.string()
		.regex(/^[a-z0-9]+(-[a-z0-9]+)*$/)
		.max(60),
	summary: z.string().min(20).max(1000),
	thumbnailText: z
		.string()
		.min(2)
		.max(28)
		.describe('2-4 huge words for the thumbnail, e.g. "THE MOON IS GONE"'),
	palette: z.object({
		family: z.enum(PALETTE_FAMILIES),
		accentShift: z
			.number()
			.min(-40)
			.max(40)
			.default(0)
			.describe('Rotate the accent hue a little for variety'),
	}),
	fonts: z.enum(FONT_PAIRS).default('bebas-inter'),
	seed: z.number().int().min(0).max(999999).default(1),
	chapters: z.array(chapterSchema).min(1).max(10),
});

export const storyboardSchema = z.object({
	version: z.literal(1).default(1),
	meta: metaSchema,
	scenes: z.array(sceneSchema).min(1).max(400),
});

export type Caption = z.infer<typeof captionSchema>;
export type Camera = z.infer<typeof cameraSchema>;
export type SceneAudio = z.infer<typeof audioSchema>;
export type Scene = z.infer<typeof sceneSchema>;
export type Chapter = z.infer<typeof chapterSchema>;
export type StoryboardMeta = z.infer<typeof metaSchema>;
export type Storyboard = z.infer<typeof storyboardSchema>;
export type StoryboardInput = z.input<typeof storyboardSchema>;
export type Transition = (typeof TRANSITIONS)[number];
export type Tone = (typeof TONES)[number];
export type AudioMood = (typeof AUDIO_MOODS)[number];
export type Ambience = (typeof AMBIENCES)[number];
export type AudioCue = (typeof AUDIO_CUES)[number];
export type PaletteFamily = (typeof PALETTE_FAMILIES)[number];
export type FontPair = (typeof FONT_PAIRS)[number];

export type SceneOf<T extends SceneType> = Extract<Scene, {type: T}>;
