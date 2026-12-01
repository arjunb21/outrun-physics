/**
 * make-video for the journey format: idea -> frame QA + design review ->
 * soundtrack -> parallel render -> join + mux -> final checks -> thumbnail
 * and upload pack. Nothing is uploaded anywhere.
 */
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {z} from 'zod';
import {journeyStoryboardSchema, type JourneyStoryboard} from '../../src/journey/schema';
import {HOOK_SEC, planOf} from '../../src/journey/plan';
import {runJourneyEngine, journeyProblems, type JourneyIdea} from './engine';
import {buildJourneySoundtrack} from './audio';
import {writeJourneyMetadata, fallbackJourneyMetadata, journeyChapters} from './pack';
import {askJson, LlmAuthError} from '../llm';
import {claudeCliReady} from '../llm/claude-cli';
import {runFrameQa, type QaReport} from '../qa/frames';
import {checkFinalVideo} from '../qa/final';
import {planChunks, renderChunks, concatChunks, muxAudio} from '../render/chunks';
import {stills} from '../render/remotion';
import {writePack} from '../pack/upload-pack';
import {addToHistory} from '../idea/history';
import type {UploadMetadata} from '../idea/metadata';
import {loadConfig} from '../util/config';
import {log} from '../util/log';

export type JourneyRunContext = {
	run: {id: string; dir: string; done: string[]; topic?: string};
	saveState: () => void;
	topic?: string;
	storyboardFile?: string;
	quick: boolean;
	noReview: boolean;
	seed: number;
	t0: number;
	outputFolder: (slug: string) => string;
	today: () => string;
	announce: (o: {ok: boolean; title: string; folder?: string; detail?: string}) => Promise<void>;
	/** Journey series: the plain trip, a Newt episode, or a viewer's question */
	series?: 'journey' | 'character' | 'viewer';
	askedBy?: {name: string; question: string};
	/** LIFE series: extra instructions for the writer, and an earlier script to build on */
	notes?: string;
	extend?: string;
	/** LIFE series: "explainer" and its fact sheet file */
	kind?: 'day' | 'explainer';
	facts?: string;
};

/** ~12 moments: the hook, the sting, and captions spread across the trip. */
export const pickFrames = (sb: JourneyStoryboard, fps: number) => {
	const plan = planOf(sb);
	const picks: {frame: number; sceneId: string; type: string}[] = [
		{frame: Math.round(3 * fps), sceneId: 'hook', type: 'hook'},
		{frame: Math.round((plan.stingStart + 1.6) * fps), sceneId: 'sting', type: 'sting'},
	];
	if (plan.hasBet) {
		picks.push({frame: Math.round((HOOK_SEC + 5.2) * fps), sceneId: 'bet', type: 'bet'});
		picks.push({frame: Math.round((plan.answerStart + 4.5) * fps), sceneId: 'answer', type: 'answer'});
	}
	const rc = plan.realityChecks[Math.floor(plan.realityChecks.length / 2)];
	if (rc) picks.push({frame: Math.round((rc.end - 1.2) * fps), sceneId: `rc${rc.landmark}`, type: 'realityCheck'});
	const lines = plan.captions.filter((c) => c.kind === 'line');
	const n = 10;
	for (let k = 0; k < n; k++) {
		const c = lines[Math.min(lines.length - 1, Math.round((k + 0.5) * (lines.length / n)))];
		if (!c) continue;
		const t = (c.start + c.end) / 2;
		const seg = plan.passTimes.findIndex((p) => p >= t);
		const id = seg < 0 ? 'outro' : `lm${seg + 1}`;
		if (!picks.some((p) => Math.abs(p.frame - t * fps) < fps * 3) && !plan.realityChecks.some((r) => t > r.start - 0.5 && t < r.end + 0.5)) picks.push({frame: Math.round(t * fps), sceneId: id, type: plan.state(t).world});
	}
	return picks;
};

const reviewSchema = z.object({score: z.number().min(1).max(10), notes: z.array(z.string().max(300)).max(15)});

