/**
 * The LIFE series' writer: topic contest -> script (validated, problems sent
 * back to Claude) -> critic -> at most one rewrite. Kept to about 4-6 Claude
 * calls per video, because the daily videos share the Claude plan's usage
 * limit with everything else.
 */
import fs from 'node:fs';
import path from 'node:path';
import {z} from 'zod';
import {askJson} from '../llm';
import {beatSchema, lifeStoryboardSchema, otherSchema, sceneSchema, ACCESSORIES, DELIVERY, FACES, MOODS, POSES, PROPS, SETTINGS, SFX, WHO, type LifeStoryboard} from '../../src/life/schema';
import {checkLife, planLife, WORDS} from '../../src/life/plan';
import {criticSchema, type Critique} from '../idea/schemas';
import {closestPast, loadHistory} from '../idea/history';
import {loadConfig} from '../util/config';
import {log} from '../util/log';
import BRAND from '../../src/brand.json';

const save = (dir: string, name: string, data: unknown) => fs.writeFileSync(path.join(dir, name), JSON.stringify(data, null, 2));

// What Claude fills in (the pipeline adds the format, seed and timings)
const writerBeat = beatSchema.omit({dur: true}).extend({others: z.array(otherSchema).max(3)});
const writerScene = sceneSchema.extend({beats: z.array(writerBeat).min(2).max(7)});
const writerSchema = z.object({
	meta: z.object({title: z.string().min(10).max(100), slug: z.string().regex(/^[a-z0-9-]+$/).max(80), summary: z.string().min(20).max(400)}),
	life: z.object({
		question: z.string().min(10).max(90),
		thumbnailText: z.string().min(2).max(24),
		age: z.number().int().min(5).max(99).optional(),
		accessory: z.enum(ACCESSORIES),
		hook: z.string().min(20).max(220),
		scenes: z.array(writerScene).min(8).max(18),
		ask: z.string().min(10).max(120),
	}),
});
type Written = z.infer<typeof writerSchema>;

const score = z.number().min(1).max(10);
const pitchSchema = z.object({
	pitches: z
		.array(
			z.object({
				question: z.string().min(10).max(90),
				premise: z.string().min(20).max(400),
				bestMoments: z.array(z.string().max(200)).min(2).max(5),
				keywords: z.array(z.string().max(30)).min(3).max(8),
				scores: z.object({hook: score, comedy: score, story: score, visual: score}),
			}),
		)
		.min(5)
		.max(10),
});
export type LifePitch = z.infer<typeof pitchSchema>['pitches'][number];
const pitchScore = (s: LifePitch['scores']) => s.hook * 0.35 + s.comedy * 0.25 + s.story * 0.25 + s.visual * 0.15;

const SYSTEM = `You write narrated cartoon videos for the YouTube channel "${BRAND.name}": "What if you woke up with ___?", a day in the life of a stickman hero (the viewer, "you") going to school with that one change. Constant narration in the second person, funny, clever and fast, like the best "what if" animation channels, but with original jokes. Everything is drawn from a fixed catalog of places, poses, faces and props, so every line must be something those drawings can act out.`;

const CATALOG = `CATALOG (use only these words)
- setting: ${SETTINGS.join(', ')}
- pose: ${POSES.join(', ')}
- face: ${FACES.join(', ')}
- prop (in the hero's hands): ${PROPS.join(', ')}
- others (up to 3 per beat): ${WHO.join(', ')}  ("crowd" draws a cheering group; "dog" draws a dog)
- sfx: ${SFX.join(', ')}
- delivery (how the narrator reads the line): ${DELIVERY.join(', ')}
- mood (each scene's background music): ${MOODS.join(', ')}
- when (optional, on a scene): a jump in time shown on a big red card, e.g. "ONE WEEK LATER", "AGE 14", "3 MONTHS LATER"; the clock may restart after it
- accessory (the hero's look for the whole video): ${ACCESSORIES.join(', ')}`;

