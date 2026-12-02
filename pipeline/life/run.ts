/**
 * make-video for the LIFE series ("What if you woke up with ___?"):
 * writer -> narration (Kokoro) -> frame QA (+ design review) -> soundtrack ->
 * parallel render -> join + mux -> final checks -> thumbnail and upload pack.
 * Nothing is uploaded anywhere.
 */
import fs from 'node:fs';
import path from 'node:path';
import {createHash} from 'node:crypto';
import {z} from 'zod';
import {lifeStoryboardSchema, type LifeStoryboard} from '../../src/life/schema';
import {planLife} from '../../src/life/plan';
import BRAND from '../../src/brand.json';
import {runLifeEngine, type LifeIdea} from './engine';
import {recordNarration} from './voice';
import {buildLifeSoundtrack} from './audio';
import {cleanPlates, renderPlates} from './blender';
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

export const pickLifeFrames = (sb: LifeStoryboard, fps: number) => {
	const p = planLife(sb);
	const picks: {frame: number; sceneId: string; type: string}[] = [{frame: Math.round(p.title.end * 0.7 * fps), sceneId: 'title', type: 'title'}];
	const step = Math.max(1, Math.floor(p.scenes.length / 10));
	for (let i = 0; i < p.scenes.length; i += step) {
		const s = p.scenes[i];
		const b = s.beats.find((x) => x.beat.pop || x.beat.board || x.beat.bubble) ?? s.beats[0];
		picks.push({frame: Math.round((b.start + Math.min(1.6, (b.end - b.start) * 0.6)) * fps), sceneId: s.scene.id, type: s.scene.setting});
	}
	picks.push({frame: Math.round((p.ask.start + 2) * fps), sceneId: 'ask', type: 'ask'});
	return picks;
};

const lifeDescription = (sb: LifeStoryboard, opening: string, hashtags: string[]) =>
	[opening.trim(), /comment/i.test(sb.life.ask) ? sb.life.ask : `${sb.life.ask} Tell me in the comments.`, `${BRAND.name}: ${BRAND.line} ${BRAND.catchphrase}`, hashtags.join(' ')].join('\n\n');

