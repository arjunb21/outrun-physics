/**
 * The LIFE series: "What if you woke up with ___?", a narrated day in the life
 * of a stickman, from waking up to going to bed. Claude writes it from the
 * fixed catalog below (settings, poses, faces, props, other characters), the
 * code draws every frame as a flat cartoon, and Kokoro reads the narration.
 */
import {z} from 'zod';

export const SETTINGS = [
	'bedroom',
	'bathroom',
	'kitchen',
	'street',
	'bus',
	'classroom',
	'hallway',
	'cafeteria',
	'lab',
	'gym',
	'library',
	'office',
	'stage',
	'park',
	'newsroom',
	'lecture',
] as const;

export const POSES = [
	'stand',
	'walk',
	'run',
	'sit',
	'sleep',
	'think',
	'point',
	'wave',
	'shrug',
	'facepalm',
	'cheer',
	'shocked',
	'write',
	'read',
	'present',
	'slump',
	'jump',
] as const;

export const FACES = ['neutral', 'happy', 'smug', 'shocked', 'worried', 'bored', 'thinking', 'sleepy', 'laughing', 'angry', 'sad', 'starry'] as const;

export const PROPS = ['none', 'book', 'phone', 'pencil', 'laptop', 'mug', 'toast', 'backpack', 'paper', 'trophy', 'beaker', 'cube', 'ball', 'tray', 'microphone', 'toothbrush'] as const;

export const WHO = ['teacher', 'classmate', 'friend', 'bully', 'mom', 'dad', 'principal', 'scientist', 'reporter', 'dog', 'crowd'] as const;

export const SFX = ['none', 'pop', 'whoosh', 'ding', 'boing', 'thud', 'tick', 'gasp', 'bell'] as const;

/** How a line is read aloud: its speed and the pause after it */
export const DELIVERY = ['normal', 'excited', 'fast', 'dramatic', 'slow', 'deadpan', 'question'] as const;

/** The background music's mood for a scene */
export const MOODS = ['cheerful', 'curious', 'sneaky', 'tense', 'sad', 'triumphant', 'calm', 'epic', 'silly', 'night'] as const;

export const ACCESSORIES = ['none', 'glasses', 'cap', 'headphones', 'bowtie', 'cape', 'crown'] as const;

const short = (max: number) => z.string().trim().min(1).max(max);

export const otherSchema = z.object({
	who: z.enum(WHO),
	pose: z.enum(POSES).default('stand'),
	face: z.enum(FACES).default('neutral'),
	/** A short speech bubble for this character (optional) */
	says: short(60).optional(),
});

export const beatSchema = z.object({
	/** What the narrator says during this beat: 1-2 sentences */
	line: short(260),
	hero: z.object({pose: z.enum(POSES), face: z.enum(FACES), prop: z.enum(PROPS).default('none')}),
	others: z.array(otherSchema).max(3).default([]),
	/** The hero's own thought or speech bubble (optional) */
	bubble: z.object({kind: z.enum(['thought', 'speech']), text: short(60)}).optional(),
	/** Text written on the board, screen or paper in the scene (optional) */
	board: short(48).optional(),
	/** A big comic pop-up word or number (optional), e.g. "IQ: 1000" */
	pop: short(28).optional(),
	sfx: z.enum(SFX).default('none'),
	delivery: z.enum(DELIVERY).default('normal'),
	/** Filled in by the pipeline from the recorded narration (seconds) */
	dur: z.number().positive().optional(),
});

export const sceneSchema = z.object({
	id: z.string().regex(/^[a-z0-9-]+$/).max(40),
	setting: z.enum(SETTINGS),
	/** The time of day shown in the corner, e.g. "7:02 AM" */
	clock: z.string().regex(/^\d{1,2}:\d{2} (AM|PM)$/).optional(),
	/** Chapter name for YouTube, e.g. "Breakfast" */
	title: short(40),
	/** A jump in time shown before the clock, e.g. "ONE WEEK LATER" or "AGE 14" (optional; the clock restarts after a jump) */
	when: short(24).optional(),
	mood: z.enum(MOODS).default('cheerful'),
	beats: z.array(beatSchema).min(2).max(7),
});

export const lifeStoryboardSchema = z.object({
	format: z.literal('life'),
	meta: z.object({
		title: short(100),
		slug: z.string().regex(/^[a-z0-9-]+$/).max(80),
		summary: short(400),
		seed: z.number().int().default(1),
	}),
	life: z.object({
		/** The premise, said in the title card: "What if you woke up with 1000 IQ?" */
		question: short(90),
		/** 2-4 big words for the thumbnail, e.g. "1000 IQ" */
		thumbnailText: short(24),
		/** "day": a day in the life (the default); "explainer": a narrated explainer of a real story (years instead of clock times) */
		kind: z.enum(['day', 'explainer']).default('day'),
		/** The hero's age at the start, shown on the title card */
		age: z.number().int().min(5).max(99).optional(),
		/** The hero's look for the whole video */
		accessory: z.enum(ACCESSORIES).default('none'),
		/** The opening line, spoken over the title card (1-2 sentences) */
		hook: short(220),
		scenes: z.array(sceneSchema).min(6).max(16),
		/** The comment question at the end, e.g. "What would YOU do with 1000 IQ?" */
		ask: short(120),
		/** Filled in by the pipeline from the recorded narration (seconds) */
		hookDur: z.number().positive().optional(),
		askDur: z.number().positive().optional(),
	}),
});

export type LifeStoryboard = z.infer<typeof lifeStoryboardSchema>;
export type LifeScene = z.infer<typeof sceneSchema>;
export type LifeBeat = z.infer<typeof beatSchema>;
export type Pose = (typeof POSES)[number];
export type Face = (typeof FACES)[number];
export type Prop = (typeof PROPS)[number];
export type Who = (typeof WHO)[number];
export type Setting = (typeof SETTINGS)[number];
export type Accessory = (typeof ACCESSORIES)[number];
export type Delivery = (typeof DELIVERY)[number];
export type Mood = (typeof MOODS)[number];