const RULES = `RULES
- Narration in the second person ("You wake up..."), present tense. ${WORDS} in total, about 8.5-9 minutes read aloud (it must reach 8 minutes, for mid-roll ads).
- Write for the ear, so the voice sounds alive: short punchy sentences, exclamation marks for excitement, "..." for suspense, questions to the viewer, and a delivery on every line that fits it (excited, fast, dramatic, slow, deadpan, question; use "normal" sparingly).
- Say the hero's age early (and set "age"), and keep it in mind: what can a 13-year-old do, and what do adults say about it?
- Start with the first school day in order (waking up, home, getting to school, lessons, lunch, after school), then go BIGGER with time jumps ("when"): what happens next week, next month, at university, to the world. 10-16 scenes, 3-6 beats each. Within one day the clock only moves forward.
- Pick each scene's music mood from what happens in it.
- Each beat is 1-2 short sentences (at most 35 words) that the picture acts out: pick the pose, face and prop that show it. Vary them; never the same pose three beats in a row.
- Use the others, bubbles (very short, punchy: at most 6 words), board text (a formula, a list, a note; at most 6 words) and pops (big moments only: at most one per scene) to make every scene visual.
- Story: hook in the first line ("...and something is very wrong."), then escalate from small funny wins to huge consequences, a downside or problem in the middle, a clever turn, and a satisfying or funny ending. Promise a payoff early and pay it off. Callbacks are good.
- The narration must match the pictures: a time said aloud matches the scene's clock, and when a line talks about other people, show them as others.
- Any real science, maths or history mentioned must be correct.
- No real people, celebrities, brands, products or copyrighted characters. The bully is a cartoon, never cruel. Nothing dangerous to copy. Kid-friendly (13+).
- The comment question ("ask") invites viewers to answer: "What would YOU do with ___?"`;

const EXPLAINER_SYSTEM = `You write narrated cartoon EXPLAINERS for the YouTube channel "${BRAND.name}": a real story told by a warm, lively narrator, acted out by a stickman hero ("you", the curious viewer) and generic stick figures, drawn from a fixed catalog. Clear enough for a curious 13-year-old, accurate enough for a mathematician. You never invent facts.`;

const EXPLAINER_RULES = `RULES
- ACCURACY FIRST: use ONLY facts from the FACT SHEET below (and standard school maths). Never invent dates, numbers, quotes, names or details. Quotes must be word for word from the sheet and credited. Where the sheet says something is unconfirmed or still open, say so plainly.
- Be honest about status: the proof is written in Lean and has been checked by computer and by named experts, but no full human-readable proof or peer review exists yet, and the prize is not decided. Never say "solved, case closed".
- REAL PEOPLE are named only in the narration. They are NEVER drawn: the drawn figures are "you" plus generic others (teacher, scientist, reporter, crowd...). No logos.
- Narration in a friendly mix of second person ("imagine you...") and storytelling, present tense where it helps. ${WORDS} in total, about 8.5-9 minutes read aloud.
- Write for the ear: short sentences, "!" for excitement, "..." for suspense, questions to the viewer; a delivery on every line.
- Structure: a hook; what primes are and why they're mysterious; the zeta function and its zeros (simply: a machine that turns numbers into numbers, with special inputs where it outputs zero); the critical line and the hypothesis; why it matters; 160+ years of attempts and the 10 trillion checked zeros; the August 2026 Claude experiment; how Alpöge and Claude found the proof (October to November 2026); what the proof does (GRH for Dirichlet L-functions, Weil conjectures idea, the giant Lean files); how it was checked; reactions; what's still open (human-readable proof, peer review, prize rules, a possible human proof); a closing thought about AI and mathematics. 12-16 scenes, 3-6 beats each.
- Each scene has "when" (a year or date card, e.g. "1859", "1900", "AUGUST 2026", "20 NOV 2026", "TODAY") and no "clock". Pick settings that fit (classroom, lecture, library, lab, office, newsroom, stage, bedroom at night for late work...).
- Use the board for the maths, written plainly (at most 6 words or a short formula), e.g. "ζ(s) = 1 + 1/2^s + 1/3^s + ...", "Re(s) = 1/2", "17,000,000 lines of Lean". Write "zeta" in the narration, never the symbol.
- Pick each scene's music mood from what happens in it.`;

