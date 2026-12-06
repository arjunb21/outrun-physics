/**
 * The five agents. Each is one or two Claude calls through askJson() (Claude
 * Code headless on the owner's plan), with its own job description and answer
 * format. The order and the rules between them live in run.ts.
 */
import {z} from 'zod';
import {evaluate} from 'mathjs';
import {askJson} from '../llm';
import {loadHistory} from '../idea/history';
import {planeSpecSchema, povSpecSchema, type PlaneSpec, type PovSpec, type ShortSpec} from '../../src/shorts/spec';
import {checkPlaneSpec} from '../../scripts/render-plane-short';
import {CHECKER, EDITOR, JUDGE, PACKER, RESEARCHER, WRITER, checklist} from './prompts';

export type Kind = 'pov' | 'explainer';

// ---------- researcher ----------
const ideaSchema = z.object({
	title: z.string().min(8).max(90),
	premise: z.string().min(20).max(500),
	hook: z.string().min(10).max(200),
	arc: z.array(z.string().max(220)).min(4).max(10),
	whyNow: z.string().max(300),
	facts: z.array(z.object({fact: z.string().max(300), source: z.string().max(300)})).max(10),
	keywords: z.array(z.string().max(30)).min(3).max(8),
});
export const researchSchema = z.object({ideas: z.array(ideaSchema).min(3).max(3)});
export type Idea = z.infer<typeof ideaSchema>;
export type Research = z.infer<typeof researchSchema>;

export const research = (kind: Kind, date: string, avoid: string[] = []) => {
	const past = loadHistory().slice(-80).map((h) => `- ${h.title}`).join('\n');
	return askJson({
		name: 'team-research',
		system: RESEARCHER,
		web: true,
		schema: researchSchema,
		prompt: `Today is ${date}. Today's Short is a ${kind === 'pov' ? 'POV story Short' : 'one-plane explainer'}.

Past topics (do not repeat or echo):
${past || '(none)'}
${avoid.length ? `\nAlso already tried today and dropped:\n${avoid.map((a) => `- ${a}`).join('\n')}\n` : ''}
The team checklist (the owner's rules):
${checklist()}

Search first, then give 3 ideas, best first.`,
	});
};

// ---------- writer, editor ----------
const specSchemaFor = (kind: Kind) => (kind === 'pov' ? povSpecSchema : planeSpecSchema) as z.ZodType<ShortSpec>;

export const write = (kind: Kind, idea: Idea) =>
	askJson({
		name: 'team-write',
		system: WRITER(kind),
		schema: specSchemaFor(kind),
		prompt: `The idea:
${JSON.stringify(idea, null, 2)}

The team checklist (follow every rule):
${checklist()}

Write the complete spec. kind must be "${kind}".`,
	});

export const edit = (kind: Kind, spec: ShortSpec, notes: string[], problems: string[] = []) =>
	askJson({
		name: 'team-edit',
		system: EDITOR(kind),
		schema: z.object({spec: specSchemaFor(kind), changes: z.array(z.string().max(200)).max(12)}),
		prompt: `The spec:
${JSON.stringify(spec, null, 2)}
${notes.length ? `\nThe judge's notes to fix:\n${notes.map((n) => `- ${n}`).join('\n')}\n` : ''}${problems.length ? `\nProblems found by the checks (must fix):\n${problems.map((n) => `- ${n}`).join('\n')}\n` : ''}
The team checklist:
${checklist()}

Return the improved spec and a short list of what you changed.`,
	});

/** Apply the owner's change request to a finished spec (story or picture). */
export const revise = (kind: Kind, spec: ShortSpec, request: string) =>
	askJson({
		name: 'team-revise',
		system: EDITOR(kind),
		schema: z.object({spec: specSchemaFor(kind), changes: z.array(z.string().max(200)).max(12), rule: z.string().max(200)}),
		prompt: `The channel owner watched the finished Short and asked for this change:
"${request}"

The spec:
${JSON.stringify(spec, null, 2)}

The team checklist:
${checklist()}

Apply the change faithfully (and only what it needs), keep the spec valid, list what you changed, and write "rule": the owner's request as one general rule for future Shorts (so it never needs saying again).`,
	});

