/**
 * The journey idea engine:
 *   topic contest (30 ideas, judged) -> real numbers (computed in code) ->
 *   journey JSON (validated, problems sent back to Claude) -> critic loop
 *   (>= threshold, max rewrites, else next topic) -> fact-check -> final checks.
 */
import fs from 'node:fs';
import path from 'node:path';
import {z} from 'zod';
import {askJson} from '../llm';
import {loadConfig} from '../util/config';
import {log} from '../util/log';
import {JOURNEY_KINDS, journeyMetaSchema, journeySchema, journeyStoryboardSchema, type JourneyStoryboard} from '../../src/journey/schema';
import {checkJourney, planOf} from '../../src/journey/plan';
import {formatDistance, primaryReadout, scaleFact, secondaryReadout} from '../../src/journey/format';
import {isAir, isRoad, worldFamily} from '../../src/journey/worlds/families';
import {describeTable, evaluateResearch, researchSchema, type CalcTable, type Research} from '../idea/calc';
import {criticSchema, factSchema, judgeSchema, totalScore, type Critique, type FactCheck} from '../idea/schemas';
import {closestPast, loadHistory, similarity} from '../idea/history';
import {resolveRefs} from '../idea/resolve';
import * as P from './prompts';

const score = z.number().min(1).max(10);

export const journeyPitchSchema = z.object({
	title: z.string().min(8).max(100),
	premise: z.string().max(400),
	kind: z.enum(JOURNEY_KINDS),
	primary: z.string().max(80).describe('e.g. "YOUR SPEED (speed)"'),
	secondary: z.string().max(160).default('none'),
	ladder: z.array(z.string().max(120)).min(8).max(20),
	ending: z.string().max(400),
	keywords: z.array(z.string().max(40)).min(2).max(8),
	scores: z.object({hook: score, escalation: score, science: score, visual: score}),
});
export type JourneyPitch = z.infer<typeof journeyPitchSchema>;

const writerSchema = z.object({meta: journeyMetaSchema, journey: journeySchema});
type Written = z.infer<typeof writerSchema>;

export type JourneyIdea = {
	pitch: JourneyPitch;
	research: Research;
	table: CalcTable;
	critiques: Critique[];
	factCheck: FactCheck;
	written: Written;
	storyboard: JourneyStoryboard;
};

const save = (dir: string, name: string, data: unknown) => fs.writeFileSync(path.join(dir, name), JSON.stringify(data, null, 2));
const targetSec = () => loadConfig().journey.targetSeconds;

// ---------------- 1. topics ----------------

/** Which daily series this run makes (set once per run). */
type Series = 'journey' | 'character' | 'viewer';
let SERIES: {series: Series; askedBy?: {name: string; question: string}} = {series: 'journey'};

