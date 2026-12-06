/**
 * npx tsx scripts/render-pov-short.ts <spec.json> <outDir> [--stills]
 *
 * Renders ANY PovSpec (src/shorts/spec.ts) into a finished vertical Short, with
 * no per-video code:
 *  1. validates the spec (povSpecSchema);
 *  2. voices each line with Kokoro (`say ?? text`, the line's `speed`, the
 *     channel's voice), timeline LEAD 0.25 s, GAP 0.15 s, HOLD 1.6 s;
 *  3. renders every scene shot with blender/pov_catalog.py, split across two
 *     Blender processes running side by side, and encodes each to
 *     public/povspec/<slug>/<id>-<hash>.mp4;
 *  4. soundtrack: voice + a calm played band (pipeline/audio/band.ts) following each line's `mood`
 *     (default curious) + `sfx` whoosh/tick cues + taps for phone messages,
 *     normalised and mastered;
 *  5. renders src/shorts/PovSpecShort.tsx in chunks, muxes, writes
 *     <outDir>/<slug>.mp4 and prints its absolute path as the LAST line.
 * --stills renders one still per line instead (Blender preview frames) and prints their paths.
 *
 * Work dir: .work.nosync/povspec-<slug>/. Voice and shots are cached: a shot's
 * file name holds a hash of its spec, its length and the Blender script, so a
 * re-run only redoes what changed.
 */
import {spawn, execFileSync} from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {povSpecSchema, type PovSpec} from '../src/shorts/spec';
import type {PovSpecShortProps, PovTimedLine} from '../src/shorts/PovSpecShort';
import type {Mood} from '../src/life/schema';
import {kokoroPython} from '../pipeline/life/voice';
import {bandScore} from '../pipeline/audio/band';
import {findBlender} from '../pipeline/life/blender';
import {SR, addInto, stereo} from '../pipeline/audio/dsp';
import {decodeAudio, writeWav} from '../pipeline/audio/wav';
import {normalize} from '../pipeline/audio/loudness';
import {masterLoudness} from '../pipeline/audio/master';
import {cue} from '../pipeline/audio/synth';
import {planChunks, renderChunks, concatChunks, muxAudio} from '../pipeline/render/chunks';
import {stills} from '../pipeline/render/remotion';
import {ffmpeg, ffprobeJson} from '../pipeline/util/ffmpeg';
import {loadConfig} from '../pipeline/util/config';
import {ROOT, WORK_DIR} from '../pipeline/util/paths';

const FPS = 30;
const LEAD = 0.25;
const GAP = 0.15;
const HOLD = 1.6;
const XFADE = 7; // frames a line stays under the next one while it fades in (as in PovSpecShort.tsx)
const SCRIPT = path.join(ROOT, 'blender', 'pov_catalog.py');

const err = (...a: unknown[]) => console.error(...a);
const hash = (s: string, n = 10) => crypto.createHash('sha1').update(s).digest('hex').slice(0, n);

/** Same as phoneTimes in src/shorts/PovSpecShort.tsx: seconds into the line at which each message pops in. */
const phoneTimes = (msgs: {text: string}[], dur: number): number[] => {
	const w = msgs.map((m) => 8 + m.text.length);
	const sum = w.reduce((a, b) => a + b, 0);
	let acc = 0;
	return msgs.map((_, i) => {
		const t = 0.15 + (acc / sum) * Math.max(0.4, dur * 0.8 - 0.15);
		acc += w[i];
		return t;
	});
};

type ShotJob = {id: string; line: string; frames: number; shot: unknown; previewAt?: number};

/** Runs blender/pov_catalog.py on the jobs, split over two processes. */
const runBlender = async (jobs: ShotJob[], outDir: string, workDir: string, preview: boolean) => {
	if (!jobs.length) return;
	const blender = findBlender();
	if (!blender) throw new Error('Blender not found (brew install --cask blender)');
	// balance the two halves by frames (largest first), or by count for previews
	const halves: ShotJob[][] = [[], []];
	const load = [0, 0];
	for (const j of [...jobs].sort((a, b) => b.frames - a.frames)) {
		const k = load[0] <= load[1] ? 0 : 1;
		halves[k].push(j);
		load[k] += preview ? 1 : j.frames;
	}
	const run = (part: ShotJob[], k: number) =>
		new Promise<void>((resolve, reject) => {
			if (!part.length) return resolve();
			const jobFile = path.join(workDir, `blender-${preview ? 'preview' : 'shots'}-${k}.json`);
			fs.writeFileSync(jobFile, JSON.stringify({outDir, fps: FPS, preview, shots: part.map((p) => ({id: p.id, frames: p.frames, shot: p.shot, previewAt: p.previewAt}))}));
			const child = spawn(blender, ['-b', '--python', SCRIPT, '--', jobFile], {stdio: ['ignore', 'pipe', 'pipe']});
			let tail = '';
			child.stdout.on('data', (d: Buffer) => {
				for (const line of d.toString().split('\n')) if (line.startsWith('SHOT ')) err(`  blender ${k}: ${line.slice(5)}`);
			});
			child.stderr.on('data', (d: Buffer) => (tail = (tail + d.toString()).slice(-4000)));
			child.on('close', (code) => (code === 0 ? resolve() : reject(new Error(`Blender ${k} exited with ${code}\n${tail}`))));
		});
	await Promise.all(halves.map((h, k) => run(h, k)));
};

