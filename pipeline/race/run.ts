/**
 * make-video for the RACE format: race engine -> frame QA + design review ->
 * soundtrack -> parallel render -> join + mux -> final checks -> thumbnail
 * and upload pack. Nothing is uploaded anywhere.
 */
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {z} from 'zod';
import {raceStoryboardSchema, type RaceStoryboard} from '../../src/race/schema';
import {planRace} from '../../src/race/plan';
import {HOOK_SEC} from '../../src/journey/plan';
import {formatDuration} from '../../src/journey/format';
import BRAND from '../../src/brand.json';
import {runRaceEngine, setupProblems, type RaceIdea} from './engine';
import {buildRaceSoundtrack} from './audio';
import {askJson, LlmAuthError} from '../llm';
import {claudeCliReady} from '../llm/claude-cli';
import {runFrameQa} from '../qa/frames';
import {checkFinalVideo} from '../qa/final';
import {planChunks, renderChunks, concatChunks, muxAudio} from '../render/chunks';
import {stills} from '../render/remotion';
import {mergeChapters, writePack} from '../pack/upload-pack';
import {addToHistory} from '../idea/history';
import type {UploadMetadata} from '../idea/metadata';
import type {JourneyRunContext} from '../journey/run';
import {loadConfig} from '../util/config';
import {log} from '../util/log';

const reviewSchema = z.object({score: z.number().min(1).max(10), notes: z.array(z.string().max(300)).max(15)});

export const pickRaceFrames = (sb: RaceStoryboard, fps: number) => {
	const p = planRace(sb);
	const picks: {frame: number; sceneId: string; type: string}[] = [
		{frame: Math.round(3 * fps), sceneId: 'hook', type: 'hook'},
		{frame: Math.round((HOOK_SEC + 5.2) * fps), sceneId: 'bet', type: 'bet'},
	];
	for (const e of p.leadEvents.slice(0, 2)) picks.push({frame: Math.round((e.t + 1.6) * fps), sceneId: `${e.id}-lead`, type: 'lead'});
	if (p.realityChecks[0]) picks.push({frame: Math.round((p.realityChecks[0].end - 1.2) * fps), sceneId: 'rc', type: 'realityCheck'});
	if (p.twists[0]) picks.push({frame: Math.round((p.twists[0].start + 5) * fps), sceneId: 'twist', type: 'bigPicture'});
	const lines = p.captions.filter((c) => c.kind === 'line');
	for (let k = 0; k < 6 && lines.length; k++) {
		const c = lines[Math.min(lines.length - 1, Math.round((k + 0.5) * (lines.length / 6)))];
		const t = (c.start + c.end) / 2;
		if (!picks.some((x) => Math.abs(x.frame - t * fps) < fps * 4)) picks.push({frame: Math.round(t * fps), sceneId: `cap${k}`, type: 'race'});
	}
	picks.push({frame: Math.round((p.raceEnd + 6) * fps), sceneId: 'finish', type: 'photoFinish'});
	picks.push({frame: Math.round((p.answerStart + 4.5) * fps), sceneId: 'answer', type: 'answer'});
	return picks;
};

const raceChapters = (sb: RaceStoryboard) => {
	const p = planRace(sb);
	const rows = p.chapters.map((c) => ({t: c.t, label: c.title}));
	return mergeChapters(rows, p.totalSec);
};

const raceDescription = (sb: RaceStoryboard, opening: string, hashtags: string[]) => {
	const r = sb.race;
	return [
		`QUICK BET before you watch: Who reaches ${r.finish.name} first?\n${r.racers.map((x, i) => `${'ABC'[i]}) ${x.name}: ${x.lawText}`).join('\n')}\nLock in your guess in the comments. The answer is at the very end.`,
		opening.trim(),
		`The numbers are real: ${r.realNotes.trim()}`,
		`Some of it is not real: ${r.notRealNotes.trim()}`,
		r.closingLine.trim(),
		`NEXT RACE: ${r.nextVote.trim()}`,
		`${BRAND.name}: ${BRAND.line} ${BRAND.catchphrase}`,
		hashtags.join(' '),
	].join('\n\n');
};

