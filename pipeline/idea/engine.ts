/**
 * The idea engine: topic contest -> numbers -> script -> critic loop ->
 * fact-check -> storyboard (per chapter, auto-repaired) -> final checks.
 */
import fs from 'node:fs';
import path from 'node:path';
import {z} from 'zod';
import {askJson} from '../llm';
import {loadConfig} from '../util/config';
import {log} from '../util/log';
import {sceneSchema, storyboardSchema, type Scene, type Storyboard, type StoryboardInput} from '../../src/storyboard/schema';
import {SCENE_CATALOG} from '../../src/storyboard/catalog';
import {SCENE_TYPES} from '../../src/storyboard/visuals';
import {checkScenes, checkStoryboard, type Problem} from '../../src/storyboard/validate';
import {buildTimeline} from '../../src/storyboard/timeline';
import * as P from './prompts';
import {contestSchema, criticSchema, factSchema, judgeSchema, pitchSchema, scriptSchema, totalScore, type Critique, type FactCheck, type Pitch, type ScriptPlan} from './schemas';
import {describeTable, evaluateResearch, researchSchema, type CalcTable, type Research} from './calc';
import {closestPast, loadHistory, similarity} from './history';
import {resolveRefs} from './resolve';
import {rankTopics} from '../hooks/analytics';

export type IdeaResult = {
	pitch: Pitch;
	research: Research;
	table: CalcTable;
	script: ScriptPlan;
	critiques: Critique[];
	factCheck: FactCheck;
	/** Storyboard with calc references (what Claude wrote) */
	storyboard: Storyboard;
	/** Same storyboard with every number resolved (what the engine renders) */
	resolved: Storyboard;
};

const save = (dir: string, name: string, data: unknown) => fs.writeFileSync(path.join(dir, name), JSON.stringify(data, null, 2));

// ---------------- 1. topics ----------------

export const pickTopics = async (topic: string | undefined, runDir: string): Promise<Pitch[]> => {
	const cfg = loadConfig();
	const history = loadHistory();
	if (topic) {
		log.step(`Using your topic: ${topic}`);
		const near = closestPast({title: topic, keywords: []}, history);
		if (near && near.score >= cfg.idea.similarityThreshold) log.warn(`This topic is close to a past video: "${near.entry.title}" (${near.score.toFixed(2)})`);
		const {idea} = await askJson({
			name: 'pitch-topic',
			system: P.contestSystem,
			prompt: `${P.contestPrompt(1, [])}\n\nPitch exactly this topic (you may polish the wording of the title, but keep its meaning): "${topic}".`,
			schema: z.object({idea: pitchSchema}),
		});
		return [idea];
	}
	log.step(`Topic contest: generating ${cfg.idea.contestSize} ideas`);
	const {ideas} = await askJson({
		name: 'contest',
		system: P.contestSystem,
		prompt: P.contestPrompt(cfg.idea.contestSize, history.map((h) => h.title)),
		schema: contestSchema,
	});
	// Reject anything too close to past videos or to each other
	const fresh: Pitch[] = [];
	for (const idea of ideas) {
		const near = closestPast(idea, history);
		if (near && near.score >= cfg.idea.similarityThreshold) {
			log.info(`  rejected (too close to "${near.entry.title}"): ${idea.title}`);
			continue;
		}
		if (fresh.some((f) => similarity(f, idea) >= 0.6)) continue;
		fresh.push(idea);
	}
	fresh.sort((a, b) => totalScore(b.scores) - totalScore(a.scores));
	const finalists = fresh.slice(0, 8);
	// An independent, harsher judge re-scores the finalists
	const {verdicts} = await askJson({
		name: 'judge',
		system: P.judgeSystem,
		prompt: P.judgePrompt(finalists.map((f, i) => `${i + 1}. ${f.title}\n   ${f.premise}\n   Arc: ${f.arc.join(' -> ')}\n   Twist: ${f.twist}`).join('\n\n')),
		schema: judgeSchema,
	});
	const ranked = finalists
		.map((f) => {
			const v = verdicts.find((x) => x.title.trim().toLowerCase() === f.title.trim().toLowerCase()) ?? verdicts[finalists.indexOf(f)];
			const score = v ? (totalScore(f.scores) + totalScore(v.scores) * 1.5) / 2.5 : totalScore(f.scores);
			return {f, score, reason: v?.reason ?? ''};
		})
		.sort((a, b) => b.score - a.score);
	const ordered = await rankTopics(ranked.map((r) => r.f));
	save(runDir, 'topic-contest.json', {all: ideas, ranked: ranked.map((r) => ({title: r.f.title, score: +r.score.toFixed(2), reason: r.reason}))});
	ranked.forEach((r) => log.info(`  ${r.score.toFixed(2)}  ${r.f.title}`));
	return ordered;
};