const writeLifeMetadata = async (sb: LifeStoryboard): Promise<UploadMetadata> => {
	const m = await askJson({
		name: 'metadata',
		system: `You write honest, clickable YouTube packaging for "${BRAND.name}". This video is a narrated cartoon: a stickman's day at school after one impossible change.`,
		prompt: `Video: ${sb.meta.title}\nPremise: ${sb.life.question}\nSummary: ${sb.meta.summary}\nScenes: ${sb.life.scenes.map((s) => [s.when, s.clock, s.title].filter(Boolean).join(' ')).join(', ')}\n\nWrite: 3 titles under 70 characters (${sb.life.kind === 'explainer' ? `the first exactly "${sb.meta.title}", then two other honest angles; never claim more than the video says` : '"What If You Woke Up With ___?" style and two other angles'}, no clickbait lies); an opening paragraph (2-3 sentences, second person, intriguing, no spoiler of the ending); 15-25 lowercase tags; 2-4 hashtags.`,
		schema: z.object({titles: z.array(z.string().min(10).max(100)).length(3), opening: z.string().min(60).max(700), tags: z.array(z.string().min(2).max(40)).min(10).max(30), hashtags: z.array(z.string().regex(/^#[A-Za-z0-9]+$/)).min(2).max(4)}),
	});
	return {titles: m.titles, description: lifeDescription(sb, m.opening, m.hashtags), tags: m.tags};
};

export const runLife = async (ctx: JourneyRunContext) => {
	const cfg = loadConfig();
	const {run} = ctx;
	const fps = ctx.quick ? 30 : 60;
	const scale = ctx.quick ? 0.5 : 1;
	let idea: LifeIdea | undefined;
	let sb: LifeStoryboard;
	const sbFile = path.join(run.dir, 'life.json');
	if (ctx.storyboardFile) {
		sb = lifeStoryboardSchema.parse(JSON.parse(fs.readFileSync(ctx.storyboardFile, 'utf8')));
	} else if (run.done.includes('idea') && fs.existsSync(sbFile)) {
		sb = lifeStoryboardSchema.parse(JSON.parse(fs.readFileSync(sbFile, 'utf8')));
		log.info('Reusing the script from the interrupted run');
	} else {
		const ready = await claudeCliReady();
		if (!ready.ok && (process.env.HYPO_LLM_PROVIDER || cfg.llm.provider) === 'claude-cli') throw new LlmAuthError(`Claude Code (claude -p) is not ready: ${ready.message}`);
		const extend = ctx.extend ? lifeStoryboardSchema.parse(JSON.parse(fs.readFileSync(ctx.extend, 'utf8'))) : undefined;
		idea = await runLifeEngine({topic: ctx.topic, runDir: run.dir, seed: ctx.seed, notes: ctx.notes, extend, kind: ctx.kind, facts: ctx.facts ? fs.readFileSync(ctx.facts, 'utf8') : undefined});
		sb = idea.storyboard;
		run.done.push('idea');
	}
	fs.writeFileSync(sbFile, JSON.stringify(sb, null, 2));
	ctx.saveState();

	log.step('Recording the narration');
	const voiceDir = path.join(run.dir, 'voice');
	sb = recordNarration(sb, voiceDir);
	fs.writeFileSync(sbFile, JSON.stringify(sb, null, 2));
	const plan = planLife(sb);
	const totalFrames = Math.round(plan.totalSec * fps);
	log.ok(`Life: "${sb.meta.title}" — ${plan.scenes.length} scenes, ${plan.words} words, ${(plan.totalSec / 60).toFixed(1)} min`);
	if (plan.totalSec < 480) log.warn(`The episode is ${(plan.totalSec / 60).toFixed(1)} min: under 8 minutes, so YouTube won't allow mid-roll ads`);
	let plates: Record<string, string> | undefined;
	if (cfg.life.blender) {
		log.step('Blender: rendering the 3D rooms');
		try {
			plates = renderPlates(sb, run.id);
		} catch (e) {
			log.warn(`Blender failed (${(e as Error).message.split('\n')[0]}); drawing the rooms in 2D instead`);
		}
	}
	const props = {storyboard: sb, audioSrc: null, hideText: false, audit: false, fps, plates};

	const qa = await runFrameQa({storyboard: null, outDir: path.join(run.dir, 'qa-1'), fps, frames: pickLifeFrames(sb, fps), composition: {id: 'LifeVideo', props}});
	log.info(`Frame QA: ${qa.issues.length} issue(s)`);
	qa.issues.forEach((i) => log.info(`  [${i.severity}] ${i.sceneId} ${i.check}: ${i.detail}`));
	let review: z.infer<typeof reviewSchema> | undefined;
	if (!ctx.noReview && !ctx.quick) {
		try {
			review = await askJson({
				name: 'design-review',
				system: 'You are a senior motion designer reviewing frames of a code-drawn cartoon video (stick figures, flat places). Specific and practical.',
				prompt: `Open the contact sheet ${path.join(run.dir, 'qa-1', 'contact-sheet.png')}. Automatic checks found:\n${qa.issues.map((i) => `- ${i.sceneId}: ${i.check}: ${i.detail}`).join('\n') || '(none)'}\nScore the visual quality 1-10 and list concrete notes (overlaps, unreadable text, empty or confusing frames).`,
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
	const audio = buildLifeSoundtrack(sb, voiceDir, wav);
	log.ok(`Soundtrack: ${audio.seconds.toFixed(0)} s, ${audio.lufs.toFixed(1)} LUFS, ${audio.cues} cues, ${audio.music ? 'light mood music' : 'no music'}`);

	const chunkDir = path.join(run.dir, `chunks-${fps}`);
	const hash = createHash('sha256').update(JSON.stringify({sb, fps, scale, v: 'life-2', plates})).digest('hex');
	const hashFile = path.join(chunkDir, 'storyboard.hash');
	if (fs.existsSync(hashFile) && fs.readFileSync(hashFile, 'utf8') !== hash) fs.rmSync(chunkDir, {recursive: true, force: true});
	fs.mkdirSync(chunkDir, {recursive: true});
	fs.writeFileSync(hashFile, hash);
	const chunks = planChunks(totalFrames, chunkDir, cfg.render.chunkSeconds * fps);
	log.step(`Rendering ${totalFrames} frames (${(plan.totalSec / 60).toFixed(1)} min at ${fps} fps) in ${chunks.length} chunks with ${cfg.render.workers} workers`);
	const rr = await renderChunks({compositionId: 'LifeVideo', inputProps: props, chunks, workers: cfg.render.workers, concurrencyPerWorker: cfg.render.concurrencyPerWorker, scale, isProduction: !ctx.quick});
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
		await renderChunks({compositionId: 'LifeVideo', inputProps: props, chunks: bad, workers: cfg.render.workers, concurrencyPerWorker: cfg.render.concurrencyPerWorker, scale, force: true});
		assemble();
		final = check();
	}
	if (!ctx.quick && plan.totalSec < 480) final.problems.push(`Under 8 minutes (${(plan.totalSec / 60).toFixed(1)} min): no mid-roll ads`);
	if (ctx.quick) final.problems = final.problems.filter((p) => !/Resolution|Frame rate/.test(p));
	final.problems.forEach((p) => log.warn(`Final check: ${p}`));
	if (final.problems.length === 0) log.ok('Final checks passed');

	log.step('Thumbnail and upload pack');
	const th = await stills({compositionId: 'LifeThumbnail', inputProps: {storyboard: sb, plates}, frames: [0], outDir: run.dir, prefix: 'thumbnail'});
	fs.copyFileSync(th.files[0], path.join(folder, 'thumbnail.png'));
	let meta: UploadMetadata;
	try {
		meta = await writeLifeMetadata(sb);
	} catch (e) {
		log.warn(`Metadata step failed (${(e as Error).message}); using a simple fallback`);
		meta = {titles: [sb.meta.title, sb.meta.title, sb.meta.title], description: lifeDescription(sb, sb.meta.summary, ['#whatif', '#animation']), tags: ['what if', 'animation', 'stickman', 'story', 'school']};
	}
	// an explainer lists the sources its fact sheet was read from (not the ones marked "not read")
	if (ctx.facts) {
		const urls = fs.readFileSync(ctx.facts, 'utf8').split('\n').filter((l) => /https?:\/\//.test(l) && !/not read/i.test(l)).map((l) => l.replace(/^[-*]\s*/, '').trim());
		if (urls.length) meta.description += `\n\nSources:\n${urls.join('\n')}`;
	}
	const c = idea?.critiques ?? [];
	writePack({
		folder,
		title: sb.meta.title,
		storyboard: sb,
		chapters: mergeChapters(plan.chapters, plan.totalSec),
		meta,
		summary: `# ${sb.meta.title}\n\n${sb.meta.summary}\n\n## How it was made\n- Format: LIFE (a narrated stickman day: ${sb.life.question})\n- Topic: ${idea ? idea.pitch.premise : 'script supplied by hand'}\n- Critic scores: ${c.length ? c.map((x) => `${x.score}/10`).join(' → ') : 'n/a'}\n- Narration: ${plan.words} words, read by the Kokoro voice (${cfg.life.voice}, speed ${cfg.life.speed})\n- Visual QA: ${qa.issues.length} issue(s)${review ? `; design review ${review.score}/10` : ''}\n- Final checks: ${final.problems.length ? final.problems.join('; ') : 'all passed'}\n- Audio: ${final.loudness ? `${final.loudness.lufs} LUFS` : 'n/a'}, ${cfg.life.music ? 'light mood music' : 'no music'}\n`,
		after: sb.life.kind === 'explainer' ? 'An animated explainer. Written with AI assistance (Claude) from the sources above and narrated by a computer voice; every drawing is made in code. Real people are named, never drawn.' : 'An animated what-if story. Written with AI assistance and narrated by a computer voice; every drawing is made in code.',
	});
	if (!ctx.quick) addToHistory({date: ctx.today(), title: sb.meta.title, slug: sb.meta.slug, keywords: idea?.pitch.keywords ?? sb.life.question.toLowerCase().split(/\W+/).filter((w) => w.length > 3), folder});
	run.done.push('finished');
	ctx.saveState();
	if (final.problems.length === 0) {
		for (const p of [chunkDir, silent, wav, path.join(run.dir, 'final-frames')]) fs.rmSync(p, {recursive: true, force: true});
		cleanPlates(run.id);
	}
	log.ok(`Done in ${Math.round((Date.now() - ctx.t0) / 60000)} min: ${folder}`);
	await ctx.announce({ok: true, title: sb.meta.title, folder, detail: final.ok ? undefined : `Check summary.md: ${final.problems.length} warning(s)`});
};