const summaryMd = (o: {sb: JourneyStoryboard; idea?: JourneyIdea; qa: QaReport; review?: z.infer<typeof reviewSchema>; final: ReturnType<typeof checkFinalVideo>; seconds: number; audio: ReturnType<typeof buildJourneySoundtrack>}) => {
	const c = o.idea?.critiques ?? [];
	const fc = o.idea?.factCheck;
	const j = o.sb.journey;
	return `# ${o.sb.meta.title}

${o.sb.meta.summary}

## How it was made
- Format: journey (one continuous trip, ${j.landmarks.length} landmarks: ${j.landmarks.map((l) => l.name).join(' → ')})
- Topic: ${o.idea ? `won the topic contest — ${o.idea.pitch.premise}` : 'storyboard supplied by hand'}
- Critic scores: ${c.length ? c.map((x) => `${x.score}/10`).join(' → ') : 'n/a'}
- Fact-check: ${fc ? `${fc.items.length} claims checked, ${fc.items.filter((i) => i.verdict !== 'correct').length} corrected or removed` : 'n/a'}
- Numbers computed in code: ${o.idea ? Object.keys(o.idea.table).length : 'n/a'}; position, speed and relativity computed by the engine at every frame
- Length: ${Math.floor(o.final.probe.durationSec / 60)} min ${Math.round(o.final.probe.durationSec % 60)} s, ${o.final.probe.width}x${o.final.probe.height} @ ${o.final.probe.fps} fps
- Audio: ${o.final.loudness ? `${o.final.loudness.lufs} LUFS, true peak ${o.final.loudness.truePeakDb} dBTP` : 'n/a'}; ${o.audio.proceduralOnly ? 'procedural sound only (add files to assets/sfx and assets/music for richer sound)' : `uses ${o.audio.filesUsed.length} of your sound files`}
- Visual QA: ${o.qa.issues.filter((i) => i.severity === 'error').length} errors, ${o.qa.issues.filter((i) => i.severity === 'warning').length} warnings${o.review ? `; design review ${o.review.score}/10` : ''}
- Final checks: ${o.final.problems.length === 0 ? 'all passed' : o.final.problems.join('; ')}
- Total time: ${Math.round(o.seconds / 60)} min
${o.review?.notes.length ? `\n## Design review notes\n${o.review.notes.map((n) => `- ${n}`).join('\n')}\n` : ''}${fc && fc.items.some((i) => i.verdict !== 'correct') ? `\n## Fact-check corrections\n${fc.items.filter((i) => i.verdict !== 'correct').map((i) => `- (${i.verdict}) ${i.claim}${i.correction ? ` → ${i.correction}` : ''}`).join('\n')}\n` : ''}`;
};

