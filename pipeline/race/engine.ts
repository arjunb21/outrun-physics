/**
 * The RACE idea engine:
 *   contest of match-ups -> real numbers -> race setup (racers' real laws,
 *   checkpoints, finish) -> the code SIMULATES the race (who leads when, who
 *   wins) -> commentary written against that exact timeline -> critic loop
 *   -> fact-check. The winner is always computed, never written.
 */
import fs from 'node:fs';
import path from 'node:path';
import {z} from 'zod';
import {askJson} from '../llm';
import {loadConfig} from '../util/config';
import {log} from '../util/log';
import BRAND from '../../src/brand.json';
import {journeyMetaSchema, JOURNEY_KINDS} from '../../src/journey/schema';
import {raceSchema, raceStoryboardSchema, racerSchema, raceCheckpointSchema, type RaceStoryboard} from '../../src/race/schema';
import {planRace} from '../../src/race/plan';
import {formatDistance, formatDuration, scaleFact} from '../../src/journey/format';
import {describeTable, evaluateResearch, researchSchema, type CalcTable, type Research} from '../idea/calc';
import {criticSchema, factSchema, judgeSchema, totalScore, type Critique, type FactCheck} from '../idea/schemas';
import {closestPast, loadHistory, similarity, type HistoryEntry} from '../idea/history';
import {resolveRefs} from '../idea/resolve';
import {WORLD_GUIDE, JRULES} from '../journey/prompts';

const score = z.number().min(1).max(10);
const mmss = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;

export const RCHANNEL = `"${BRAND.name}" is a YouTube channel of ~9-minute "What if...?" RACES drawn in code, with no narrator. Two or three impossible premises race to the same real finish line (the top of Everest, the Moon, the Sun, the nearest star...) and the viewer bets on the winner. Each racer obeys a real physics law with a real number (constant acceleration, doubling, constant speed, power-law growth), so the race is honest: slow starters can win, leaders get overtaken. On screen: one lane per racer showing its world, a race ladder of real checkpoints, a real race clock, LEAD CHANGE banners, a photo finish, and short, dry, funny commentary lines. Signature elements: the Quick Bet before the start, REALITY CHECKS (what would really happen, then "${BRAND.catchphrase}" or a twist on it), and THE BIG PICTURE (a to-scale zoom-out with a twist line).`;

export const racePitchSchema = z.object({
	title: z.string().min(10).max(100).describe('e.g. "A 1 g Rocket vs Something That Doubles Every Minute: Who Reaches the Moon First?"'),
	premise: z.string().max(400),
	finish: z.string().max(80),
	racers: z.array(z.object({name: z.string().max(22), who: z.string().max(80), law: z.string().max(120)})).min(2).max(3),
	whyClose: z.string().max(300).describe('Why the lead changes and the winner surprises'),
	keywords: z.array(z.string().max(40)).min(2).max(8),
	scores: z.object({hook: score, escalation: score, science: score, visual: score}),
});
export type RacePitch = z.infer<typeof racePitchSchema>;

const setupSchema = z.object({
	meta: journeyMetaSchema,
	race: z.object({
		kind: z.enum(JOURNEY_KINDS),
		quantityLabel: z.string().max(26),
		startWorld: raceSchema.shape.startWorld,
		finish: raceSchema.shape.finish,
		racers: z.array(racerSchema).min(2).max(3),
		checkpoints: z.array(raceCheckpointSchema).min(6).max(14),
	}),
});
type Setup = z.infer<typeof setupSchema>;

const commentarySchema = z.object({
	captions: raceSchema.shape.captions,
	realityChecks: raceSchema.shape.realityChecks,
	twists: raceSchema.shape.twists,
	hookLine: raceSchema.shape.hookLine,
	endingCaptions: raceSchema.shape.endingCaptions,
	closingLine: raceSchema.shape.closingLine,
	realNotes: raceSchema.shape.realNotes,
	notRealNotes: raceSchema.shape.notRealNotes,
	nextVote: raceSchema.shape.nextVote,
});
type Commentary = z.infer<typeof commentarySchema>;