const pickJourneyTopics = async (topic: string | undefined, runDir: string): Promise<JourneyPitch[]> => {
	const cfg = loadConfig();
	const history = loadHistory();
	if (topic) {
		log.step(`Using your topic: ${topic}`);
		const {idea} = await askJson({
			name: 'pitch-topic',
			system: P.jContestSystem,
			prompt: `${P.jContestPrompt(1, [])}\n\n${P.seriesNote(SERIES.series, SERIES.askedBy)}\n\nPitch exactly this topic (you may polish the title, keep its meaning): "${topic}".`,
			schema: z.object({idea: journeyPitchSchema}),
		});
		return [idea];
	}
	log.step(`Topic contest: generating ${cfg.idea.contestSize} journey ideas`);
	const {ideas} = await askJson({
		name: 'contest',
		system: P.jContestSystem,
		prompt: `${P.jContestPrompt(cfg.idea.contestSize, history.map((h) => h.title))}\n\n${P.seriesNote(SERIES.series, SERIES.askedBy)}`,
		schema: z.object({ideas: z.array(journeyPitchSchema).min(10).max(40)}),
	});
	const blocked = P.OTHER_CHANNEL_TITLES.map((t) => ({title: t, keywords: []}));
	const fresh: JourneyPitch[] = [];
	for (const idea of ideas) {
		const near = closestPast(idea, history);
		if (near && near.score >= cfg.idea.similarityThreshold) {
			log.info(`  rejected (too close to our "${near.entry.title}"): ${idea.title}`);
			continue;
		}
		const copy = blocked.find((b) => similarity(b, {title: idea.title, keywords: []}) >= 0.5);
		if (copy) {
			log.info(`  rejected (too close to another channel's "${copy.title}"): ${idea.title}`);
			continue;
		}
		if (fresh.some((f) => similarity(f, idea) >= 0.6)) continue;
		fresh.push(idea);
	}
	fresh.sort((a, b) => totalScore(b.scores) - totalScore(a.scores));
	const finalists = fresh.slice(0, 8);
	const {verdicts} = await askJson({
		name: 'judge',
		system: P.jJudgeSystem,
		prompt: `Here are the finalist pitches:\n\n${finalists.map((f, i) => `${i + 1}. ${f.title}\n   ${f.premise}\n   Ladder: ${f.ladder.join(' -> ')}\n   Ending: ${f.ending}`).join('\n\n')}\n\nRe-score each one independently from 1 to 10 on hook, escalation, science and visual, exactly as a demanding viewer would. Be harsh and specific. One-line reason each.`,
		schema: judgeSchema,
	});
	const ranked = finalists
		.map((f, i) => {
			const v = verdicts.find((x) => x.title.trim().toLowerCase() === f.title.trim().toLowerCase()) ?? verdicts[i];
			return {f, score: v ? (totalScore(f.scores) + totalScore(v.scores) * 1.5) / 2.5 : totalScore(f.scores), reason: v?.reason ?? ''};
		})
		.sort((a, b) => b.score - a.score);
	save(runDir, 'topic-contest.json', {all: ideas, ranked: ranked.map((r) => ({title: r.f.title, score: +r.score.toFixed(2), reason: r.reason}))});
	ranked.forEach((r) => log.info(`  ${r.score.toFixed(2)}  ${r.f.title}`));
	return ranked.map((r) => r.f);
};

// ---------------- 2. numbers ----------------

const research = async (p: JourneyPitch) => {
	log.step('Researching real landmark values and comparisons');
	const base = P.jResearchPrompt(p.title, p.premise, p.ladder.join(' -> '));
	let r = await askJson({name: 'research', system: P.jResearchSystem, prompt: base, schema: researchSchema});
	for (let i = 0; i < 3; i++) {
		const {table, errors} = evaluateResearch(r);
		if (!errors.length) {
			log.ok(`${Object.keys(table).length} values computed`);
			return {research: r, table};
		}
		log.warn(`${errors.length} formula problem(s); asking Claude to fix`);
		r = await askJson({name: 'research-fix', system: P.jResearchSystem, prompt: `${base}\n\nYour previous sheet:\n${JSON.stringify(r)}\n\nSome formulas could not be evaluated:\n${errors.map((e) => `- ${e}`).join('\n')}\nReturn the complete corrected numbers sheet.`, schema: researchSchema});
	}
	const {table, errors} = evaluateResearch(r);
	if (errors.length) throw new Error(`Numbers sheet still broken: ${errors.join('; ')}`);
	return {research: r, table};
};

// ---------------- 3. checks ----------------

const LOOK_WORLDS: Record<string, (w: string) => boolean> = {
	sign: isRoad,
	city: isRoad,
	mountain: isRoad,
	cloud: isAir,
	creature: (w) => worldFamily(w) === 'sea',
	wreck: (w) => worldFamily(w) === 'sea',
	moon: (w) => ['space', 'orbit'].includes(worldFamily(w)),
	mars: (w) => worldFamily(w) === 'space',
	venus: (w) => worldFamily(w) === 'space',
	mercury: (w) => worldFamily(w) === 'space',
	sun: (w) => worldFamily(w) === 'space',
	gasGiant: (w) => worldFamily(w) === 'space',
	ringedGiant: (w) => worldFamily(w) === 'space',
	star: (w) => worldFamily(w) === 'space',
	redDwarf: (w) => worldFamily(w) === 'space',
	galaxy: (w) => worldFamily(w) === 'space',
	nebula: (w) => worldFamily(w) === 'space',
	cluster: (w) => worldFamily(w) === 'space',
	blackHole: (w) => worldFamily(w) === 'space',
};