/** Fix what the producer's frame check saw in the rendered Short (before the owner sees it). */
export const fixFrames = (kind: Kind, spec: ShortSpec, problems: string[]) =>
	askJson({
		name: 'team-fix',
		system: EDITOR(kind),
		schema: z.object({spec: specSchemaFor(kind), changes: z.array(z.string().max(200)).max(12)}),
		prompt: `The Short was rendered and a check of its frames found these visual problems:
${problems.map((x) => `- ${x}`).join('\n')}

The spec it was rendered from:
${JSON.stringify(spec, null, 2)}

The team checklist:
${checklist()}

Change the spec so the problems go away when it is rendered again, without changing the story, the narration or the facts unless a problem needs it. Typical fixes: move or shorten a label, drop a label that only repeats the caption, change a view's range so the lines fill the plane instead of leaving it mostly empty, split crowded elements across lines. Keep the spec valid and list what you changed.`,
	});

// ---------- judge ----------
const s10 = z.number().min(1).max(10);
export const judgeSchema = z.object({
	scores: z.object({hook: s10, story: s10, flow: s10, payoff: s10, accuracy: s10, rules: s10, visuals: s10}),
	overall: s10,
	why: z.string().max(500),
	/** What stops it from reaching 9: the editor must fix all of these */
	blocking: z.array(z.string().max(300)).max(6),
	/** Nice-to-have improvements that do not hold the score back */
	polish: z.array(z.string().max(300)).max(6),
});
export type Judgement = z.infer<typeof judgeSchema>;

export const judge = (spec: ShortSpec, idea: Idea, previous?: {judgement: Judgement; changes: string[]}) =>
	askJson({
		name: 'team-judge',
		system: JUDGE,
		schema: judgeSchema,
		prompt: `The spec:
${JSON.stringify(spec, null, 2)}

The research facts it should rest on:
${JSON.stringify(idea.facts, null, 2)}
${
	previous
		? `
This is a rewrite. Your previous verdict was ${previous.judgement.overall}/10 with these blocking notes:
${previous.judgement.blocking.map((b) => `- ${b}`).join('\n')}
The editor says it changed:
${previous.changes.map((c) => `- ${c}`).join('\n')}
First check each blocking note: fixed or not. Do not move the goalposts: if the blocking notes are fixed and nothing new is seriously wrong, the score should rise. Only list a NEW blocking note if it is a real problem a viewer would notice, not a matter of taste.
`
		: ''
}
The team checklist:
${checklist()}

Score it.`,
	});

// ---------- producer helpers ----------
export const checkFrames = (frameDir: string, files: string[]) =>
	askJson({
		name: 'team-check',
		system: CHECKER,
		files: [frameDir],
		schema: z.object({problems: z.array(z.object({frame: z.string(), problem: z.string().max(200), severity: z.enum(['minor', 'major'])})).max(20), ok: z.boolean()}),
		prompt: `Look at these frames (read each file):\n${files.map((f) => `- ${f}`).join('\n')}\n\nReport visual problems.`,
	});

export const packSchema = z.object({
	youtube: z.object({title: z.string().max(100), description: z.string().max(900), tags: z.array(z.string().max(40)).min(6).max(14)}),
	tiktok: z.string().max(600),
	instagram: z.string().max(900),
});
export type Pack = z.infer<typeof packSchema>;

export const pack = (spec: ShortSpec, idea: Idea) =>
	askJson({
		name: 'team-pack',
		system: PACKER,
		schema: packSchema,
		model: 'sonnet',
		prompt: `The Short: "${spec.title}" (${spec.kind}).
Narration:
${spec.lines.map((l) => l.text).join(' ')}

Idea: ${idea.premise}

Write the YouTube title/description/tags, a TikTok caption (with 3-5 hashtags) and an Instagram caption (with 3-5 hashtags).`,
	});