export type RaceIdea = {pitch: RacePitch; research: Research; table: CalcTable; critiques: Critique[]; factCheck: FactCheck; storyboard: RaceStoryboard};

const targetSec = () => loadConfig().race.targetSeconds;

const assemble = (s: Setup, c: Commentary | null, table: CalcTable): {sb: RaceStoryboard | null; errors: string[]} => {
	const raw = {format: 'race', targetSec: targetSec(), meta: s.meta, race: {...s.race, ...(c ?? {captions: [], realityChecks: [], twists: [], hookLine: 'Who wins?', endingCaptions: ['The end.'], closingLine: 'A race against physics.', realNotes: '-', notRealNotes: '-', nextVote: 'Who should race next? Tell us in the comments.'})}};
	const r = resolveRefs(raw, table);
	const p = raceStoryboardSchema.safeParse(r.value);
	return {sb: p.success ? p.data : null, errors: [...r.errors, ...(p.success ? [] : p.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`))]};
};

/** Problems with the race itself (before any commentary). */
/** Memes the audience already knows; a race built on one is a dead bet. */
export const MEME_RACER = /fold(ed|ing)?\s*paper|paper\s*fold|rice|chess\s*board|penny|grain of sand/i;

export const setupProblems = (sb: RaceStoryboard, pitch?: {racers: {name: string}[]}): string[] => {
	const out: string[] = [];
	const r = sb.race;
	const fx = typeof r.finish.value === 'number' ? r.finish.value : NaN;
	for (const x of r.racers) if (MEME_RACER.test(`${x.name} ${x.who} ${x.lawText}`)) out.push(`Racer "${x.name}" is a famous internet fact (folded paper, rice on a chessboard, the doubling penny...). Remove it; the bet must not be guessable from a meme.`);
	if (Number.isFinite(fx)) {
		for (const x of r.racers) {
			const st = typeof x.law.start === 'number' ? x.law.start : 0;
			if (st > fx * 0.02 && st > 7e6) out.push(`Racer "${x.name}" starts ${Math.round(st / 1000).toLocaleString('en-US')} km along the course. Every racer starts at the start line; a racer whose real motion cannot be described by one of the laws from the start (it slows down, is braked by gravity, falls back) cannot be in this race.`);
		}
	}
	if (pitch && r.racers.length !== pitch.racers.length) out.push(`The pitch has exactly ${pitch.racers.length} racers (${pitch.racers.map((x) => x.name).join(', ')}). Use exactly those; never add, remove or replace a racer.`);
	let prev = 0;
	r.checkpoints.forEach((c, i) => {
		const v = typeof c.value === 'number' ? c.value : NaN;
		if (!(v > prev)) out.push(`Checkpoint ${i + 1} "${c.name}" must be further than the previous one (checkpoints go in increasing order).`);
		if (!(v < fx)) out.push(`Checkpoint ${i + 1} "${c.name}" must be before the finish (${r.finish.name}).`);
		prev = v;
	});
	if (out.length) return out;
	const plan = planRace(sb);
	const leads = plan.leadEvents.length;
	if (leads < 1) out.push(`Nobody ever overtakes: ${r.racers[plan.winner].name} leads from start to finish. Choose laws/parameters so a slow starter overtakes (e.g. a doubling racer vs a constant-speed or constant-acceleration one), ideally with 2 lead changes.`);
	const sorted = [...plan.finishTimes].sort((a, b) => a - b);
	if (sorted[1] / sorted[0] > 1e6) out.push('The winner is millions of times faster than second place; make it closer so the race is exciting.');
	return out;
};

/** The race as text with timestamps, for the critic and fact-checker. */
export const raceText = (sb: RaceStoryboard) => {
	const p = planRace(sb);
	const r = sb.race;
	const L: string[] = [`TITLE: ${sb.meta.title}`, `RACERS: ${r.racers.map((x) => `${x.name} (${x.who}; ${x.lawText})`).join(' | ')}`, `FINISH: ${r.finish.name}`, `WINNER (computed): ${r.racers[p.winner].name} in real time ${formatDuration(p.Tf)}`, ''];
	const ev: {t: number; s: string}[] = [];
	p.events.forEach((e) => ev.push({t: e.t, s: `[${e.id}] ${e.text}${e.kind === 'lead' ? ' — LEAD CHANGE banner' : ''} (race clock ${formatDuration(p.realTime(e.t))})`}));
	p.captions.forEach((c) => ev.push({t: c.start, s: `CAPTION: "${c.text}"`}));
	p.realityChecks.forEach((c) => ev.push({t: c.start, s: `REALITY CHECK: "${c.text}" then "${c.tag}"`}));
	p.twists.forEach((w) => ev.push({t: w.start, s: `THE BIG PICTURE ${w.index}: "${scaleFact(r.kind, Math.max(...p.state(w.start).racers.map((x) => x.x)))}" then the twist: "${w.text || '(missing)'}"`}));
	ev.push({t: 6, s: `QUICK BET: "Who reaches ${r.finish.name} first?" ${r.racers.map((x, i) => `${'ABC'[i]}) ${x.name}`).join('  ')}`});
	ev.push({t: p.raceEnd, s: `PHOTO FINISH: ${r.racers[p.winner].name} wins; others: ${p.state(p.raceEnd).racers.map((x, i) => `${r.racers[i].name} ${formatDistance(x.x).value} ${formatDistance(x.x).unit}`).join(', ')}`});
	ev.sort((a, b) => a.t - b.t).forEach((e) => L.push(`${mmss(e.t)}  ${e.s}`));
	L.push('', `CLOSING: ${r.closingLine}`, `REAL: ${r.realNotes}`, `NOT REAL: ${r.notRealNotes}`);
	return L.join('\n');
};

const commentaryProblems = (sb: RaceStoryboard): string[] => {
	const out: string[] = [];
	const r = sb.race;
	const p = planRace(sb);
	const ids = new Set(p.events.map((e) => e.id));
	r.captions.forEach((c) => {
		if (!ids.has(c.event)) out.push(`Caption "${c.text}" uses unknown event "${c.event}". Use only event ids from the timeline.`);
		if (c.text.trim().split(/\s+/).length > 15) out.push(`Caption "${c.text}" is longer than 14 words.`);
	});
	if (r.realityChecks.length < 3) out.push(`Write 3-5 Reality Checks (you wrote ${r.realityChecks.length}).`);
	if (r.twists.length !== p.twists.length) out.push(`Write exactly ${p.twists.length} Big Picture twist line(s) (at ${p.twists.map((w) => mmss(w.start)).join(' and ')}).`);
	const placed = new Set(p.captions.map((c) => c.text));
	const dropped = [...r.captions.map((c) => c.text), ...r.endingCaptions].filter((t) => !placed.has(t));
	if (dropped.length) out.push(`These captions were dropped because they collide with other captions, a LEAD CHANGE banner, a Reality Check or a Big Picture: ${dropped.map((d) => `"${d}"`).join(', ')}. Move them (offsetSec) or cut them.`);
	const marks = [...p.captions.filter((c) => c.kind === 'line').map((c) => c.start), ...p.leadEvents.map((e) => e.t), ...[...p.realityChecks, ...p.twists].flatMap((w) => [w.start, w.end])].sort((a, b) => a - b);
	let prev = p.storyStart;
	for (const t of [...marks, p.raceEnd]) {
		if (t - prev > 18) out.push(`Nothing is said for ${Math.round(t - prev)} s (${mmss(prev)}-${mmss(t)}). Add commentary on events in that stretch.`);
		prev = Math.max(prev, t);
	}
	return out;
};

const timelineText = (sb: RaceStoryboard) => {
	const p = planRace(sb);
	return p.events.map((e) => `${e.id}  at ${mmss(e.t)} (race clock ${formatDuration(p.realTime(e.t))}): ${e.text}`).join('\n');
};

export const runRaceEngine = async (o: {topic?: string; runDir: string; seed: number; maxTopics?: number; maxRewrites?: number; contestSize?: number; extraHistory?: HistoryEntry[]}): Promise<RaceIdea> => {
	const cfg = loadConfig();
	const history = [...loadHistory(), ...(o.extraHistory ?? [])];
	const maxTopics = o.maxTopics ?? cfg.idea.maxTopics;
	const maxRewrites = o.maxRewrites ?? cfg.idea.maxRewrites;
	const contestSize = o.contestSize ?? cfg.idea.contestSize;
	const save = (name: string, d: unknown) => fs.writeFileSync(path.join(o.runDir, name), JSON.stringify(d, null, 2));
	const contestSystem = `You are the head of development for ${RCHANNEL}\n${JRULES}`;
	// ---- 1. match-ups ----
	let pitches: RacePitch[];
	if (o.topic) {
		const {idea} = await askJson({name: 'pitch-topic', system: contestSystem, prompt: `Pitch this race (polish the title, keep the idea): "${o.topic}". Give racers with real laws and numbers, the finish line, why it is close, keywords and honest scores.`, schema: z.object({idea: racePitchSchema})});
		pitches = [idea];
	} else {
		log.step(`Race contest: generating ${contestSize} match-ups`);
		const {ideas} = await askJson({
			name: 'contest',
			system: contestSystem,
			prompt: `Pitch ${contestSize} different races. Each: 2-3 racers that are each an impossible "what if" premise with a REAL rule and number (accelerates at 1 g forever; doubles in size every minute; walks at 5 km/h but never stops; grows 1 mm then doubles daily...), racing to one real finish line. Every racer must follow ONE of these laws exactly, from the start line to the finish: constant speed; constant acceleration; doubling (in size or distance) at a fixed interval; steady power-law growth. Nothing that slows down, is braked by gravity, coasts, or falls back: the race cannot simulate it honestly. Every race MUST have at least one real lead change (the early leader gets overtaken), and the best have a surprising winner (exponential growth beats raw speed if the finish is far enough; constant speed wins short races). Mix everyday racers (a snail, a bike, a sneeze, hair growth, a balloon) with cosmic ones. Titles like "X vs Y: Who Reaches ___ First?"\n\nNO FAMOUS INTERNET FACTS: never build a race on a fact the audience already knows (folding paper 42 times reaches the Moon, rice on a chessboard, the penny doubled for 30 days, a grain of sand per second...). If a viewer could guess the winner from a meme, the bet is dead. Find match-ups nobody has seen, where the winner genuinely surprises (under 70 characters).\n${history.length ? `Already made (do not repeat):\n${history.map((h) => `- ${h.title}`).join('\n')}\n` : ''}Score each 1-10 on hook, escalation (lead changes, surprise), science and visual.`,
			schema: z.object({ideas: z.array(racePitchSchema).min(10).max(40)}),
		});
		const fresh = ideas.filter((i) => !MEME_RACER.test(`${i.title} ${i.racers.map((x) => `${x.name} ${x.who} ${x.law}`).join(' ')}`)).filter((i) => {
			const near = closestPast(i, history);
			return !(near && near.score >= cfg.idea.similarityThreshold);
		});
		fresh.sort((a, b) => totalScore(b.scores) - totalScore(a.scores));
		const finalists = fresh.slice(0, 8);
		const {verdicts} = await askJson({
			name: 'judge',
			system: `You are a ruthless YouTube strategist judging race pitches for ${RCHANNEL}`,
			prompt: `Finalists:\n\n${finalists.map((f, i) => `${i + 1}. ${f.title}\n   ${f.racers.map((r) => `${r.name}: ${r.law}`).join(' | ')} -> ${f.finish}\n   ${f.whyClose}`).join('\n\n')}\n\nRe-score each 1-10 on hook, escalation, science and visual, harshly, with a one-line reason. Score hook 3 or less if the race rests on a famous internet fact (paper folding to the Moon, rice on a chessboard, the doubling penny) or if a typical viewer would guess the winner.`,
			schema: judgeSchema,
		});
		pitches = finalists
			.map((f, i) => {
				const v = verdicts.find((x) => x.title.trim().toLowerCase() === f.title.trim().toLowerCase()) ?? verdicts[i];
				return {f, s: v ? (totalScore(f.scores) + totalScore(v.scores) * 1.5) / 2.5 : totalScore(f.scores)};
			})
			.sort((a, b) => b.s - a.s)
			.map((x) => x.f);
		save('race-contest.json', {ideas, ranked: pitches.map((p) => p.title)});
		pitches.forEach((p) => log.info(`  ${p.title}`));
	}
	void similarity;
	let fallback: {pitch: RacePitch; r: Research; table: CalcTable; sb: RaceStoryboard; critiques: Critique[]; score: number} | null = null;
	for (const pitch of pitches.slice(0, maxTopics)) {
		try {
			log.step(`Race: ${pitch.title}`);
			// ---- 2. numbers ----
			let r = await askJson({
				name: 'research',
				system: `You are a meticulous science researcher preparing the numbers for a race video. Every input is real and cited. ${JRULES}`,
				prompt: `Race: ${pitch.title}\nRacers: ${pitch.racers.map((x) => `${x.name}: ${x.who}; ${x.law}`).join(' | ')}\nFinish: ${pitch.finish}\n\nPrepare the numbers sheet: the finish distance in metres, each racer's real parameter (acceleration m/s^2, doubling time s, speed m/s...) with a source or a clear "chosen premise" note, 8-14 real checkpoint distances in metres between start and finish, and 25-40 surprising facts for commentary. Keys snake_case.`,
				schema: researchSchema,
			});
			let ev = evaluateResearch(r);
			if (ev.errors.length) {
				r = await askJson({name: 'research-fix', system: 'Fix the numbers sheet.', prompt: `${JSON.stringify(r)}\n\nThese formulas failed:\n${ev.errors.join('\n')}\nReturn the full corrected sheet.`, schema: researchSchema});
				ev = evaluateResearch(r);
			}
			const table = ev.table;
			// ---- 3. setup (laws, checkpoints) until the simulated race is exciting ----
			const setupBase = `Set up the race "${pitch.title}".\nRacers: ${pitch.racers.map((x) => `${x.name}: ${x.who}; ${x.law}`).join(' | ')}\nUse EXACTLY these racers (same number, same premises): never add, remove or replace a racer, and never use folded paper, rice on a chessboard or a doubling penny.\nFinish: ${pitch.finish}\n\n${WORLD_GUIDE}\n\nNumbers you can use ("calc:key" in number fields):\n${describeTable(table)}\n\nWrite meta (title, slug, summary, thumbnailText as a short question, palette, seed 1) and race: kind (up/forward/down), quantityLabel, startWorld, finish {name, value in m}, 2-3 racers (name in caps-ready words, who, law {type accel|double|speed|power, param, exponent?, start?}, lawText with the real number), and 8-12 checkpoints (name, value in m, look, world) in increasing order, all before the finish. The code will simulate the race exactly from the laws.`;
			let setup = await askJson({name: 'setup', system: `You design races for ${RCHANNEL}`, prompt: setupBase, schema: setupSchema});
			let sb = assemble(setup, null, table).sb;
			for (let k = 1; k <= 3; k++) {
				const probs = sb ? setupProblems(sb, pitch) : assemble(setup, null, table).errors;
				if (!probs.length) break;
				log.warn(`Race setup: ${probs.length} problem(s), asking for a fix`);
				setup = await askJson({name: `setup-fix${k}`, system: `You design races for ${RCHANNEL}`, prompt: `${setupBase}\n\nYour previous setup:\n${JSON.stringify(setup)}\n\nThe simulation found:\n${probs.map((x) => `- ${x}`).join('\n')}\nReturn the complete corrected setup.`, schema: setupSchema});
				sb = assemble(setup, null, table).sb;
			}
			if (!sb || setupProblems(sb, pitch).length) throw new Error('Could not get an exciting race setup with the pitched racers (no lead change); trying the next match-up');
			const plan = planRace(sb);
			log.ok(`Simulated: ${sb.race.racers[plan.winner].name} wins after ${formatDuration(plan.Tf)}, ${plan.leadEvents.length} lead change(s)`);
			// ---- 4. commentary against the exact timeline, critic loop ----
			const comBase = `Write the commentary for this race.\n\n${RCHANNEL}\n\nTHE SIMULATED TIMELINE (exact; video time, real race clock):\n${timelineText(sb)}\n\nThe Big Picture zoom-outs happen at ${plan.twists.map((w) => mmss(w.start)).join(' and ')}.\n\nFacts you may use:\n${r.facts.map((f) => `- ${f.fact} (${f.source})`).join('\n')}\n\nWrite:\n- captions: 30-45 lines of commentary, each attached to an event id (or "start") with offsetSec (-10..12), max 14 words, dry, funny, specific, like a deadpan sports commentator who knows physics. React to lead changes, close calls and checkpoints; a line every 8-15 s. Never at the same moment as another line; a LEAD CHANGE banner covers 3 s after each lead change.\n- realityChecks: 3-5, each attached to an event, ONE deadpan sentence with a real number about what would REALLY happen to that racer, and a tag starting "Hypothetically," (first and last exactly "${BRAND.catchphrase}").\n- twists: exactly ${plan.twists.length} one-sentence twists (max 18 words) for the Big Pictures.\n- hookLine (max 8 words), endingCaptions (1-3, calm, land the surprise), closingLine, realNotes (the real numbers), notRealNotes (honest), nextVote (invite viewers to pick the next match-up).\nDo not reveal the winner before the finish.`;
			let com = await askJson({name: 'script', system: `You are the head writer of ${RCHANNEL} ${JRULES}`, prompt: comBase, schema: commentarySchema});
			const fixCommentary = async (c: Commentary, name: string) => {
				let cur = c;
				for (let k = 1; k <= 3; k++) {
					const a = assemble(setup, cur, table);
					const probs = a.sb ? commentaryProblems(a.sb) : a.errors;
					if (!probs.length) break;
					log.warn(`Commentary: ${probs.length} problem(s), sending back (attempt ${k})`);
					cur = await askJson({name: `${name}-fix${k}`, system: `You are the head writer of ${RCHANNEL}`, prompt: `${comBase}\n\nYour previous commentary:\n${JSON.stringify(cur)}\n\nProblems:\n${probs.map((x) => `- ${x}`).join('\n')}\nReturn the complete corrected commentary.`, schema: commentarySchema});
				}
				return cur;
			};
			com = await fixCommentary(com, 'script');
			const critiques: Critique[] = [];
			let best: {com: Commentary; c: Critique} | null = null;
			for (let round = 0; round <= maxRewrites; round++) {
				const full = assemble(setup, com, table).sb!;
				const c = await askJson({name: 'critic', system: 'You are a bored, picky viewer who has seen every what-if video. Honest and specific.', prompt: `Here is a ~9-minute race video (what is on screen, with timestamps):\n\n${raceText(full)}\n\nScore 1-10 for how entertaining it is. Judge the bet, the tension and lead changes, the commentary jokes, the Reality Checks, the Big Picture twists, dead stretches, the finish. List weak lines and concrete fixes.`, schema: criticSchema});
				critiques.push(c);
				log.info(`Critic score: ${c.score}/10 — ${c.verdict.slice(0, 140)}`);
				if (!best || c.score > best.c.score) best = {com, c};
				if (c.score >= cfg.idea.criticThreshold || round === maxRewrites) break;
				log.step(`Rewrite ${round + 1}/${maxRewrites}`);
				com = await askJson({name: `rewrite-${round + 1}`, system: `You are the head writer of ${RCHANNEL}`, prompt: `${comBase}\n\nCurrent commentary:\n${JSON.stringify(best.com)}\n\nCritic (${best.c.score}/10): ${best.c.verdict}\n${best.c.bestMoments.map((b) => `Keep: ${b}`).join('\n')}\n${best.c.boringParts.map((b) => `Weak: ${b}`).join('\n')}\n${best.c.fixes.map((f) => `Fix: ${f}`).join('\n')}\nReturn the complete revised commentary.`, schema: commentarySchema});
				com = await fixCommentary(com, `rewrite-${round + 1}`);
			}
			const finalSb = assemble(setup, best!.com, table).sb!;
			if (best!.c.score < cfg.idea.criticThreshold && (!fallback || best!.c.score > fallback.score)) {
				fallback = {pitch, r, table, sb: finalSb, critiques, score: best!.c.score};
				if (pitches.indexOf(pitch) < Math.min(pitches.length, maxTopics) - 1) {
					log.warn(`Best ${best!.c.score}/10; trying the next match-up`);
					continue;
				}
			}
			const chosen = best!.c.score >= cfg.idea.criticThreshold ? {pitch, r, table, sb: finalSb, critiques} : fallback!;
			return await factCheckRace(chosen, o.runDir);
		} catch (e) {
			if ((e as Error).name === 'LlmAuthError') throw e;
			log.error(`Race "${pitch.title}" failed: ${(e as Error).message}`);
		}
	}
	if (fallback) return factCheckRace(fallback, o.runDir);
	throw new Error('No race made it through the engine');
};