export const runJourney = async (ctx: JourneyRunContext) => {
	const cfg = loadConfig();
	const {run} = ctx;
	const fps = ctx.quick ? 30 : 60;
	const scale = ctx.quick ? 0.5 : 1;
	const startYear = cfg.journey.startYear;

	// ----- 1. idea -----
	let idea: JourneyIdea | undefined;
	let sb: JourneyStoryboard;
	const sbFile = path.join(run.dir, 'journey.json');
	if (ctx.storyboardFile) {
		sb = journeyStoryboardSchema.parse(JSON.parse(fs.readFileSync(ctx.storyboardFile, 'utf8')));
		const problems = journeyProblems(sb);
		problems.forEach((p) => log.warn(`Storyboard: ${p}`));
	} else if (run.done.includes('idea') && fs.existsSync(sbFile)) {
		sb = journeyStoryboardSchema.parse(JSON.parse(fs.readFileSync(sbFile, 'utf8')));
		if (fs.existsSync(path.join(run.dir, 'idea.json'))) idea = JSON.parse(fs.readFileSync(path.join(run.dir, 'idea.json'), 'utf8'));
		log.info('Reusing the journey from the interrupted run');
	} else {
		const ready = await claudeCliReady();
		if (!ready.ok && (process.env.HYPO_LLM_PROVIDER || cfg.llm.provider) === 'claude-cli') throw new LlmAuthError(`Claude Code (claude -p) is not ready: ${ready.message}`);
		idea = await runJourneyEngine({topic: ctx.topic, runDir: run.dir, seed: ctx.seed, series: ctx.series, askedBy: ctx.askedBy});
		sb = idea.storyboard;
		fs.writeFileSync(path.join(run.dir, 'idea.json'), JSON.stringify(idea, null, 2));
		run.done.push('idea');
	}
	fs.writeFileSync(sbFile, JSON.stringify(sb, null, 2));
	ctx.saveState();
	const plan = planOf(sb);
	const totalFrames = Math.round(plan.totalSec * fps);
	log.ok(`Journey: "${sb.meta.title}" — ${sb.journey.landmarks.length} landmarks, ${(plan.totalSec / 60).toFixed(1)} min`);
	const props = {storyboard: sb, audioSrc: null, hideText: false, audit: false, fps, startYear};

	// ----- 2. frame QA + design review -----
	const qa = await runFrameQa({storyboard: null, outDir: path.join(run.dir, 'qa-1'), fps, frames: pickFrames(sb, fps), composition: {id: 'JourneyVideo', props}});
	log.info(`Frame QA: ${qa.issues.length} issue(s)`);
	qa.issues.forEach((i) => log.info(`  [${i.severity}] ${i.sceneId} ${i.check}: ${i.detail}`));
	let review: z.infer<typeof reviewSchema> | undefined;
	if (!ctx.noReview && !ctx.quick) {
		try {
			log.step('Design review of the QA frames');
			review = await askJson({
				name: 'design-review',
				system: 'You are a senior motion designer reviewing frames of a YouTube video made entirely of code-drawn animation in a calm, minimal first-person "journey" style. You judge readability, composition and polish. You are specific and practical.',
				prompt: `Open and look at the contact sheet ${path.join(run.dir, 'qa-1', 'contact-sheet.png')} (and, if needed, the frames in ${path.join(run.dir, 'qa-1')}).\nAutomatic checks found:\n${qa.issues.map((i) => `- [${i.severity}] ${i.sceneId}: ${i.check}: ${i.detail}`).join('\n') || '(none)'}\n\nScore the overall visual quality 1-10 and list concrete notes (what looks broken, unreadable, empty or cheap).`,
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

	// ----- 3. soundtrack -----
	log.step('Building the soundtrack');
	const wav = path.join(run.dir, 'audio.wav');
	const audio = buildJourneySoundtrack(sb, wav);
	log.ok(`Soundtrack: ${audio.seconds.toFixed(0)} s, ${audio.lufs.toFixed(1)} LUFS, ${audio.cues} cues${audio.proceduralOnly ? ' (procedural only)' : `, ${audio.filesUsed.length} files`}`);

	// ----- 4. render -----
	const chunkDir = path.join(run.dir, `chunks-${fps}`);
	const hash = createHash('sha256').update(JSON.stringify({sb, fps, scale, startYear, v: 'journey-1'})).digest('hex');
	const hashFile = path.join(chunkDir, 'storyboard.hash');
	if (fs.existsSync(hashFile) && fs.readFileSync(hashFile, 'utf8') !== hash) fs.rmSync(chunkDir, {recursive: true, force: true});
	fs.mkdirSync(chunkDir, {recursive: true});
	fs.writeFileSync(hashFile, hash);
	const chunks = planChunks(totalFrames, chunkDir, cfg.render.chunkSeconds * fps);
	log.step(`Rendering ${totalFrames} frames (${(plan.totalSec / 60).toFixed(1)} min at ${fps} fps) in ${chunks.length} chunks with ${cfg.render.workers} workers`);
	const rr = await renderChunks({compositionId: 'JourneyVideo', inputProps: props, chunks, workers: cfg.render.workers, concurrencyPerWorker: cfg.render.concurrencyPerWorker, scale, isProduction: !ctx.quick});
	log.ok(`Rendered at ${(rr.renderedFrames / Math.max(1, rr.seconds)).toFixed(1)} fps`);

	const folder = ctx.outputFolder(sb.meta.slug);
	const silent = path.join(run.dir, 'video-silent.mp4');
	const finalMp4 = path.join(folder, 'video.mp4');
	const assemble = () => {
		concatChunks(chunks, silent);
		muxAudio(silent, wav, finalMp4);
	};
	assemble();

	// ----- 5. final checks -----
	const worldChanges = sb.journey.landmarks
		.map((l, i) => ({l, i}))
		.filter(({l, i}) => i > 0 && l.world !== sb.journey.landmarks[i - 1].world)
		.map(({i}) => ({from: Math.round(plan.passTimes[i - 1] * fps), frames: Math.round(2.6 * fps)}));
	const check = () => checkFinalVideo({file: finalMp4, expectedFrames: totalFrames, fps, qaFrames: qa.frames, workDir: run.dir, targetLufs: cfg.audio.targetLufs, transitions: worldChanges});
	let final = check();
	if (!ctx.quick && final.badFrames.length) {
		const bad = chunks.filter((c) => final.badFrames.some((f) => f >= c.from && f <= c.to));
		log.warn(`Re-rendering ${bad.length} broken chunk(s)`);
		await renderChunks({compositionId: 'JourneyVideo', inputProps: props, chunks: bad, workers: cfg.render.workers, concurrencyPerWorker: cfg.render.concurrencyPerWorker, scale, force: true});
		assemble();
		final = check();
	}
	if (ctx.quick) final.problems = final.problems.filter((p) => !/Resolution|Frame rate/.test(p));
	final.problems.forEach((p) => log.warn(`Final check: ${p}`));
	if (final.problems.length === 0) log.ok(ctx.quick ? 'Final checks passed (quick preview: low resolution on purpose)' : 'Final checks passed: 1920x1080, 60 fps, H.264/AAC, length and loudness OK');

	// ----- 6. thumbnail + pack -----
	log.step('Thumbnail and upload pack');
	const th = await stills({compositionId: 'JourneyThumbnail', inputProps: {storyboard: sb, landmark: null}, frames: [0], outDir: run.dir, prefix: 'thumbnail'});
	fs.copyFileSync(th.files[0], path.join(folder, 'thumbnail.png'));
	let meta: UploadMetadata;
	try {
		meta = await writeJourneyMetadata(sb);
	} catch (e) {
		if (e instanceof LlmAuthError && !idea) meta = fallbackJourneyMetadata(sb);
		else {
			log.warn(`Metadata step failed (${(e as Error).message}); using a simple fallback`);
			meta = fallbackJourneyMetadata(sb);
		}
	}
	writePack({
		folder,
		title: sb.meta.title,
		storyboard: sb,
		chapters: journeyChapters(sb),
		meta,
		summary: summaryMd({sb, idea, qa, review, final, seconds: (Date.now() - ctx.t0) / 1000, audio}),
		after: 'This is an animated hypothetical journey. Written with AI assistance; the distances, speeds and times are calculated from real data and fact-checked.',
	});
	if (!ctx.quick) addToHistory({date: ctx.today(), title: sb.meta.title, slug: sb.meta.slug, keywords: idea?.pitch.keywords ?? [], folder});
	run.done.push('finished');
	ctx.saveState();
	if (final.problems.length === 0) {
		for (const p of [chunkDir, silent, wav, path.join(run.dir, 'final-frames')]) fs.rmSync(p, {recursive: true, force: true});
		log.info('Cleaned up render chunks and temporary audio/video');
	}
	log.ok(`Done in ${Math.round((Date.now() - ctx.t0) / 60000)} min: ${folder}`);
	await ctx.announce({ok: true, title: sb.meta.title, folder, detail: final.ok ? undefined : `Check summary.md: ${final.problems.length} warning(s)`});
};