// ---------------- 2. numbers ----------------

const research = async (p: Pitch): Promise<{research: Research; table: CalcTable}> => {
	log.step('Researching real numbers and formulas');
	let r = await askJson({name: 'research', system: P.researchSystem, prompt: P.researchPrompt(p.title, p.premise, p.arc.join(' -> ')), schema: researchSchema});
	for (let i = 0; i < 3; i++) {
		const {table, errors} = evaluateResearch(r);
		if (errors.length === 0) {
			log.ok(`${Object.keys(table).length} values computed`);
			return {research: r, table};
		}
		log.warn(`${errors.length} formula problem(s); asking Claude to fix`);
		r = await askJson({
			name: 'research-fix',
			system: P.researchSystem,
			prompt: `${P.researchPrompt(p.title, p.premise, p.arc.join(' -> '))}\n\nYour previous sheet:\n${JSON.stringify(r)}\n\n${P.researchFixPrompt(errors)}`,
			schema: researchSchema,
		});
	}
	const {table, errors} = evaluateResearch(r);
	if (errors.length) throw new Error(`Numbers sheet still broken: ${errors.join('; ')}`);
	return {research: r, table};
};

// ---------------- 3. script + critic ----------------

const scriptToText = (s: ScriptPlan) => {
	const beat = (b: ScriptPlan['coldOpen'][number], i: number) =>
		`  ${i + 1}. [${b.sceneType}, ${b.seconds}s, ${b.mood}${b.surprise ? ', SURPRISE' : ''}] ${b.see}\n     ON SCREEN: ${b.lines.map((l) => `"${l}"`).join(' / ') || '(none)'}${b.calcKeys.length ? `\n     numbers: ${b.calcKeys.join(', ')}` : ''}`;
	return [
		`TITLE: ${s.title}`,
		`SUMMARY: ${s.summary}`,
		'COLD OPEN:',
		...s.coldOpen.map(beat),
		...s.chapters.flatMap((c) => [`CHAPTER ${c.index} — ${c.title} (${c.timeLabel})`, ...c.beats.map(beat)]),
	].join('\n');
};

const unknownKeys = (s: ScriptPlan, table: CalcTable) => {
	const all = [...s.coldOpen, ...s.chapters.flatMap((c) => c.beats)].flatMap((b) => b.calcKeys);
	return [...new Set(all.filter((k) => !table[k]))];
};

const scriptSeconds = (s: ScriptPlan) => [...s.coldOpen, ...s.chapters.flatMap((c) => c.beats)].reduce((a, b) => a + b.seconds, 0);

const writeScript = async (p: Pitch, r: Research, table: CalcTable, targetSec: number): Promise<ScriptPlan> => {
	log.step('Writing the script');
	const prompt = P.scriptPrompt({
		title: p.title,
		premise: p.premise,
		arc: p.arc.join(' -> '),
		twist: p.twist,
		table: describeTable(table),
		facts: r.facts.map((f) => `- ${f.fact} (${f.source})`).join('\n') || '(none)',
		targetSec,
	});
	return askJson({name: 'script', system: P.scriptSystem, prompt, schema: scriptSchema});
};

const revise = async (s: ScriptPlan, notes: string, table: CalcTable, label: string): Promise<ScriptPlan> =>
	askJson({
		name: label,
		system: P.scriptSystem,
		prompt: `Current plan (JSON):\n${JSON.stringify(s)}\n\nNumbers you may use:\n${describeTable(table)}\n\n${P.reviseScriptPrompt(notes)}`,
		schema: scriptSchema,
	});

const critique = (s: ScriptPlan) => askJson({name: 'critic', system: P.criticSystem, prompt: P.criticPrompt(scriptToText(s)), schema: criticSchema});

// ---------------- 4. fact check ----------------

const factCheck = async (s: ScriptPlan, r: Research): Promise<FactCheck> => {
	const cfg = loadConfig();
	log.step(`Fact-checking every claim${cfg.llm.webFactCheck ? ' (with web search)' : ''}`);
	return askJson({
		name: 'factcheck',
		system: P.factSystem,
		prompt: P.factPrompt(scriptToText(s), JSON.stringify(r, null, 1), cfg.llm.webFactCheck),
		schema: factSchema,
		web: cfg.llm.webFactCheck,
		timeoutMs: 60 * 60_000,
	});
};