const main = async () => {
	const args = process.argv.slice(2);
	const stillsMode = args.includes('--stills');
	const [specFile, outDirArg] = args.filter((a) => !a.startsWith('--'));
	if (!specFile || !outDirArg) throw new Error('usage: npx tsx scripts/render-pov-short.ts <spec.json> <outDir> [--stills]');
	const t0 = Date.now();
	const spec: PovSpec = povSpecSchema.parse(JSON.parse(fs.readFileSync(specFile, 'utf8')));
	const outDir = path.resolve(outDirArg);
	fs.mkdirSync(outDir, {recursive: true});
	const cfg = loadConfig();
	const work = path.join(WORK_DIR, `povspec-${spec.slug}`);
	const voiceDir = path.join(work, 'voice');
	fs.mkdirSync(voiceDir, {recursive: true});

	// 1. narration (tts_kokoro.py keeps a line whose text, speed and voice are unchanged)
	err(`Voice: ${spec.lines.length} lines`);
	const vjob = path.join(voiceDir, 'job.json');
	fs.writeFileSync(vjob, JSON.stringify({outDir: voiceDir, voice: cfg.life.voice, items: spec.lines.map((l) => ({id: l.id, text: l.say ?? l.text, speed: l.speed}))}));
	const out = execFileSync(kokoroPython(), [path.join(ROOT, 'scripts', 'tts_kokoro.py'), vjob], {encoding: 'utf8', maxBuffer: 1024 * 1024 * 16, stdio: ['ignore', 'pipe', 'inherit']});
	const {durations} = JSON.parse(out.trim().split('\n').pop()!) as {durations: Record<string, number>};
	let t = LEAD;
	const lines: PovTimedLine[] = spec.lines.map((l) => {
		const dur = durations[l.id];
		if (!dur) throw new Error(`No voice for ${l.id}`);
		const line: PovTimedLine = {...l, start: t, dur};
		t += dur + GAP;
		return line;
	});
	const last = lines[lines.length - 1];
	const total = last.start + last.dur + HOLD;
	err(`Timeline: ${lines.length} lines, ${total.toFixed(1)} s`);

	// 2. the scene shots
	const ver = hash(fs.readFileSync(SCRIPT, 'utf8'), 8);
	const pubRel = path.posix.join('povspec', spec.slug);
	const pub = path.join(ROOT, 'public', pubRel);
	fs.mkdirSync(pub, {recursive: true});
	const span = (i: number) => {
		const from = i === 0 ? 0 : lines[i].start;
		const to = i === lines.length - 1 ? total : lines[i + 1].start + XFADE / FPS;
		return {from, to};
	};
	const jobs: ShotJob[] = [];
	lines.forEach((l, i) => {
		if (l.shot.type !== 'scene') return;
		const {from, to} = span(i);
		const frames = Math.ceil((to - from) * FPS) + 4;
		const id = `${l.id}-${hash(JSON.stringify({shot: l.shot, frames, ver}))}`;
		jobs.push({id, line: l.id, frames, shot: l.shot, previewAt: Math.min(1, Math.max(0, (l.start + l.dur * 0.7 - from) / ((to - from) || 1)))});
	});
	const stillTime = (l: PovTimedLine) => l.start + l.dur * 0.7;

	if (stillsMode) {
		const prevDir = path.join(work, 'previews');
		const tb = Date.now();
		const todo = jobs.filter((j) => !fs.existsSync(path.join(prevDir, j.id, 'preview.png')));
		// each shot's preview frame is where the still will be taken
		await runBlender(todo, prevDir, work, true);
		err(`Blender previews: ${((Date.now() - tb) / 1000).toFixed(0)} s`);
		const stillDir = path.join(pub, 'stills');
		fs.mkdirSync(stillDir, {recursive: true});
		for (const j of jobs) {
			fs.copyFileSync(path.join(prevDir, j.id, 'preview.png'), path.join(stillDir, `${j.id}.png`));
			const l = lines.find((x) => x.id === j.line)!;
			l.clip = path.posix.join(pubRel, 'stills', `${j.id}.png`);
		}
		const props: PovSpecShortProps = {title: spec.title, lines, total};
		fs.writeFileSync(path.join(work, 'props-stills.json'), JSON.stringify(props, null, 2));
		const r = await stills({compositionId: 'PovSpecShort', inputProps: props, frames: lines.map((l) => Math.round(stillTime(l) * FPS)), outDir: path.join(outDir, `${spec.slug}-stills`), prefix: 's'});
		err(`Stills in ${((Date.now() - t0) / 1000).toFixed(0)} s`);
		console.log(r.files.join('\n'));
		return;
	}

	const shotDir = path.join(work, 'shots');
	const keep = new Set<string>();
	const todo = jobs.filter((j) => {
		keep.add(`${j.id}.mp4`);
		return !fs.existsSync(path.join(pub, `${j.id}.mp4`));
	});
	const tb = Date.now();
	err(`Blender: ${todo.length} of ${jobs.length} shots to render (${todo.reduce((a, j) => a + j.frames, 0)} frames)`);
	await runBlender(todo, shotDir, work, false);
	const blenderSec = (Date.now() - tb) / 1000;
	err(`Blender: ${(blenderSec / 60).toFixed(1)} min`);
	for (const j of todo) {
		const mp4 = path.join(pub, `${j.id}.mp4`);
		ffmpeg(['-y', '-framerate', String(FPS), '-i', path.join(shotDir, j.id, '%04d.png'), '-c:v', 'libx264', '-crf', '15', '-preset', 'medium', '-pix_fmt', 'yuv420p', mp4]);
		fs.rmSync(path.join(shotDir, j.id), {recursive: true, force: true});
	}
	for (const f of fs.readdirSync(pub)) if (f.endsWith('.mp4') && !keep.has(f)) fs.rmSync(path.join(pub, f));
	for (const j of jobs) lines.find((l) => l.id === j.line)!.clip = path.posix.join(pubRel, `${j.id}.mp4`);
	const props: PovSpecShortProps = {title: spec.title, lines, total};
	fs.writeFileSync(path.join(work, 'props.json'), JSON.stringify(props, null, 2));

	// 3. soundtrack
	const n = Math.ceil(total * SR);
	const voice = stereo(n);
	for (const l of lines) addInto(voice, decodeAudio(path.join(voiceDir, `${l.id}.wav`)), Math.round(l.start * SR), 1);
	const master = stereo(n);
	addInto(master, voice, 0, 1);
	let mood: Mood = 'curious';
	const stretches = lines.map((l, i) => {
		mood = (l.mood as Mood | undefined) ?? (i === 0 ? 'curious' : mood);
		return {mood, start: i === 0 ? 0 : l.start - 0.2, end: (lines[i + 1]?.start ?? total) - 0.2};
	});
	addInto(master, bandScore({total: n, key: 55, seed: parseInt(hash(spec.slug, 6), 16) % 10000, stretches, voice, level: cfg.life.musicLevel * 1.15}), 0, 1);
	lines.forEach((l, i) => {
		if (l.sfx === 'whoosh') {
			const {buf, hit} = cue('whoosh', 11 + i * 7, {seconds: 0.7});
			addInto(master, buf, Math.max(0, Math.round(l.start * SR) - hit - Math.round(0.1 * SR)), 0.22);
		} else if (l.sfx === 'tick') {
			const {buf, hit} = cue('tick', 40 + i * 7, {seconds: 0.2});
			addInto(master, buf, Math.max(0, Math.round(l.start * SR) - hit), 0.35);
		}
		if (l.shot.type === 'phone')
			for (const at of phoneTimes(l.shot.messages, l.dur)) {
				const {buf, hit} = cue('tick', Math.round((l.start + at) * 100), {seconds: 0.2});
				addInto(master, buf, Math.max(0, Math.round((l.start + at) * SR) - hit), 0.3);
			}
	});
	const fo = Math.round(1.0 * SR);
	for (let i = n - fo; i < n; i++) {
		const g = Math.sin((Math.PI / 2) * ((n - i) / fo));
		master.L[i] *= g;
		master.R[i] *= g;
	}
	normalize(master, cfg.audio.targetLufs, cfg.audio.truePeakDb - 1.5);
	const pre = path.join(work, 'audio.premaster.wav');
	const wav = path.join(work, 'audio.wav');
	writeWav(pre, master);
	masterLoudness(pre, wav, cfg.audio.targetLufs, cfg.audio.truePeakDb - 1);

	// 4. render
	const frames = Math.round(total * FPS);
	const chunkDir = path.join(work, 'chunks');
	fs.rmSync(chunkDir, {recursive: true, force: true});
	fs.mkdirSync(chunkDir, {recursive: true});
	const chunks = planChunks(frames, chunkDir, 10 * FPS);
	const rr = await renderChunks({compositionId: 'PovSpecShort', inputProps: props, chunks, workers: cfg.render.workers, concurrencyPerWorker: cfg.render.concurrencyPerWorker, isProduction: true});
	err(`Remotion: ${rr.renderedFrames} frames at ${(rr.renderedFrames / Math.max(1, rr.seconds)).toFixed(1)} fps`);
	const silent = path.join(work, 'silent.mp4');
	concatChunks(chunks, silent);
	const mp4 = path.join(outDir, `${spec.slug}.mp4`);
	muxAudio(silent, wav, mp4);
	const p = ffprobeJson(['-show_entries', 'format=duration', mp4]);
	for (const f of [chunkDir, silent, pre]) fs.rmSync(f, {recursive: true, force: true});
	err(`Done: ${Number(p.format.duration).toFixed(1)} s video in ${((Date.now() - t0) / 60000).toFixed(1)} min (Blender ${(blenderSec / 60).toFixed(1)} min)`);
	console.log(mp4);
};

main().catch((e) => {
	console.error(e);
	process.exit(1);
});
