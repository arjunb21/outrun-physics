/**
 * npm run make-video [-- --topic "What if the Moon disappeared?"]
 *
 * One command, one finished video:
 *   1. idea engine (topic contest, numbers, script, critic, fact-check, storyboard)
 *   2. soundtrack (procedural + your sound files, -14 LUFS)
 *   3. frame QA + design review (fixes applied before the long render)
 *   4. parallel chunked render at 1920x1080, 60 fps, H.264
 *   5. join + mux audio, final checks (re-renders broken chunks)
 *   6. thumbnail, upload pack, history, notification
 * It never uploads or posts anything.
 *
 * Two formats (config "format", or --format):
 *   journey      (default) one continuous trip where one quantity never stops
 *                growing, past real landmarks, ~9 min (pipeline/journey/run.ts)
 *   documentary  chapters of animated scenes, ~15 min
 *
 * Options:
 *   --topic "..."        use this topic instead of the contest
 *   --format race|life|journey|documentary
 *   --notes "..."         LIFE: things the writer must include
 *   --extend life.json   LIFE: build a new, longer version of an earlier script
 *   --kind explainer --facts facts.md   LIFE: a narrated explainer of a real story, written only from the fact sheet and fact-checked
 *   --storyboard f.json  skip the idea engine and render this storyboard (journey or documentary JSON)
 *   --quick              fast low-res preview (960x540, 30 fps) for testing
 *   --no-review          skip Claude's visual design review
 *   --scheduled          used by the daily schedule: skip if a video was already made today
 *   --resume             continue the most recent unfinished run
 */
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import {createHash} from 'node:crypto';
import {parseArgs} from 'node:util';
import {storyboardSchema, type Storyboard} from '../src/storyboard/schema';
import {buildTimeline} from '../src/storyboard/timeline';
import {runIdeaEngine, type IdeaResult} from './idea/engine';
import {writeMetadata, fallbackMetadata, type UploadMetadata} from './idea/metadata';
import {addToHistory, loadHistory} from './idea/history';
import {LlmAuthError, setTranscriptDir} from './llm';
import {claudeCliReady} from './llm/claude-cli';
import {buildSoundtrack} from './audio/mixer';
import {runFrameQa, type QaReport} from './qa/frames';
import {designReview} from './qa/design-review';
import {checkFinalVideo} from './qa/final';
import {planChunks, renderChunks, concatChunks, muxAudio} from './render/chunks';
import {stills} from './render/remotion';
import {writeUploadPack} from './pack/upload-pack';
import {announce} from './pack/notify';
import {loadConfig} from './util/config';
import {log, startLogFile} from './util/log';
import {OUTPUT_DIR, WORK_DIR, ensureDirs} from './util/paths';
import {advanceRotation, rotationOrder, type SeriesName} from './util/rotation';
import {markUsed, nextQuestion} from './community/questions';

const {values: args} = parseArgs({
	options: {
		topic: {type: 'string'},
		storyboard: {type: 'string'},
		quick: {type: 'boolean', default: false},
		'no-review': {type: 'boolean', default: false},
		scheduled: {type: 'boolean', default: false},
		resume: {type: 'boolean', default: false},
		format: {type: 'string'},
		notes: {type: 'string'},
		extend: {type: 'string'},
		kind: {type: 'string'},
		facts: {type: 'string'},
	},
	allowPositionals: true,
});