const factCheckRace = async (c: {pitch: RacePitch; r: Research; table: CalcTable; sb: RaceStoryboard; critiques: Critique[]}, runDir: string): Promise<RaceIdea> => {
	const cfg = loadConfig();
	log.step('Fact-checking the race');
	const fc = await askJson({
		name: 'factcheck',
		system: `You are a strict scientific fact-checker. Jokes and impossible premises are fine; wrong facts are not. ${JRULES}`,
		prompt: `Check this race video and its numbers.\n\n${raceText(c.sb)}\n\nNUMBERS SHEET:\n${JSON.stringify(c.r, null, 1)}\n\nCheck every checkpoint distance, racer parameter, factual caption, Reality Check, Big Picture twist and the realNotes. Verdict for each; corrections for shaky/wrong ones (a rewritten line or "remove").`,
		schema: factSchema,
		web: cfg.llm.webFactCheck,
		timeoutMs: 60 * 60_000,
	});
	let sb = c.sb;
	const bad = fc.items.filter((i) => i.verdict !== 'correct');
	log.info(`Fact-check: ${fc.items.length} claims, ${bad.length} shaky/wrong`);
	if (bad.length) {
		const fixed = await askJson({
			name: 'factfix',
			system: 'You fix a race script after a fact-check. Change only what is listed.',
			prompt: `Race JSON:\n${JSON.stringify(sb.race)}\n\nFix every item (rewrite the line or remove it), keep all event ids and everything else unchanged:\n${bad.map((b) => `- (${b.verdict}) ${b.claim}${b.correction ? ` -> ${b.correction}` : ''}`).join('\n')}\nReturn the complete commentary fields.`,
			schema: commentarySchema,
		});
		const next = raceStoryboardSchema.safeParse({...sb, race: {...sb.race, ...fixed}});
		if (next.success) sb = next.data;
	}
	fs.writeFileSync(path.join(runDir, 'race-idea.json'), JSON.stringify({pitch: c.pitch, critiques: c.critiques, fc}, null, 2));
	return {pitch: c.pitch, research: c.r, table: c.table, critiques: c.critiques, factCheck: fc, storyboard: sb};
};