const applyFactFixes = (r: Research, fc: FactCheck): Research => {
	const inputs = r.inputs.map((i) => {
		const fix = fc.inputFixes.find((f) => f.key === i.key);
		return fix ? {...i, value: fix.value, unit: fix.unit, source: fix.source} : i;
	});
	const calcs = r.calcs.map((c) => {
		const fix = fc.formulaFixes.find((f) => f.key === c.key);
		return fix ? {...c, expr: fix.expr} : c;
	});
	return {...r, inputs, calcs};
};

// ---------------- 5. storyboard ----------------

const catalogText = () =>
	SCENE_TYPES.map((t) => {
		const c = SCENE_CATALOG[t];
		return `### ${t}\n${c.what}\nBest for: ${c.bestFor}\nCaptions: ${c.captions}\nTips: ${c.tips.join(' ')}`;
	}).join('\n\n');

const chapterScenesSchema = z.object({scenes: z.array(sceneSchema).min(1).max(40)});

const beatsText = (beats: ScriptPlan['coldOpen']) =>
	beats
		.map((b, i) => `${i + 1}. [${b.sceneType}, ~${b.seconds}s, mood ${b.mood}${b.surprise ? ', SURPRISE' : ''}] ${b.see}\n   lines: ${b.lines.map((l) => `"${l}"`).join(' / ') || '(none)'}\n   numbers: ${b.calcKeys.join(', ') || '-'}`)
		.join('\n');

const chapterProblems = (scenes: Scene[], chapter: number, table: CalcTable): Problem[] => {
	const out = checkScenes(scenes);
	scenes.forEach((s) => {
		if (s.chapter !== chapter) out.push({where: s.id, problem: `"chapter" must be ${chapter}.`});
	});
	if (chapter > 0 && scenes[0] && !['titleCard', 'timelineCounter'].includes(scenes[0].type)) {
		out.push({where: scenes[0].id, problem: 'The first scene of a chapter must be a titleCard or a timelineCounter.'});
	}
	if (chapter === 0) {
		const sec = scenes.reduce((a, s) => a + s.durationSec, 0);
		if (sec > 20) out.push({where: 'cold open', problem: `Cold open is ${sec}s; keep it to 20s or less.`});
		if (!scenes.some((s) => s.reveal)) out.push({where: 'cold open', problem: 'Mark the most dramatic cold-open scene reveal: true.'});
	}
	const {errors} = resolveRefs(scenes, table);
	errors.forEach((e) => out.push({where: 'numbers', problem: `${e}. Use only keys from the computed numbers list.`}));
	return out;
};

const storyboardChapter = async (o: {label: string; index: number; beats: ScriptPlan['coldOpen']; table: CalcTable; prevType?: string; extraProblems?: Problem[]; previous?: Scene[]}): Promise<Scene[]> => {
	const idPrefix = o.index === 0 ? 'c0' : `c${o.index}`;
	const base = P.storyboardPrompt({
		chapterLabel: o.label,
		chapterIndex: o.index,
		beats: beatsText(o.beats),
		catalog: catalogText(),
		calcKeys: describeTable(o.table),
		idPrefix,
		prevType: o.prevType,
	});
	let prompt = base;
	if (o.previous && o.extraProblems?.length) {
		prompt = `${base}\n\nYour previous scenes:\n${JSON.stringify(o.previous)}\n\n${P.storyboardFixPrompt(o.extraProblems.map((p) => `- ${p.where}: ${p.problem}`).join('\n'))}`;
	}
	for (let attempt = 1; attempt <= 4; attempt++) {
		const {scenes} = await askJson({name: `storyboard-${idPrefix}`, system: P.storyboardSystem, prompt, schema: chapterScenesSchema});
		const problems = chapterProblems(scenes, o.index, o.table);
		if (problems.length === 0) return scenes;
		log.warn(`${o.label}: ${problems.length} problem(s), sending them back to Claude (attempt ${attempt})`);
		prompt = `${base}\n\nYour previous scenes:\n${JSON.stringify(scenes)}\n\n${P.storyboardFixPrompt(problems.map((p) => `- ${p.where}: ${p.problem}`).join('\n'))}`;
	}
	throw new Error(`Could not get valid scenes for ${o.label}`);
};