const today = () => {
	const d = new Date();
	return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const stamp = () => {
	const d = new Date();
	const p = (n: number) => String(n).padStart(2, '0');
	return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}-${p(d.getHours())}-${p(d.getMinutes())}-${p(d.getSeconds())}`;
};

// ---------- run state (for --resume) ----------
type RunState = {id: string; dir: string; done: string[]; storyboardFile?: string; topic?: string; format?: string; askedBy?: {name: string; question: string}; questionId?: string; fromRotation?: boolean};
const runsDir = path.join(WORK_DIR, 'runs');
const saveState = (s: RunState) => fs.writeFileSync(path.join(s.dir, 'state.json'), JSON.stringify(s, null, 2));
const latestRun = (): RunState | null => {
	if (!fs.existsSync(runsDir)) return null;
	const ids = fs.readdirSync(runsDir).sort().reverse();
	for (const id of ids) {
		const f = path.join(runsDir, id, 'state.json');
		if (fs.existsSync(f)) {
			const s = JSON.parse(fs.readFileSync(f, 'utf8')) as RunState;
			if (!s.done.includes('finished')) return s;
		}
	}
	return null;
};

// ---------- lock ----------
const LOCK = path.join(WORK_DIR, 'make-video.lock');
const takeLock = () => {
	if (fs.existsSync(LOCK)) {
		const pid = Number(fs.readFileSync(LOCK, 'utf8'));
		try {
			process.kill(pid, 0);
			throw new Error(`Another make-video run is in progress (pid ${pid}).`);
		} catch (e) {
			if ((e as NodeJS.ErrnoException).code !== 'ESRCH') throw e;
		}
	}
	fs.writeFileSync(LOCK, String(process.pid));
	const release = () => fs.existsSync(LOCK) && Number(fs.readFileSync(LOCK, 'utf8')) === process.pid && fs.rmSync(LOCK);
	process.on('exit', release);
	process.on('SIGINT', () => process.exit(130));
	process.on('SIGTERM', () => process.exit(143));
};

const freeGb = (dir: string) => {
	const s = fs.statfsSync(dir);
	return (s.bavail * s.bsize) / 1e9;
};

const outputFolder = (slug: string) => {
	let f = path.join(OUTPUT_DIR, `${today()}-${slug}`);
	let i = 2;
	while (fs.existsSync(f) && fs.existsSync(path.join(f, 'video.mp4'))) f = path.join(OUTPUT_DIR, `${today()}-${slug}-${i++}`);
	fs.mkdirSync(f, {recursive: true});
	return f;
};

const summaryMd = (o: {sb: Storyboard; idea?: IdeaResult; qa: QaReport; reviewScore?: number; reviewNotes?: string[]; final: ReturnType<typeof checkFinalVideo>; seconds: number; audio: ReturnType<typeof buildSoundtrack>}) => {
	const c = o.idea?.critiques ?? [];
	const fc = o.idea?.factCheck;
	return `# ${o.sb.meta.title}

${o.sb.meta.summary}

## How it was made
- Topic: ${o.idea ? `won the topic contest — ${o.idea.pitch.premise}` : 'storyboard supplied by hand'}
${o.idea ? `- Twist: ${o.idea.pitch.twist}\n` : ''}- Critic scores: ${c.length ? c.map((x) => `${x.score}/10`).join(' → ') : 'n/a'}
- Fact-check: ${fc ? `${fc.items.length} claims checked, ${fc.items.filter((i) => i.verdict !== 'correct').length} corrected or removed` : 'n/a'}
- Numbers computed in code: ${o.idea ? Object.keys(o.idea.table).length : 'n/a'}
- Scenes: ${o.sb.scenes.length}, chapters: ${o.sb.meta.chapters.length}, palette: ${o.sb.meta.palette.family}, fonts: ${o.sb.meta.fonts}
- Length: ${Math.floor(o.final.probe.durationSec / 60)} min ${Math.round(o.final.probe.durationSec % 60)} s, ${o.final.probe.width}x${o.final.probe.height} @ ${o.final.probe.fps} fps
- Audio: ${o.final.loudness ? `${o.final.loudness.lufs} LUFS, true peak ${o.final.loudness.truePeakDb} dBTP` : 'n/a'}; ${o.audio.proceduralOnly ? 'procedural sound only (add files to assets/sfx and assets/music for richer sound)' : `uses ${o.audio.filesUsed.length} of your sound files`}
- Visual QA: ${o.qa.issues.filter((i) => i.severity === 'error').length} errors, ${o.qa.issues.filter((i) => i.severity === 'warning').length} warnings after fixes${o.reviewScore ? `; design review ${o.reviewScore}/10` : ''}
- Final checks: ${o.final.problems.length === 0 ? 'all passed' : o.final.problems.join('; ')}
- Total time: ${Math.round(o.seconds / 60)} min

${o.reviewNotes?.length ? `## Design review notes\n${o.reviewNotes.map((n) => `- ${n}`).join('\n')}\n` : ''}${fc && fc.items.some((i) => i.verdict !== 'correct') ? `\n## Fact-check corrections\n${fc.items.filter((i) => i.verdict !== 'correct').map((i) => `- (${i.verdict}) ${i.claim}${i.correction ? ` → ${i.correction}` : ''}`).join('\n')}\n` : ''}`;
};

const main = async () => {
	const t0 = Date.now();
	ensureDirs();
	const logFile = startLogFile(`make-video-${stamp()}.log`);
	log.step(`Outrun Physics make-video (log: ${logFile})`);
	takeLock();
	const cfg = loadConfig();

	if (args.scheduled && loadHistory().some((h) => h.date === today())) {
		log.info('A video was already made today; the daily run has nothing to do.');
		return;
	}
	if (freeGb(OUTPUT_DIR) < 15) throw new Error(`Only ${freeGb(OUTPUT_DIR).toFixed(1)} GB free disk space; need at least 15 GB.`);

	// ----- run folder -----
	let state: RunState | null = args.resume ? latestRun() : null;
	if (state) log.info(`Resuming run ${state.id}`);
	else {
		const id = stamp();
		const dir = path.join(runsDir, id);
		fs.mkdirSync(dir, {recursive: true});
		state = {id, dir, done: [], topic: args.topic};
		saveState(state);
	}
	const run = state;
	setTranscriptDir(path.join(run.dir, 'claude'));
	const seed = Number(run.id.replace(/\D/g, '').slice(-6)) || 1;

	// ----- which format -----
	const sbJson = args.storyboard ? JSON.parse(fs.readFileSync(args.storyboard, 'utf8')) : null;
	let format = sbJson ? (sbJson.format === 'race' ? 'race' : sbJson.format === 'life' ? 'life' : sbJson.format === 'journey' ? sbJson.series ?? 'journey' : 'documentary') : (run.format ?? args.format ?? cfg.format);
	let askedBy: {name: string; question: string} | undefined = run.askedBy;
	let questionId: string | undefined = run.questionId;
	const fromRotation = format === 'rotation';
	if (format === 'rotation') {
		// Today's series; a viewer day with an empty questions inbox moves on to the next series
		for (const s of rotationOrder()) {
			if (s === 'viewer' && !args.topic) {
				const q = nextQuestion();
				if (!q) {
					log.info('Viewer episode skipped today: the questions inbox is empty (npm run questions -- add ...)');
					continue;
				}
				askedBy = {name: q.by, question: q.question};
				questionId = q.id;
			}
			format = s;
			break;
		}
	} else if (format === 'viewer' && !askedBy) {
		const q = nextQuestion();
		if (q) {
			askedBy = {name: q.by, question: q.question};
			questionId = q.id;
		} else if (!args.topic) throw new Error('No viewer questions in community/questions.json. Add one with: npm run questions -- add "What if ...?" --by @name');
	}
	run.format = format;
	run.askedBy = askedBy;
	run.questionId = questionId;
	saveState(run);
	log.step(`Series today: ${format}${askedBy ? ` (asked by ${askedBy.name}: ${askedBy.question})` : ''}`);
	const finishSeries = () => {
		if (args.quick) return;
		if (fromRotation || run.fromRotation) advanceRotation(format as SeriesName, today());
		if (questionId) markUsed(questionId, today());
	};
	if (fromRotation) {
		run.fromRotation = true;
		saveState(run);
	}
	if (format === 'race') {
		const {runRace} = await import('./race/run');
		await runRace({run, saveState: () => saveState(run), topic: args.topic ?? run.topic, storyboardFile: args.storyboard, quick: args.quick ?? false, noReview: args['no-review'] ?? false, seed, t0, outputFolder, today, announce});
		finishSeries();
		return;
	}
	if (format === 'life') {
		const {runLife} = await import('./life/run');
		await runLife({run, saveState: () => saveState(run), topic: args.topic ?? run.topic, notes: args.notes, extend: args.extend, kind: args.kind === 'explainer' ? 'explainer' : undefined, facts: args.facts, storyboardFile: args.storyboard, quick: args.quick ?? false, noReview: args['no-review'] ?? false, seed, t0, outputFolder, today, announce});
		finishSeries();
		return;
	}
	if (format === 'journey' || format === 'character' || format === 'viewer') {
		const {runJourney} = await import('./journey/run');
		await runJourney({
			series: format as 'journey' | 'character' | 'viewer',
			askedBy,
			run,
			saveState: () => saveState(run),
			topic: args.topic ?? run.topic,
			storyboardFile: args.storyboard,
			quick: args.quick ?? false,
			noReview: args['no-review'] ?? false,
			seed,
			t0,
			outputFolder,
			today,
			announce,
		});
		finishSeries();
		return;
	}
	const fps = args.quick ? 30 : 60;
	const scale = args.quick ? 0.5 : 1;

	// ----- 1. idea -----
	let idea: IdeaResult | undefined;
	let sb: Storyboard;
	const sbFile = path.join(run.dir, 'storyboard.resolved.json');
	if (args.storyboard) {
		sb = storyboardSchema.parse(JSON.parse(fs.readFileSync(args.storyboard, 'utf8')));
		fs.writeFileSync(sbFile, JSON.stringify(sb, null, 2));
	} else if (run.done.includes('idea') && fs.existsSync(sbFile)) {
		sb = storyboardSchema.parse(JSON.parse(fs.readFileSync(sbFile, 'utf8')));
		if (fs.existsSync(path.join(run.dir, 'idea.json'))) idea = JSON.parse(fs.readFileSync(path.join(run.dir, 'idea.json'), 'utf8'));
		log.info('Reusing the storyboard from the interrupted run');
	} else {
		const ready = await claudeCliReady();
		if (!ready.ok && (process.env.HYPO_LLM_PROVIDER || cfg.llm.provider) === 'claude-cli') throw new LlmAuthError(`Claude Code (claude -p) is not ready: ${ready.message}`);
		idea = await runIdeaEngine({topic: args.topic ?? run.topic, runDir: run.dir, seed});
		sb = idea.resolved;
		fs.writeFileSync(sbFile, JSON.stringify(sb, null, 2));
		fs.writeFileSync(path.join(run.dir, 'storyboard.source.json'), JSON.stringify(idea.storyboard, null, 2));
		fs.writeFileSync(path.join(run.dir, 'idea.json'), JSON.stringify(idea, null, 2));
		run.done.push('idea');
		saveState(run);
	}
	log.ok(`Storyboard: "${sb.meta.title}" — ${sb.scenes.length} scenes, ${(buildTimeline(sb, fps).totalFrames / fps / 60).toFixed(1)} min`);

	// ----- 2. QA + design review (before the long render) -----
	let qa = await runFrameQa({storyboard: sb, outDir: path.join(run.dir, 'qa-1'), fps});
	log.info(`Frame QA: ${qa.issues.length} issue(s)`);
	qa.issues.forEach((i) => log.info(`  [${i.severity}] ${i.sceneId} ${i.check}: ${i.detail}`));
	let reviewScore: number | undefined;
	let reviewNotes: string[] | undefined;
	if (!args['no-review'] && !args.quick) {
		try {
			log.step('Design review of the QA frames');
			const r = await designReview({storyboard: sb, report: qa, qaDir: path.join(run.dir, 'qa-1')});
			reviewScore = r.review.score;
			reviewNotes = r.review.notes;
			log.info(`Design review score ${r.review.score}/10, ${r.applied} fix(es) applied`);
			if (r.applied > 0 || qa.issues.some((i) => i.severity === 'error')) {
				sb = r.storyboard;
				fs.writeFileSync(sbFile, JSON.stringify(sb, null, 2));
				qa = await runFrameQa({storyboard: sb, outDir: path.join(run.dir, 'qa-2'), fps});
				log.info(`Frame QA after fixes: ${qa.issues.length} issue(s)`);
			}
		} catch (e) {
			if (e instanceof LlmAuthError) throw e;
			log.warn(`Design review skipped: ${(e as Error).message}`);
		}
	}

	// ----- 3. soundtrack -----
	log.step('Building the soundtrack');
	const wav = path.join(run.dir, 'audio.wav');
	const audio = buildSoundtrack(sb, wav);
	log.ok(`Soundtrack: ${audio.seconds.toFixed(0)} s, ${audio.lufs.toFixed(1)} LUFS, ${audio.cues} cues${audio.proceduralOnly ? ' (procedural only)' : `, ${audio.filesUsed.length} files`}`);

	// ----- 4. render -----
	const tl = buildTimeline(sb, fps);
	const chunkDir = path.join(run.dir, `chunks-${fps}`);
	const sbHash = createHash('sha256').update(JSON.stringify({sb, fps, scale})).digest('hex');
	const hashFile = path.join(chunkDir, 'storyboard.hash');
	if (fs.existsSync(hashFile) && fs.readFileSync(hashFile, 'utf8') !== sbHash) fs.rmSync(chunkDir, {recursive: true, force: true});
	fs.mkdirSync(chunkDir, {recursive: true});
	fs.writeFileSync(hashFile, sbHash);
	const chunks = planChunks(tl.totalFrames, chunkDir, cfg.render.chunkSeconds * fps);
	log.step(`Rendering ${tl.totalFrames} frames (${(tl.totalFrames / fps / 60).toFixed(1)} min at ${fps} fps) in ${chunks.length} chunks with ${cfg.render.workers} workers`);
	const inputProps = {storyboard: sb, audioSrc: null, hideText: false, audit: false, fps};
	const rr = await renderChunks({compositionId: 'OutrunPhysicsVideo', inputProps, chunks, workers: cfg.render.workers, concurrencyPerWorker: cfg.render.concurrencyPerWorker, scale, isProduction: !args.quick});
	log.ok(`Rendered at ${(rr.renderedFrames / Math.max(1, rr.seconds)).toFixed(1)} fps`);

	const folder = outputFolder(sb.meta.slug);
	const silent = path.join(run.dir, 'video-silent.mp4');
	const finalMp4 = path.join(folder, 'video.mp4');
	const assemble = () => {
		concatChunks(chunks, silent);
		muxAudio(silent, wav, finalMp4);
	};
	assemble();

	// ----- 5. final checks (re-render broken chunks once) -----
	const transitions = tl.items.filter((i) => i.transitionInFrames > 0).map((i) => ({from: i.from, frames: i.transitionInFrames}));
	let final = checkFinalVideo({file: finalMp4, expectedFrames: tl.totalFrames, fps, qaFrames: qa.frames, workDir: run.dir, targetLufs: cfg.audio.targetLufs, transitions});
	if (!args.quick && final.badFrames.length) {
		const bad = chunks.filter((c) => final.badFrames.some((f) => f >= c.from && f <= c.to));
		log.warn(`Re-rendering ${bad.length} broken chunk(s)`);
		await renderChunks({compositionId: 'OutrunPhysicsVideo', inputProps, chunks: bad, workers: cfg.render.workers, concurrencyPerWorker: cfg.render.concurrencyPerWorker, scale, force: true});
		assemble();
		final = checkFinalVideo({file: finalMp4, expectedFrames: tl.totalFrames, fps, qaFrames: qa.frames, workDir: run.dir, targetLufs: cfg.audio.targetLufs, transitions});
	}
	if (args.quick) final.problems = final.problems.filter((p) => !/Resolution|Frame rate/.test(p));
	final.problems.forEach((p) => log.warn(`Final check: ${p}`));
	if (final.problems.length) log.warn('Some final checks did not pass; see summary.md');
	else log.ok(args.quick ? 'Final checks passed (quick preview: low resolution on purpose)' : 'Final checks passed: 1920x1080, 60 fps, H.264/AAC, length and loudness OK');

	// ----- 6. thumbnail + pack -----
	log.step('Thumbnail and upload pack');
	const th = await stills({compositionId: 'Thumbnail', inputProps: {storyboard: sb, sceneId: null, at: 0.62}, frames: [0], outDir: run.dir, prefix: 'thumbnail'});
	fs.copyFileSync(th.files[0], path.join(folder, 'thumbnail.png'));
	let meta: UploadMetadata;
	try {
		meta = idea ? await writeMetadata(sb, idea.research.facts.map((f) => f.fact)) : fallbackMetadata(sb);
	} catch (e) {
		log.warn(`Metadata step failed (${(e as Error).message}); using a simple fallback`);
		meta = fallbackMetadata(sb);
	}
	writeUploadPack({folder, sb, meta, summary: summaryMd({sb, idea, qa, reviewScore, reviewNotes, final, seconds: (Date.now() - t0) / 1000, audio})});
	if (!args.quick) {
		addToHistory({date: today(), title: sb.meta.title, slug: sb.meta.slug, keywords: idea?.pitch.keywords ?? [], folder});
	}
	run.done.push('finished');
	saveState(run);
	// Free disk space: the render chunks, silent video and audio are no longer needed
	// (the storyboard, Claude transcripts and QA frames are kept for reference)
	if (final.problems.length === 0) {
		for (const p of [chunkDir, silent, wav, path.join(run.dir, 'final-frames')]) fs.rmSync(p, {recursive: true, force: true});
		log.info('Cleaned up render chunks and temporary audio/video');
	}
	log.ok(`Done in ${Math.round((Date.now() - t0) / 60000)} min: ${folder}`);
	await announce({ok: true, title: sb.meta.title, folder, detail: final.ok ? undefined : `Check summary.md: ${final.problems.length} warning(s)`});
};

main().catch(async (e) => {
	log.error((e as Error).stack ?? String(e));
	const auth = e instanceof LlmAuthError || (e as Error).name === 'LlmAuthError';
	const msg = auth ? 'Claude needs you to sign in again: run "claude auth login" (or save a token from "claude setup-token" in ~/.config/outrun_physics/claude-token).' : (e as Error).message.split('\n')[0];
	await announce({ok: false, title: msg.slice(0, 120), detail: `See logs in ${path.join(os.homedir(), 'Documents/Claude/Outrun_Physics_yt_channel/logs')}`});
	process.exit(1);
});