const pickTopic = async (o: {topic?: string; runDir: string}): Promise<LifePitch> => {
	if (o.topic)
		return {question: o.topic, premise: o.topic, bestMoments: [], keywords: o.topic.toLowerCase().split(/\W+/).filter((w) => w.length > 3).slice(0, 6), scores: {hook: 8, comedy: 8, story: 8, visual: 8}};
	const cfg = loadConfig();
	const history = loadHistory();
	const recent = history.slice(-40).map((h) => `- ${h.title}`).join('\n');
	const {pitches} = await askJson({
		name: 'life-contest',
		system: SYSTEM,
		prompt: `Pitch 8 different "What if you woke up with ___?" (or "What if you suddenly could ___?") ideas for a day-at-school episode. Examples of the kind: 1000 IQ; the ability to hear thoughts; being 1 cm tall; every lie you tell coming true; gravity only working on you half the time.\nAvoid anything too close to these past videos:\n${recent || '(none yet)'}\n\nFor each: the question (as the title card says it), the premise in 2 sentences, the 2-5 best moments of the day, keywords, and honest 1-10 scores for hook (would a 13-year-old click?), comedy, story (does the day build to something?) and visual (can stick figures act it out?).`,
		schema: pitchSchema,
	});
	const fresh = pitches.filter((p) => {
		const near = closestPast({title: p.question, keywords: p.keywords}, history);
		if (near && near.score >= cfg.idea.similarityThreshold) {
			log.info(`  skipped (too close to "${near.entry.title}"): ${p.question}`);
			return false;
		}
		return true;
	});
	const ranked = (fresh.length ? fresh : pitches).sort((a, b) => pitchScore(b.scores) - pitchScore(a.scores));
	save(o.runDir, 'life-contest.json', ranked);
	ranked.forEach((p) => log.info(`  ${pitchScore(p.scores).toFixed(2)}  ${p.question}`));
	return ranked[0];
};

const toStoryboard = (w: Written, seed: number, kind: 'day' | 'explainer' = 'day'): LifeStoryboard =>
	lifeStoryboardSchema.parse({format: 'life', meta: {...w.meta, seed}, life: {...w.life, kind}});

/** The script as plain text with times, for the critic. */
export const lifeText = (sb: LifeStoryboard) => {
	const p = planLife(sb);
	const mm = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
	const lines = [`TITLE CARD: ${sb.life.question}`, `[0:00] NARRATOR: ${sb.life.hook}`];
	for (const s of p.scenes) {
		lines.push(`\n== ${[s.scene.when, s.scene.clock, s.scene.title].filter(Boolean).join(' · ')} (${s.scene.setting})`);
		for (const b of s.beats) {
			const x = b.beat;
			const extras = [
				`hero ${x.hero.pose}/${x.hero.face}${x.hero.prop !== 'none' ? ` holding ${x.hero.prop}` : ''}`,
				...x.others.map((o) => `${o.who} ${o.pose}/${o.face}${o.says ? ` says "${o.says}"` : ''}`),
				x.bubble ? `${x.bubble.kind} bubble "${x.bubble.text}"` : '',
				x.board ? `board "${x.board}"` : '',
				x.pop ? `POP "${x.pop}"` : '',
			].filter(Boolean);
			lines.push(`[${mm(b.start)}] NARRATOR: ${x.line}\n        (${extras.join('; ')})`);
		}
	}
	lines.push(`\n[${mm(p.ask.start)}] ASK: ${sb.life.ask}`);
	return `${lines.join('\n')}\n\nTotal: ${p.words} words, about ${mm(p.totalSec)}.`;
};