/** A scene may run long only if its picture keeps changing (animation or several captions). */
const maxSecFor = (s: Scene) => {
	const animated = Object.keys(s.visual).some((k) => /End$/.test(k)) || ['timelineCounter', 'bigNumber', 'chart', 'scaleCompare', 'ending'].includes(s.type);
	return animated || (s.captions?.length ?? 0) >= 2 ? 12 : 7;
};

/** Stretch or shrink durations a little to land on the target length, never breaking the pacing rules. */
const fitLength = (sb: Storyboard, targetMinutes: number): Storyboard => {
	const fps = 30;
	const total = buildTimeline(sb, fps).totalFrames / fps;
	const target = targetMinutes * 60;
	const fixed = sb.scenes.filter((s) => s.chapter === 0).reduce((a, s) => a + s.durationSec, 0) + 16.5;
	const k = Math.min(1.25, Math.max(0.8, (target - fixed) / Math.max(1, total - fixed)));
	if (Math.abs(k - 1) < 0.02) return sb;
	log.info(`Adjusting scene lengths by up to ${((k - 1) * 100).toFixed(0)}% to approach ~${targetMinutes} min`);
	return {
		...sb,
		scenes: sb.scenes.map((s) => {
			if (s.chapter === 0) return s;
			const want = Math.round(s.durationSec * k * 10) / 10;
			const cap = k > 1 ? Math.max(s.durationSec, maxSecFor(s)) : 14;
			return {...s, durationSec: Math.min(cap, Math.max(3, want))};
		}),
	};
};

const buildStoryboard = async (script: ScriptPlan, table: CalcTable, seed: number, runDir?: string): Promise<Storyboard> => {
	const draftFile = runDir ? path.join(runDir, 'storyboard-draft.json') : null;
	if (draftFile && fs.existsSync(draftFile)) {
		log.step('Reusing the storyboard draft from the interrupted run');
		return checkAndRepair(storyboardSchema.parse(JSON.parse(fs.readFileSync(draftFile, 'utf8'))), script, table, draftFile);
	}
	log.step('Storyboarding (chapter by chapter, validated by the engine schema)');
	const parts: Scene[][] = [];
	parts[0] = await storyboardChapter({label: 'the COLD OPEN (chapter 0)', index: 0, beats: script.coldOpen, table});
	for (const ch of script.chapters) {
		const prev = parts[parts.length - 1];
		parts.push(await storyboardChapter({label: `CHAPTER ${ch.index} "${ch.title}" (${ch.timeLabel})`, index: ch.index, beats: ch.beats, table, prevType: prev[prev.length - 1]?.type}));
	}
	const input: StoryboardInput = {
		version: 1,
		meta: {
			title: script.title,
			slug: script.slug,
			summary: script.summary.slice(0, 1000),
			thumbnailText: script.thumbnailText.toUpperCase(),
			palette: {family: script.palette, accentShift: (seed % 31) - 15},
			fonts: script.fonts,
			seed,
			chapters: script.chapters.map((c) => ({index: c.index, title: c.title, timeLabel: c.timeLabel})),
		},
		scenes: parts.flat(),
	};
	const draft = storyboardSchema.parse(input);
	if (draftFile) fs.writeFileSync(draftFile, JSON.stringify(draft, null, 2));
	return checkAndRepair(draft, script, table, draftFile);
};