const resolve = (w: Written, table: CalcTable) => {
	const r = resolveRefs(w, table);
	const v = r.value as Written;
	const journey = SERIES.series === 'character' ? {...v.journey, companion: 'newt' as const} : v.journey;
	const parsed = journeyStoryboardSchema.safeParse({format: 'journey', targetSec: targetSec(), series: SERIES.series, askedBy: SERIES.askedBy, meta: v.meta, journey});
	return {sb: parsed.success ? parsed.data : null, errors: [...r.errors, ...(parsed.success ? [] : parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`))]};
};

/** Every problem the engine finds, written as an instruction for Claude. */
export const journeyProblems = (sb: JourneyStoryboard): string[] => {
	const j = sb.journey;
	const out = checkJourney(j);
	if (out.length) return out;
	if (j.landmarks.length < 11) out.push(`Only ${j.landmarks.length} landmarks; use 12-16 so one passes every ~35 s.`);
	j.landmarks.forEach((l, i) => {
		const ok = LOOK_WORLDS[l.look];
		if (ok && !ok(l.world)) out.push(`Landmark ${i + 1} "${l.name}": look "${l.look}" does not fit world "${l.world}". Pick a matching world or look (e.g. "layer" or "none").`);
		if (l.captions.length === 0) out.push(`Landmark ${i + 1} "${l.name}" has no caption; give it 1-3.`);
		for (const c of l.captions) if (c.text.trim().split(/\s+/).length > 12) out.push(`Caption "${c.text}" is longer than 12 words.`);
		if (j.secondary.mode === 'custom' && typeof l.secondary !== 'number') out.push(`Landmark ${i + 1} "${l.name}" needs a secondary value (secondary.mode is custom).`);
	});
	if (j.secondary.mode === 'custom' && !j.secondary.label) out.push('secondary.label is missing.');
	// Outrun Physics's signature
	if (!j.bet) out.push('The Quick Bet is missing: add "bet" with a question, 3 options and the answer index.');
	else if (new Set(j.bet.options.map((o) => o.trim().toLowerCase())).size < 3) out.push('The 3 Quick Bet options must all be different.');
	if (j.realityChecks.length < 3) out.push(`Only ${j.realityChecks.length} Reality Check(s); write 3-5, spread over the whole trip.`);
	j.realityChecks.forEach((r, k) => {
		if (r.landmark > j.landmarks.length) out.push(`Reality Check ${k + 1} points at landmark ${r.landmark}, but there are only ${j.landmarks.length}.`);
		if (r.text.trim().split(/\s+/).length > 15) out.push(`Reality Check "${r.text}" is longer than 14 words.`);
		if (/hypothetically/i.test(r.text)) out.push(`Reality Check "${r.text}": put the "Hypothetically, ..." punchline in "tag", not in the text.`);
		if (r.tag && !/^hypothetically,/i.test(r.tag.trim())) out.push(`Reality Check tag "${r.tag}" must start with "Hypothetically,".`);
	});
	if (j.primary.format === 'speed' && j.kind !== 'forward') out.push('primary.format "speed" only works for forward journeys; use height or depth.');
	const plan = planOf(sb);
	if (j.twists.length !== plan.twistCount) out.push(`Write exactly ${plan.twistCount} Big Picture twist line(s) in "twists" (the trip zooms out at ${plan.twists.map((w) => `${Math.floor(w.start / 60)}:${String(Math.round(w.start % 60)).padStart(2, '0')}`).join(' and ')}); you wrote ${j.twists.length}.`);
	if (plan.realityChecks.length < j.realityChecks.length) out.push(`Only ${plan.realityChecks.length} of ${j.realityChecks.length} Reality Checks fit: they must be at least 30 s apart and before the last landmark. Spread them out.`);
	// Captions that the timing had to drop
	const raw = [...j.startCaptions.map((c) => c.text), ...j.landmarks.flatMap((l) => l.captions.map((c) => c.text)), ...j.endingCaptions];
	const placed = new Set(plan.captions.map((c) => c.text));
	const dropped = raw.filter((t) => !placed.has(t));
	if (dropped.length) out.push(`These captions were dropped because they collide with the previous caption (each needs ~3-4 s plus a gap): ${dropped.map((d) => `"${d}"`).join(', ')}. Spread the offsetSec values (at least 5 s apart) or cut lines.`);
	// Dead stretches without captions
	// Reality Checks and Big Pictures count as something happening on screen
	const lines = [...plan.captions.filter((c) => c.kind === 'line').map((c) => c.start), ...[...plan.realityChecks, ...plan.twists].flatMap((w) => [w.start, w.end])].sort((a, b) => a - b);
	const around = (a: number, b: number) => {
		const names = j.landmarks.filter((_, i) => plan.passTimes[i] >= a - 2 && plan.passTimes[i] <= b + 2).map((l) => `"${l.name}"`);
		if (names.length) return `around ${names.join(', ')}`;
		const next = plan.passTimes.findIndex((p) => p > b);
		return next >= 0 ? `approaching "${j.landmarks[next].name}"` : 'at the end';
	};
	let prev = plan.storyStart;
	for (const t of [...lines, plan.lastPass]) {
		if (t - prev > 16) out.push(`No caption for ${Math.round(t - prev)} s (from ${Math.round(prev)} s to ${Math.round(t)} s, ${around(prev, t)}). Add ${Math.max(1, Math.round((t - prev) / 9) - 1)} caption(s) there (negative offsetSec = before passing a landmark, positive = after).`);
		prev = Math.max(prev, t);
	}
	// Comparisons: reached, and a new one often enough
	const primaryAt = (t: number) => {
		const s = plan.state(t);
		return j.primary.format === 'speed' ? s.v : s.pos;
	};
	const maxVal = primaryAt(plan.endCardStart - 0.1);
	const firstTimes: number[] = [];
	for (const c of j.comparisons) {
		const at = typeof c.atValue === 'number' ? c.atValue : NaN;
		if (!(at <= maxVal)) {
			out.push(`Comparison "${c.text}" (${at}) is never reached (the readout ends at ${maxVal.toPrecision(4)}); lower it or remove it.`);
			continue;
		}
		let lo = plan.storyStart;
		let hi = plan.endCardStart;
		for (let k = 0; k < 40; k++) {
			const mid = (lo + hi) / 2;
			if (primaryAt(mid) >= at) hi = mid;
			else lo = mid;
		}
		firstTimes.push(hi);
	}
	firstTimes.sort((a, b) => a - b);
	let p = plan.storyStart;
	for (const t of [...firstTimes, plan.lastPass]) {
		if (t - p > 45) {
			const fmt = (tt: number) => {
				const st = plan.state(tt);
				const r = primaryReadout(j, st);
				return `${r.value} ${r.unit} (${(j.primary.format === 'speed' ? st.v : st.pos).toPrecision(4)} ${j.primary.format === 'speed' ? 'm/s' : 'm'})`;
			};
			out.push(`The comparison line does not change for ${Math.round(t - p)} s (${Math.round(p)}-${Math.round(t)} s, ${around(p, t)}; the readout goes from ${fmt(p)} to ${fmt(t)}). Add about ${Math.max(1, Math.round((t - p) / 30))} real comparison(s) with thresholds spread over that range.`);
		}
		p = Math.max(p, t);
	}
	return out;
};

/** The whole video as text with timestamps, exactly what is on screen (for the critic and fact-checker). */
export const journeyText = (sb: JourneyStoryboard) => {
	const j = sb.journey;
	const plan = planOf(sb);
	const mmss = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
	const lines: string[] = [`TITLE: ${sb.meta.title}`, `SUMMARY: ${sb.meta.summary}`, `PRIMARY READOUT: ${j.primary.label}${j.secondary.mode !== 'none' ? `; SECOND READOUT: ${j.secondary.mode === 'homeClock' ? 'home clock (relativity)' : j.secondary.label}` : ''}`, ''];
	type Ev = {t: number; text: string};
	const ev: Ev[] = [];
	plan.captions.forEach((c) => ev.push({t: c.start, text: `CAPTION${c.kind === 'hook' ? ` (hook, over a flash-forward to passing "${j.landmarks[plan.hookLandmark].name}")` : ''}: "${c.text}"`}));
	if (j.bet) {
		ev.push({t: 6, text: `QUICK BET: "${j.bet.question}" A) ${j.bet.options[0]}  B) ${j.bet.options[1]}  C) ${j.bet.options[2]}  "Lock in your guess. The answer is at the very end."`});
		ev.push({t: plan.answerStart, text: `THE ANSWER: ${'ABC'[j.bet.answer]}) ${j.bet.options[j.bet.answer]}`});
	}
	plan.realityChecks.forEach((r) => ev.push({t: r.start, text: `REALITY CHECK (world turns grey, red stamp): "${r.text}" then "${r.tag}"`}));
	plan.twists.forEach((w) => ev.push({t: w.start, text: `THE BIG PICTURE ${w.index} (zoom-out to a to-scale diagram): "${scaleFact(j.kind, plan.state(w.start).pos)}" then the twist: "${w.text || '(missing)'}"`}));
	plan.passTimes.forEach((pt, i) => {
		const l = j.landmarks[i];
		const s = plan.state(pt);
		const r = primaryReadout(j, s);
		const sec = secondaryReadout(j, s, 2026);
		ev.push({t: pt, text: `>>> PASS ${i + 1}: ${l.name} [${l.look} in ${l.world}${l.dramatic ? ', DRAMATIC' : ''}] at ${formatDistance(plan.values[i]).value} ${formatDistance(plan.values[i]).unit}. Readout: ${r.value} ${r.unit}${r.note ? ` (${r.note})` : ''}${sec ? `; ${sec.label} ${sec.value}` : ''}${s.comparison ? `; comparison shown: ${s.comparison}` : ''}`});
	});
	let lastCmp: string | null = null;
	for (let t = plan.storyStart; t < plan.endCardStart; t += 1) {
		const c = plan.state(t).comparison;
		if (c && c !== lastCmp) ev.push({t, text: `(comparison line changes to "${c}")`});
		lastCmp = c;
	}
	ev.push({t: plan.storyStart, text: `(journey starts in ${j.startWorld})`});
	ev.push({t: plan.endCardStart, text: '(end card)'});
	ev.sort((a, b) => a.t - b.t).forEach((e) => lines.push(`${mmss(e.t)}  ${e.text}`));
	lines.push('', `CLOSING LINE (description): ${j.closingLine}`, `REAL: ${j.realNotes}`, `NOT REAL: ${j.notRealNotes}`);
	return lines.join('\n');
};

// ---------------- 4. writing ----------------

const writerBase = (p: JourneyPitch, r: Research, table: CalcTable) =>
	P.jWriterPrompt({
		title: p.title,
		premise: p.premise,
		kind: `${p.kind}; primary readout: ${p.primary}; second readout idea: ${p.secondary}`,
		ladder: p.ladder.join(' -> '),
		ending: p.ending,
		table: describeTable(table),
		facts: r.facts.map((f) => `- ${f.fact} (${f.source})`).join('\n') || '(none)',
		targetSec: targetSec(),
	}) + (SERIES.series === 'journey' ? '' : `\n\n${P.seriesNote(SERIES.series, SERIES.askedBy)}`);

/** Ask for a journey; repair it with the engine's own problem list until it is clean. */
const writeValid = async (o: {name: string; prompt: string; table: CalcTable; seed: number}): Promise<{w: Written; sb: JourneyStoryboard}> => {
	let prompt = o.prompt;
	let last: {w: Written; sb: JourneyStoryboard | null; problems: string[]} | null = null;
	for (let attempt = 1; attempt <= 4; attempt++) {
		const w = await askJson({name: attempt === 1 ? o.name : `${o.name}-fix${attempt - 1}`, system: P.jWriterSystem, prompt, schema: writerSchema});
		w.meta.seed = o.seed;
		const {sb, errors} = resolve(w, o.table);
		const problems = sb ? journeyProblems(sb) : errors.map((e) => `${e} (use only keys from the numbers list)`);
		last = {w, sb, problems};
		if (sb && problems.length === 0) return {w, sb};
		log.warn(`Journey has ${problems.length} problem(s); sending them back to Claude (attempt ${attempt})`);
		problems.slice(0, 12).forEach((pr) => log.info(`  - ${pr}`));
		prompt = `${o.prompt}\n\nYour previous journey:\n${JSON.stringify(w)}\n\nThe engine found these problems. Fix every one and return the complete journey JSON:\n${problems.map((pr) => `- ${pr}`).join('\n')}`;
	}
	// Minor leftovers (timing advice) are acceptable; broken numbers are not
	if (last?.sb && checkJourney(last.sb.journey).length === 0) {
		log.warn(`Continuing with ${last.problems.length} minor problem(s)`);
		return {w: last.w, sb: last.sb};
	}
	throw new Error(`Could not get a valid journey: ${last?.problems.slice(0, 5).join(' | ')}`);
};

const critique = (sb: JourneyStoryboard) => askJson({name: 'critic', system: P.jCriticSystem, prompt: P.jCriticPrompt(journeyText(sb)), schema: criticSchema});

const applyFactFixes = (r: Research, fc: FactCheck): Research => ({
	...r,
	inputs: r.inputs.map((i) => {
		const f = fc.inputFixes.find((x) => x.key === i.key);
		return f ? {...i, value: f.value, unit: f.unit, source: f.source} : i;
	}),
	calcs: r.calcs.map((c) => {
		const f = fc.formulaFixes.find((x) => x.key === c.key);
		return f ? {...c, expr: f.expr} : c;
	}),
});

// ---------------- all together ----------------

type Checkpoint = {pitch: JourneyPitch; r: Research; table: CalcTable; w: Written; critiques: Critique[]; score: number; final: boolean; fc?: FactCheck};
const cpFile = (dir: string) => path.join(dir, 'journey-checkpoint.json');

export const runJourneyEngine = async (o: {topic?: string; runDir: string; seed: number; series?: Series; askedBy?: {name: string; question: string}}): Promise<JourneyIdea> => {
	SERIES = {series: o.series ?? 'journey', askedBy: o.askedBy};
	const cfg = loadConfig();
	const finish = async (c: Checkpoint): Promise<JourneyIdea> => {
		let {r, table, w} = c;
		let fc = c.fc;
		if (!fc) {
			const first = resolve(w, table).sb!;
			log.step(`Fact-checking every number and caption${cfg.llm.webFactCheck ? ' (with web search)' : ''}`);
			fc = await askJson({name: 'factcheck', system: P.jFactSystem, prompt: P.jFactPrompt(journeyText(first), JSON.stringify(r, null, 1), cfg.llm.webFactCheck), schema: factSchema, web: cfg.llm.webFactCheck, timeoutMs: 60 * 60_000});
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
					'A fact-checker found problems. Fix every one: correct the value or caption, or remove it. Change nothing else.',
					...bad.map((b) => `- (${b.verdict}) ${b.claim}${b.correction ? ` -> ${b.correction}` : ''}`),
					...fc.flagged.map((f) => `- Remove: ${f}`),
				].join('\n');
				w = (await writeValid({name: 'factfix', prompt: `${writerBase(c.pitch, r, table)}\n\nCurrent journey:\n${JSON.stringify(w)}\n\n${P.jReviseNote(notes)}`, table, seed: o.seed})).w;
			}
			fs.writeFileSync(cpFile(o.runDir), JSON.stringify({...c, r, table, w, fc, final: true}, null, 2));
		}
		const {sb, errors} = resolve(w, table);
		if (!sb) throw new Error(`Journey no longer resolves: ${errors.join('; ')}`);
		const left = journeyProblems(sb);
		if (left.length) log.warn(`Final journey has ${left.length} minor problem(s): ${left.slice(0, 4).join(' | ')}`);
		return {pitch: c.pitch, research: r, table, critiques: c.critiques, factCheck: fc, written: w, storyboard: sb};
	};

	if (fs.existsSync(cpFile(o.runDir))) {
		const c = JSON.parse(fs.readFileSync(cpFile(o.runDir), 'utf8')) as Checkpoint;
		if (c.final) {
			log.step(`Resuming from the saved journey "${c.w.meta.title}" (${c.score}/10)`);
			return finish(c);
		}
	}
	let fallback: Checkpoint | null = null;
	let lastError: unknown = null;
	const topics = await pickJourneyTopics(o.topic, o.runDir);
	for (const pitch of topics.slice(0, cfg.idea.maxTopics)) {
		try {
			log.step(`Topic: ${pitch.title}`);
			const {research: r, table} = await research(pitch);
			log.step('Writing the journey');
			let cur = await writeValid({name: 'script', prompt: writerBase(pitch, r, table), table, seed: o.seed});
			const critiques: Critique[] = [];
			let best: {w: Written; sb: JourneyStoryboard; c: Critique} | null = null;
			for (let round = 0; round <= cfg.idea.maxRewrites; round++) {
				const c = await critique(cur.sb);
				critiques.push(c);
				log.info(`Critic score: ${c.score}/10 — ${c.verdict.slice(0, 160)}`);
				if (!best || c.score > best.c.score) best = {...cur, c};
				if (c.score >= cfg.idea.criticThreshold || round === cfg.idea.maxRewrites) break;
				log.step(`Rewrite ${round + 1}/${cfg.idea.maxRewrites} (from the ${best.c.score}/10 version)`);
				const notes = [
					`Critic score ${best.c.score}/10. ${best.c.verdict}`,
					...best.c.bestMoments.map((b) => `Keep (the critic loved this): ${b}`),
					...best.c.boringParts.map((b) => `Weak: ${b}`),
					...best.c.fixes.map((f) => `Fix: ${f}`),
				].join('\n');
				cur = await writeValid({name: `rewrite-${round + 1}`, prompt: `${writerBase(pitch, r, table)}\n\nCurrent journey:\n${JSON.stringify(best.w)}\n\n${P.jReviseNote(notes)}`, table, seed: o.seed});
			}
			const cp: Checkpoint = {pitch, r, table, w: best!.w, critiques, score: best!.c.score, final: false};
			if (best!.c.score >= cfg.idea.criticThreshold) {
				fs.writeFileSync(cpFile(o.runDir), JSON.stringify({...cp, final: true}, null, 2));
				return await finish(cp);
			}
			if (!fallback || cp.score > fallback.score) {
				fallback = cp;
				fs.writeFileSync(cpFile(o.runDir), JSON.stringify(cp, null, 2));
			}
			log.warn(`"${pitch.title}" did not reach ${cfg.idea.criticThreshold}/10 (best ${best!.c.score}); trying the next topic`);
		} catch (e) {
			lastError = e;
			if ((e as Error).name === 'LlmAuthError') throw e;
			log.error(`Topic "${pitch.title}" failed: ${(e as Error).message}`);
		}
	}
	if (fallback) {
		log.warn(`No topic reached ${cfg.idea.criticThreshold}/10; using the best journey (${fallback.score}/10, "${fallback.pitch.title}")`);
		return finish(fallback);
	}
	throw new Error(`No topic made it through the journey engine. Last error: ${(lastError as Error)?.message ?? 'none'}`);
};