const writeValid = async (o: {name: string; prompt: string; seed: number; system?: string; kind?: 'day' | 'explainer'}): Promise<{w: Written; sb: LifeStoryboard}> => {
	let prompt = o.prompt;
	for (let attempt = 1; attempt <= 3; attempt++) {
		const w = await askJson({name: attempt === 1 ? o.name : `${o.name}-fix${attempt - 1}`, system: o.system ?? SYSTEM, prompt, schema: writerSchema});
		const sb = toStoryboard(w, o.seed, o.kind);
		const problems = checkLife(sb);
		if (!problems.length || attempt === 3) {
			problems.forEach((p) => log.warn(`Script: ${p}`));
			return {w, sb};
		}
		log.info(`Script problems (${problems.length}), sending back: ${problems.join(' | ')}`);
		prompt = `${o.prompt}\n\nYour previous script:\n${JSON.stringify(w)}\n\nFix these problems and return the complete corrected script:\n${problems.map((p) => `- ${p}`).join('\n')}`;
	}
	throw new Error('unreachable');
};

export type LifeIdea = {pitch: LifePitch; storyboard: LifeStoryboard; critiques: Critique[]};

const factCheckSchema = z.object({
	problems: z.array(z.object({line: z.string().max(400), issue: z.string().max(400), fix: z.string().max(400)})).max(40),
	verdict: z.string().max(600),
});

export const runLifeEngine = async (o: {topic?: string; runDir: string; seed: number; notes?: string; extend?: LifeStoryboard; kind?: 'day' | 'explainer'; facts?: string}): Promise<LifeIdea> => {
	const cfg = loadConfig();
	if (o.kind === 'explainer') return runExplainer({...o, topic: o.topic ?? 'Explainer'});
	log.step('Life: choosing the topic');
	const pitch = await pickTopic(o);
	log.ok(`Topic: ${pitch.question}`);
	const base = `${CATALOG}\n\n${RULES}\n\nTODAY'S EPISODE: ${pitch.question}\n${pitch.premise !== pitch.question ? `Premise: ${pitch.premise}\n` : ''}${pitch.bestMoments.length ? `Moments to include: ${pitch.bestMoments.join(' | ')}\n` : ''}${o.notes ? `\nMUST INCLUDE (the channel owner asked for this): ${o.notes}\n` : ''}${o.extend ? `\nThis is a NEW, LONGER VERSION of an episode viewers loved. Keep its best jokes, running gags and ending where they still fit, and build the new parts around them. The earlier version:\n${lifeText(o.extend)}\n` : ''}\nWrite the whole episode. Title in the form "What If You Woke Up With ___?" (or the matching "What If You Could ___?"), under 70 characters; slug in lowercase-with-dashes; a 1-2 sentence summary.`;
	log.step('Life: writing the script');
	let cur = await writeValid({name: 'life-script', prompt: base, seed: o.seed});
	const critiques: Critique[] = [];
	let best: {w: Written; sb: LifeStoryboard; c: Critique} | undefined;
	const rounds = Math.min(1, cfg.idea.maxRewrites);
	for (let round = 0; ; round++) {
		const c = await askJson({
			name: 'life-critic',
			system: 'You are a tough YouTube script editor for narrated animation aimed at teenagers. You judge whether viewers would watch to the end. Be specific and practical.',
			prompt: `Here is the full episode as it will play (narration with what is drawn on screen):\n\n${lifeText(cur.sb)}\n\nScore it 1-10 for keeping a 13-year-old watching to the end (hook, jokes, escalation, payoff, visual variety). List the boring parts, the best moments, and concrete fixes.`,
			schema: criticSchema,
		});
		critiques.push(c);
		log.info(`Critic score: ${c.score}/10 — ${c.verdict.slice(0, 160)}`);
		if (!best || c.score > best.c.score) best = {...cur, c};
		if (c.score >= cfg.idea.criticThreshold || round >= rounds) break;
		log.step(`Life: rewrite ${round + 1}/${rounds}`);
		cur = await writeValid({
			name: 'life-rewrite',
			seed: o.seed,
			prompt: `${base}\n\nCurrent script:\n${JSON.stringify(best.w)}\n\nThe editor scored it ${best.c.score}/10: ${best.c.verdict}\nBoring parts: ${best.c.boringParts.join(' | ')}\nKeep (the editor loved these): ${best.c.bestMoments.join(' | ')}\nFixes: ${best.c.fixes.join(' | ')}\n\nReturn the complete improved script.`,
		});
	}
	save(o.runDir, 'life-critiques.json', critiques);
	return {pitch, storyboard: best!.sb, critiques};
};