/** Whole-video checks; each chapter gets its own problems back to fix. */
const checkAndRepair = async (draft: Storyboard, script: ScriptPlan, table: CalcTable, draftFile: string | null): Promise<Storyboard> => {
	const cfg = loadConfig();
	let sb = fitLength(draft, cfg.idea.targetMinutes);
	// Whole-video checks; send each chapter its own problems
	for (let round = 1; round <= 3; round++) {
		const resolved = resolveRefs(sb, table).value;
		const problems = checkStoryboard(resolved, cfg.idea.targetMinutes);
		if (problems.length === 0) return sb;
		log.warn(`Whole-video check: ${problems.length} problem(s) (round ${round})`);
		problems.forEach((p) => log.info(`  - ${p.where}: ${p.problem}`));
		const byChapter = new Map<number, Problem[]>();
		for (const p of problems) {
			const scene = sb.scenes.find((s) => s.id === p.where);
			const ch = scene ? scene.chapter : p.where === 'cold open' ? 0 : p.where.startsWith('chapter ') ? Number(p.where.split(' ')[1]) : -1;
			if (ch >= 0) byChapter.set(ch, [...(byChapter.get(ch) ?? []), p]);
		}
		const lengthProblem = problems.find((p) => p.where === 'length');
		if (lengthProblem && byChapter.size === 0) {
			// Spread the length fix over the three longest chapters
			const longest = [...script.chapters].sort((a, b) => b.beats.length - a.beats.length).slice(0, 3);
			longest.forEach((c) => byChapter.set(c.index, [lengthProblem]));
		}
		if (byChapter.size === 0) break;
		for (const [ch, probs] of byChapter) {
			const beats = ch === 0 ? script.coldOpen : script.chapters.find((c) => c.index === ch)!.beats;
			const previous = sb.scenes.filter((s) => s.chapter === ch);
			const fixed = await storyboardChapter({label: ch === 0 ? 'the COLD OPEN (chapter 0)' : `CHAPTER ${ch}`, index: ch, beats, table, extraProblems: probs, previous});
			sb = {...sb, scenes: [...sb.scenes.filter((s) => s.chapter < ch), ...fixed, ...sb.scenes.filter((s) => s.chapter > ch)]};
		}
		sb = fitLength(sb, cfg.idea.targetMinutes);
		if (draftFile) fs.writeFileSync(draftFile, JSON.stringify(sb, null, 2));
	}
	const left = checkStoryboard(resolveRefs(sb, table).value, cfg.idea.targetMinutes);
	if (left.length) log.warn(`Storyboard still has ${left.length} minor problem(s); continuing: ${left.map((p) => p.problem).join(' | ')}`);
	return sb;
};

// ---------------- all together ----------------

/** The chosen script and its numbers, saved so an interrupted run can resume from the fact-check. */
export type IdeaCheckpoint = {pitch: Pitch; r: Research; table: CalcTable; script: ScriptPlan; critiques: Critique[]; score: number; final: boolean; fc?: FactCheck};
const checkpointFile = (runDir: string) => path.join(runDir, 'idea-checkpoint.json');
export const saveCheckpoint = (runDir: string, c: IdeaCheckpoint) => fs.writeFileSync(checkpointFile(runDir), JSON.stringify(c, null, 2));
const loadCheckpoint = (runDir: string): IdeaCheckpoint | null => (fs.existsSync(checkpointFile(runDir)) ? JSON.parse(fs.readFileSync(checkpointFile(runDir), 'utf8')) : null);