const writeRaceMetadata = async (sb: RaceStoryboard): Promise<UploadMetadata> => {
	const r = sb.race;
	const m = await askJson({
		name: 'metadata',
		system: `You write honest, clickable YouTube packaging for "${BRAND.name}", a channel of physics-accurate what-if races.`,
		prompt: `Race: ${sb.meta.title}\nRacers: ${r.racers.map((x) => `${x.name} (${x.lawText})`).join(' vs ')}\nFinish: ${r.finish.name}\n\nWrite: 3 titles under 70 characters ("X vs Y: Who Reaches ___ First?" style and two other angles; never reveal the winner); an opening paragraph (2-3 sentences, second person, intriguing, no spoiler); 15-25 lowercase tags; 2-4 hashtags.`,
		schema: z.object({titles: z.array(z.string().min(10).max(100)).length(3), opening: z.string().min(60).max(700), tags: z.array(z.string().min(2).max(40)).min(10).max(30), hashtags: z.array(z.string().regex(/^#[A-Za-z0-9]+$/)).min(2).max(4)}),
	});
	return {titles: m.titles, description: raceDescription(sb, m.opening, m.hashtags), tags: m.tags};
};

export const runRace = async (ctx: JourneyRunContext) => {
	const cfg = loadConfig();
	const {run} = ctx;
	const fps = ctx.quick ? 30 : 60;
	const scale = ctx.quick ? 0.5 : 1;
	let idea: RaceIdea | undefined;
	let sb: RaceStoryboard;
	const sbFile = path.join(run.dir, 'race.json');
	if (ctx.storyboardFile) {
		sb = raceStoryboardSchema.parse(JSON.parse(fs.readFileSync(ctx.storyboardFile, 'utf8')));
		setupProblems(sb).forEach((p) => log.warn(`Race: ${p}`));
	} else if (run.done.includes('idea') && fs.existsSync(sbFile)) {
		sb = raceStoryboardSchema.parse(JSON.parse(fs.readFileSync(sbFile, 'utf8')));
		log.info('Reusing the race from the interrupted run');
	} else {
		const ready = await claudeCliReady();
		if (!ready.ok && (process.env.HYPO_LLM_PROVIDER || cfg.llm.provider) === 'claude-cli') throw new LlmAuthError(`Claude Code (claude -p) is not ready: ${ready.message}`);
		idea = await runRaceEngine({topic: ctx.topic, runDir: run.dir, seed: ctx.seed});
		sb = idea.storyboard;
		run.done.push('idea');
	}
	fs.writeFileSync(sbFile, JSON.stringify(sb, null, 2));
	ctx.saveState();
	const plan = planRace(sb);
	const totalFrames = Math.round(plan.totalSec * fps);
	log.ok(`Race: "${sb.meta.title}" — ${sb.race.racers.map((r) => r.name).join(' vs ')}; ${sb.race.racers[plan.winner].name} wins after ${formatDuration(plan.Tf)}`);
	const props = {storyboard: sb, audioSrc: null, hideText: false, audit: false, fps, startYear: cfg.journey.startYear};

	const qa = await runFrameQa({storyboard: null, outDir: path.join(run.dir, 'qa-1'), fps, frames: pickRaceFrames(sb, fps), composition: {id: 'RaceVideo', props}});
	log.info(`Frame QA: ${qa.issues.length} issue(s)`);
	qa.issues.forEach((i) => log.info(`  [${i.severity}] ${i.sceneId} ${i.check}: ${i.detail}`));
	let review: z.infer<typeof reviewSchema> | undefined;
	if (!ctx.noReview && !ctx.quick) {
		try {
			review = await askJson({
				name: 'design-review',
				system: 'You are a senior motion designer reviewing frames of a code-animated race video. Specific and practical.',
				prompt: `Open the contact sheet ${path.join(run.dir, 'qa-1', 'contact-sheet.png')}. Automatic checks found:\n${qa.issues.map((i) => `- ${i.sceneId}: ${i.check}: ${i.detail}`).join('\n') || '(none)'}\nScore the visual quality 1-10 and list concrete notes.`,
				schema: reviewSchema,
				files: [path.join(run.dir, 'qa-1')],
			});
			log.info(`Design review score ${review.score}/10`);
			review.notes.forEach((n) => log.info(`  - ${n}`));
		} catch (e) {
			if (e instanceof LlmAuthError) throw e;
			log.warn(`Design review skipped: ${(e as Error).message}`);
		}
	}

	log.step('Building the soundtrack');
	const wav = path.join(run.dir, 'audio.wav');
	const audio = buildRaceSoundtrack(sb, wav);
	log.ok(`Soundtrack: ${audio.seconds.toFixed(0)} s, ${audio.lufs.toFixed(1)} LUFS, ${audio.cues} cues`);

	const chunkDir = path.join(run.dir, `chunks-${fps}`);
	const hash = createHash('sha256').update(JSON.stringify({sb, fps, scale, v: 'race-1'})).digest('hex');
	const hashFile = path.join(chunkDir, 'storyboard.hash');
	if (fs.existsSync(hashFile) && fs.readFileSync(hashFile, 'utf8') !== hash) fs.rmSync(chunkDir, {recursive: true, force: true});
	fs.mkdirSync(chunkDir, {recursive: true});
	fs.writeFileSync(hashFile, hash);
	const chunks = planChunks(totalFrames, chunkDir, cfg.render.chunkSeconds * fps);
	log.step(`Rendering ${totalFrames} frames (${(plan.totalSec / 60).toFixed(1)} min at ${fps} fps) in ${chunks.length} chunks with ${cfg.render.workers} workers`);
	const rr = await renderChunks({compositionId: 'RaceVideo', inputProps: props, chunks, workers: cfg.render.workers, concurrencyPerWorker: cfg.render.concurrencyPerWorker, scale, isProduction: !ctx.quick});
	log.ok(`Rendered at ${(rr.renderedFrames / Math.max(1, rr.seconds)).toFixed(1)} fps`);

	const folder = ctx.outputFolder(sb.meta.slug);
	const silent = path.join(run.dir, 'video-silent.mp4');
	const finalMp4 = path.join(folder, 'video.mp4');
	const assemble = () => {
		concatChunks(chunks, silent);
		muxAudio(silent, wav, finalMp4);
	};
	assemble();
	const check = () => checkFinalVideo({file: finalMp4, expectedFrames: totalFrames, fps, qaFrames: qa.frames, workDir: run.dir, targetLufs: cfg.audio.targetLufs, transitions: []});
	let final = check();
	if (!ctx.quick && final.badFrames.length) {
		const bad = chunks.filter((c) => final.badFrames.some((f) => f >= c.from && f <= c.to));
		log.warn(`Re-rendering ${bad.length} broken chunk(s)`);
		await renderChunks({compositionId: 'RaceVideo', inputProps: props, chunks: bad, workers: cfg.render.workers, concurrencyPerWorker: cfg.render.concurrencyPerWorker, scale, force: true});
		assemble();
		final = check();
	}
	if (ctx.quick) final.problems = final.problems.filter((p) => !/Resolution|Frame rate/.test(p));
	final.problems.forEach((p) => log.warn(`Final check: ${p}`));
	if (final.problems.length === 0) log.ok('Final checks passed');

	log.step('Thumbnail and upload pack');
	const th = await stills({compositionId: 'RaceThumbnail', inputProps: {storyboard: sb}, frames: [0], outDir: run.dir, prefix: 'thumbnail'});
	fs.copyFileSync(th.files[0], path.join(folder, 'thumbnail.png'));
	let meta: UploadMetadata;
	try {
		meta = await writeRaceMetadata(sb);
	} catch (e) {
		log.warn(`Metadata step failed (${(e as Error).message}); using a simple fallback`);
		meta = {titles: [sb.meta.title, sb.meta.title, sb.meta.title], description: raceDescription(sb, sb.meta.summary, ['#whatif', '#science']), tags: ['what if', 'race', 'physics', 'science', 'versus']};
	}
	const c = idea?.critiques ?? [];
	writePack({
		folder,
		title: sb.meta.title,
		storyboard: sb,
		chapters: raceChapters(sb),
		meta,
		summary: `# ${sb.meta.title}\n\n${sb.meta.summary}\n\n## How it was made\n- Format: RACE (${sb.race.racers.map((r) => `${r.name}: ${r.lawText}`).join(' | ')})\n- Winner (computed by the simulation): ${sb.race.racers[plan.winner].name} after ${formatDuration(plan.Tf)}; ${plan.leadEvents.length} lead change(s)\n- Critic scores: ${c.length ? c.map((x) => `${x.score}/10`).join(' → ') : 'n/a'}\n- Fact-check: ${idea ? `${idea.factCheck.items.length} claims checked` : 'n/a'}\n- Visual QA: ${qa.issues.length} issue(s)${review ? `; design review ${review.score}/10` : ''}\n- Final checks: ${final.problems.length ? final.problems.join('; ') : 'all passed'}\n- Audio: ${final.loudness ? `${final.loudness.lufs} LUFS` : 'n/a'}\n`,
		after: 'This is an animated hypothetical race. Written with AI assistance; every racer follows a real physics law, and the race is simulated exactly.',
	});
	// Shorts are made by the separate Shorts agent (pipeline/make-shorts.ts), which cuts this race down when it finishes.
	if (!ctx.quick) addToHistory({date: ctx.today(), title: sb.meta.title, slug: sb.meta.slug, keywords: idea?.pitch.keywords ?? [], folder});
	run.done.push('finished');
	ctx.saveState();
	if (final.problems.length === 0) for (const p of [chunkDir, silent, wav, path.join(run.dir, 'final-frames')]) fs.rmSync(p, {recursive: true, force: true});
	log.ok(`Done in ${Math.round((Date.now() - ctx.t0) / 60000)} min: ${folder}`);
	await ctx.announce({ok: true, title: sb.meta.title, folder, detail: final.ok ? (cfg.shorts.enabled ? 'The Shorts agent will cut it into Shorts next.' : undefined) : `Check summary.md: ${final.problems.length} warning(s)`});
};