/** An explainer of a real story, written only from a fact sheet, then fact-checked against it. */
const runExplainer = async (o: {topic: string; runDir: string; seed: number; notes?: string; facts?: string}): Promise<LifeIdea> => {
	if (!o.facts) throw new Error('An explainer needs a fact sheet: --facts path/to/facts.md');
	const pitch: LifePitch = {question: o.topic, premise: o.topic, bestMoments: [], keywords: o.topic.toLowerCase().split(/\W+/).filter((w) => w.length > 3).slice(0, 8), scores: {hook: 8, comedy: 6, story: 8, visual: 7}};
	const base = `${CATALOG}\n\n${EXPLAINER_RULES}\n\nTODAY'S EXPLAINER: ${o.topic}\n${o.notes ? `\nThe channel owner asked for: ${o.notes}\n` : ''}\nFACT SHEET (the only source of facts):\n${o.facts}\n\nWrite the whole explainer. An honest, clickable title under 70 characters (no false claims); slug in lowercase-with-dashes; a 1-2 sentence summary; "question" is the title card's question; "thumbnailText" 2-4 big words; no "age".`;
	log.step('Explainer: writing the script');
	let cur = await writeValid({name: 'explainer-script', prompt: base, seed: o.seed, system: EXPLAINER_SYSTEM, kind: 'explainer'});
	const critiques: Critique[] = [];
	const c = await askJson({
		name: 'life-critic',
		system: 'You are a tough YouTube script editor for narrated educational animation. You judge whether a curious teenager would watch to the end and come away understanding. Be specific.',
		prompt: `Here is the full explainer as it will play:\n\n${lifeText(cur.sb)}\n\nScore it 1-10 (hook, clarity of the maths, story, pacing, visual variety). List boring parts, best moments, concrete fixes.`,
		schema: criticSchema,
	});
	critiques.push(c);
	log.info(`Critic score: ${c.score}/10 — ${c.verdict.slice(0, 160)}`);
	// fact-check against the sheet, then fix (twice at most)
	for (let round = 1; round <= 2; round++) {
		const fc = await askJson({
			name: `explainer-factcheck${round}`,
			system: 'You are a meticulous fact-checker. You compare a script with its fact sheet and list every claim that is not supported by the sheet (or by standard school maths), every quote not word for word, every overstatement of the proof\'s status, and every real person drawn as a character.',
			prompt: `FACT SHEET:\n${o.facts}\n\nSCRIPT:\n${lifeText(cur.sb)}\n\nList every problem (the line, the issue, the fix). An empty list means the script is accurate.`,
			schema: factCheckSchema,
		});
		save(o.runDir, `explainer-factcheck${round}.json`, fc);
		log.info(`Fact-check ${round}: ${fc.problems.length} problem(s) — ${fc.verdict.slice(0, 160)}`);
		if (!fc.problems.length) break;
		cur = await writeValid({
			name: `explainer-fix${round}`,
			seed: o.seed,
			system: EXPLAINER_SYSTEM,
			kind: 'explainer',
			prompt: `${base}\n\nCurrent script:\n${JSON.stringify(cur.w)}\n\nThe editor's notes (${c.score}/10): ${c.fixes.join(' | ')}\n\nThe FACT-CHECKER found these problems; fix every one, keep everything else:\n${fc.problems.map((p) => `- "${p.line}": ${p.issue} -> ${p.fix}`).join('\n')}\n\nReturn the complete corrected script.`,
		});
	}
	save(o.runDir, 'life-critiques.json', critiques);
	return {pitch, storyboard: cur.sb, critiques};
};
