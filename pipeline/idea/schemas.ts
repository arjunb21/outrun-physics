/** Shapes of Claude's answers at each idea-engine step (validated with zod). */
import {z} from 'zod';
import {AUDIO_MOODS, FONT_PAIRS, PALETTE_FAMILIES} from '../../src/storyboard/schema';
import {SCENE_TYPES} from '../../src/storyboard/visuals';

const score = z.number().min(1).max(10);
const scores = z.object({hook: score, escalation: score, science: score, visual: score});

export const pitchSchema = z.object({
	title: z.string().min(8).max(100),
	premise: z.string().max(400),
	arc: z.array(z.string().max(200)).min(3).max(8),
	numbers: z.array(z.string().max(200)).min(2).max(8),
	twist: z.string().max(400),
	keywords: z.array(z.string().max(40)).min(2).max(8),
	scores,
});
export type Pitch = z.infer<typeof pitchSchema>;

export const contestSchema = z.object({ideas: z.array(pitchSchema).min(10).max(40)});

export const judgeSchema = z.object({
	verdicts: z.array(z.object({title: z.string(), scores, reason: z.string().max(300)})),
});

const beatSchema = z.object({
	sceneType: z.enum(SCENE_TYPES as [string, ...string[]]),
	seconds: z.number().min(3).max(14),
	see: z.string().max(400).describe('What we see on screen'),
	lines: z.array(z.string().max(100)).max(3).describe('On-screen text lines, 12 words max each'),
	calcKeys: z.array(z.string()).max(6).default([]),
	mood: z.enum(AUDIO_MOODS),
	surprise: z.boolean().default(false),
});

export const scriptSchema = z.object({
	title: z.string().min(8).max(100),
	slug: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/).max(60),
	summary: z.string().min(40).max(700),
	thumbnailText: z.string().min(2).max(28),
	palette: z.enum(PALETTE_FAMILIES),
	fonts: z.enum(FONT_PAIRS),
	coldOpen: z.array(beatSchema).min(1).max(5),
	chapters: z
		.array(
			z.object({
				index: z.number().int().min(1).max(10),
				title: z.string().max(48),
				timeLabel: z.string().max(24),
				beats: z.array(beatSchema).min(4).max(20),
			}),
		)
		.min(6)
		.max(8),
});
export type ScriptPlan = z.infer<typeof scriptSchema>;

export const criticSchema = z.object({
	score: z.number().min(1).max(10),
	boringParts: z.array(z.string().max(300)).max(15),
	bestMoments: z.array(z.string().max(300)).max(10),
	fixes: z.array(z.string().max(400)).max(20),
	verdict: z.string().max(600),
});
export type Critique = z.infer<typeof criticSchema>;

export const factSchema = z.object({
	items: z
		.array(
			z.object({
				claim: z.string().max(400),
				verdict: z.enum(['correct', 'shaky', 'wrong']),
				correction: z.string().max(500).optional(),
			}),
		)
		.max(120),
	inputFixes: z.array(z.object({key: z.string(), value: z.number(), unit: z.string().max(40), source: z.string().max(200), reason: z.string().max(300)})).max(40).default([]),
	formulaFixes: z.array(z.object({key: z.string(), expr: z.string().max(400), reason: z.string().max(300)})).max(40).default([]),
	flagged: z.array(z.string().max(300)).max(20).default([]).describe('Real people, brands or copyrighted characters found'),
});
export type FactCheck = z.infer<typeof factSchema>;

export const totalScore = (s: z.infer<typeof scores>) => s.hook * 0.35 + s.escalation * 0.25 + s.science * 0.2 + s.visual * 0.2;