// ---------- checks in code (no Claude) ----------
const num = (e: string) => {
	const v = evaluate(e);
	return typeof v === 'number' ? v : Number(v);
};

/** Problems the renderer would trip over, sent back to the editor. */
export const specProblems = (spec: ShortSpec): string[] => {
	const p: string[] = [];
	for (const l of spec.lines) {
		const gold = 'gold' in l ? (l.gold ?? []) : [];
		for (const g of gold) if (!l.text.includes(g.replace(/[.,!?]$/, ''))) p.push(`${l.id}: gold word "${g}" is not in the caption text`);
	}
	const ids = new Set(spec.lines.map((l) => l.id));
	if (ids.size !== spec.lines.length) p.push('line ids must be unique');
	if (spec.kind === 'explainer') p.push(...new Set([...planeProblems(spec), ...checkPlaneSpec(spec)]));
	const words = spec.lines.reduce((n, l) => n + (l.say ?? l.text).split(/\s+/).length, 0);
	const [lo, hi] = spec.kind === 'pov' ? [140, 250] : [180, 300];
	if (words < lo || words > hi) p.push(`narration is ${words} words; aim for ${lo}-${hi}`);
	return p;
};

const planeProblems = (spec: PlaneSpec): string[] => {
	const p: string[] = [];
	const els = new Map(spec.elements.map((e) => [e.id, e]));
	const tryNum = (where: string, e: string) => {
		try {
			const v = num(e);
			if (!Number.isFinite(v)) p.push(`${where}: "${e}" is not a finite number`);
		} catch (err) {
			p.push(`${where}: "${e}" does not evaluate (${(err as Error).message.slice(0, 80)})`);
		}
	};
	const views = [spec.view, ...spec.lines.map((l) => l.view).filter(Boolean)] as PlaneSpec['view'][];
	for (const v of views) {
		for (const k of ['xMin', 'xMax', 'yMin', 'yMax'] as const) tryNum(`view.${k}`, v[k]);
		try {
			if (v.yScale === 'log' && num(v.yMin) <= 0) p.push(`a log view needs yMin > 0 (got ${v.yMin})`);
			if (num(v.xMax) <= num(v.xMin) || num(v.yMax) <= num(v.yMin)) p.push('a view has max <= min');
		} catch {
			/* reported above */
		}
	}
	for (const e of spec.elements) {
		if (e.type === 'curve') {
			try {
				const f = (x: number) => evaluate(e.expr, {x});
				const v = f(2.5);
				if (typeof v !== 'number' || Number.isNaN(v)) p.push(`curve ${e.id}: "${e.expr}" does not give a number at x = 2.5`);
			} catch (err) {
				p.push(`curve ${e.id}: "${e.expr}" does not evaluate (${(err as Error).message.slice(0, 80)})`);
			}
			for (const k of ['labelAt', 'from', 'to'] as const) if (e[k]) tryNum(`curve ${e.id}.${k}`, e[k]!);
		}
		if (e.type === 'point' || e.type === 'note') {
			tryNum(`${e.id}.x`, e.x);
			tryNum(`${e.id}.y`, e.y);
		}
		if (e.type === 'vline' || e.type === 'hline') tryNum(`${e.id}.at`, e.at);
		if (e.type === 'region') {
			if (els.get(e.under)?.type !== 'curve') p.push(`region ${e.id}: "under" must be a curve id`);
			tryNum(`${e.id}.from`, e.from);
			tryNum(`${e.id}.to`, e.to);
		}
	}
	for (const l of spec.lines) for (const id of [...l.show, ...(l.highlight ?? [])]) if (!els.has(id)) p.push(`${l.id}: unknown element id "${id}"`);
	return p;
};

export const isPov = (s: ShortSpec): s is PovSpec => s.kind === 'pov';