export const runIdeaEngine = async (o: {topic?: string; runDir: string; seed: number}): Promise<IdeaResult> => {
	const cfg = loadConfig();
	const targetSec = Math.round(cfg.idea.targetMinutes * 60 - 16.5);
	const saved = loadCheckpoint(o.runDir);
	let lastError: unknown = null;
	// Best script seen across all topics, used if none reaches the critic threshold
	let fallback: {pitch: Pitch; r: Research; table: CalcTable; script: ScriptPlan; critiques: Critique[]; score: number} | null = null;
	const finish = async (pitch: Pitch, r0: Research, table0: CalcTable, script0: ScriptPlan, critiques: Critique[], doneFc?: FactCheck): Promise<IdeaResult> => {
		let r = r0;
		let table = table0;
		let script = script0;
		if (doneFc) {
			log.info('Fact-check already done in the interrupted run; going straight to the storyboard');
			const sb = await buildStoryboard(script, table, o.seed, o.runDir);
			const resolved = resolveRefs(sb, table);
			if (resolved.errors.length) throw new Error(`Unresolved numbers: ${resolved.errors.join('; ')}`);
			return {pitch, research: r, table, script, critiques, factCheck: doneFc, storyboard: sb, resolved: storyboardSchema.parse(resolved.value)};
		}
		const fc = await factCheck(script, r);
		const bad = fc.items.filter((i) => i.verdict !== 'correct');
		log.info(`Fact-check: ${fc.items.length} claims, ${bad.length} shaky/wrong, ${fc.inputFixes.length} input fixes, ${fc.formulaFixes.length} formula fixes`);
		if (fc.inputFixes.length || fc.formulaFixes.length) {
			r = applyFactFixes(r, fc);
			const ev = evaluateResearch(r);
			if (ev.errors.length) throw new Error(`Fact-check fixes broke formulas: ${ev.errors.join('; ')}`);
			table = ev.table;
		}
		if (bad.length || fc.flagged.length) {
			const notes = [
				'A fact-checker found problems. Fix every one: correct the line, soften it to clearly labelled speculation, or remove it. Change nothing else.',
				...bad.map((b) => `- (${b.verdict}) ${b.claim}${b.correction ? ` -> ${b.correction}` : ''}`),
				...fc.flagged.map((f) => `- Remove: ${f}`),
			].join('\n');
			script = await revise(script, notes, table, 'factfix');
		}
		saveCheckpoint(o.runDir, {pitch, r, table, script, critiques, score: Math.max(...critiques.map((c) => c.score)), final: true, fc});
		const sb = await buildStoryboard(script, table, o.seed, o.runDir);
		const resolved = resolveRefs(sb, table);
		if (resolved.errors.length) throw new Error(`Unresolved numbers: ${resolved.errors.join('; ')}`);
		return {pitch, research: r, table, script, critiques, factCheck: fc, storyboard: sb, resolved: storyboardSchema.parse(resolved.value)};
	};
	if (saved?.final) {
		log.step(`Resuming from the saved script: "${saved.script.title}" (${saved.score}/10)`);
		return finish(saved.pitch, saved.r, saved.table, saved.script, saved.critiques, saved.fc);
	}
	const topics = await pickTopics(o.topic, o.runDir);
	for (const pitch of topics.slice(0, cfg.idea.maxTopics)) {
		try {
			log.step(`Topic: ${pitch.title}`);
			const {research: r, table} = await research(pitch);
			let script = await writeScript(pitch, r, table, targetSec);
			const critiques: Critique[] = [];
			let best: {script: ScriptPlan; c: Critique} | null = null;
			for (let round = 0; round <= cfg.idea.maxRewrites; round++) {
				const missing = unknownKeys(script, table);
				const c = await critique(script);
				critiques.push(c);
				log.info(`Critic score: ${c.score}/10 — ${c.verdict.slice(0, 160)}`);
				if (!best || c.score > best.c.score) best = {script, c};
				if (c.score >= cfg.idea.criticThreshold && missing.length === 0) break;
				if (round === cfg.idea.maxRewrites) break;
				// Always rewrite from the best version so far, keeping what the critic liked
				const base = best;
				log.step(`Rewrite ${round + 1}/${cfg.idea.maxRewrites} (from the ${base.c.score}/10 version)`);
				const notes = [
					`Critic score ${base.c.score}/10. ${base.c.verdict}`,
					...base.c.bestMoments.map((b) => `Keep (the critic loved this): ${b}`),
					...base.c.boringParts.map((b) => `Boring: ${b}`),
					...base.c.fixes.map((f) => `Fix: ${f}`),
					...(unknownKeys(base.script, table).length ? [`These calc keys do not exist; use only listed keys: ${unknownKeys(base.script, table).join(', ')}`] : []),
					`Keep the total of beat seconds near ${targetSec}s (now ${scriptSeconds(base.script)}s).`,
				].join('\n');
				script = await revise(base.script, notes, table, `rewrite-${round + 1}`);
			}
			if (best && best.c.score >= cfg.idea.criticThreshold && unknownKeys(best.script, table).length === 0) {
				saveCheckpoint(o.runDir, {pitch, r, table, script: best.script, critiques, score: best.c.score, final: true});
				return await finish(pitch, r, table, best.script, critiques);
			}
			if (best && (!fallback || best.c.score > fallback.score) && unknownKeys(best.script, table).length === 0) {
				fallback = {pitch, r, table, script: best.script, critiques, score: best.c.score};
				saveCheckpoint(o.runDir, {...fallback, final: false});
			}
			log.warn(`"${pitch.title}" did not reach ${cfg.idea.criticThreshold}/10 after ${cfg.idea.maxRewrites} rewrites (best ${best?.c.score}); trying the next topic`);
		} catch (e) {
			lastError = e;
			if ((e as Error).name === 'LlmAuthError') throw e;
			log.error(`Topic "${pitch.title}" failed: ${(e as Error).message}`);
		}
	}
	if (fallback) {
		log.warn(`No topic reached ${cfg.idea.criticThreshold}/10; using the best script (${fallback.score}/10, "${fallback.pitch.title}") so the day still gets a video`);
		saveCheckpoint(o.runDir, {...fallback, final: true});
		return finish(fallback.pitch, fallback.r, fallback.table, fallback.script, fallback.critiques);
	}
	throw new Error(`No topic made it through the idea engine. Last error: ${(lastError as Error)?.message ?? 'none'}`);
};
