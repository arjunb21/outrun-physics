/**
 * npx tsx scripts/make-pvnp-short.ts [--stills]
 *
 * Makes "P vs NP, Explained on One Plane", a vertical Short in the same design
 * as the Riemann one-plane Short (scripts/make-riemann-short.ts --minimal):
 * narration (Kokoro) -> timeline from the voice -> calm synthwave following each
 * beat -> render (src/pvnp/PvnpShort.tsx) -> mux ->
 * output/<date>-short-p-vs-np/ with shorts-info.md.
 * --stills renders one still per beat instead (for checking).
 * Facts: research/p-vs-np-2026.md.
 */
import {execFileSync} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {PVNP_SCRIPT, type PvnpBeat} from '../src/pvnp/script';
import type {PvnpShortProps} from '../src/pvnp/PvnpShort';
import type {Mood} from '../src/life/schema';
import {kokoroPython} from '../pipeline/life/voice';
import {lifeScore} from '../pipeline/life/music';
import {SR, addInto, stereo} from '../pipeline/audio/dsp';
import {decodeAudio, writeWav} from '../pipeline/audio/wav';
import {normalize} from '../pipeline/audio/loudness';
import {masterLoudness} from '../pipeline/audio/master';
import {planChunks, renderChunks, concatChunks, muxAudio} from '../pipeline/render/chunks';
import {stills} from '../pipeline/render/remotion';
import {ffprobeJson} from '../pipeline/util/ffmpeg';
import {loadConfig} from '../pipeline/util/config';
import {OUTPUT_DIR, ROOT, WORK_DIR} from '../pipeline/util/paths';

const MOOD: Record<PvnpBeat, Mood> = {plane: 'calm', poly: 'calm', exp: 'curious', log: 'curious', scale: 'tense', p: 'calm', np: 'calm', question: 'night', complete: 'curious', stakes: 'calm', ai: 'night', open: 'night'};

const main = async () => {
	const cfg = loadConfig();
	const work = path.join(WORK_DIR, 'pvnp-short');
	const voiceDir = path.join(work, 'voice');
	fs.mkdirSync(voiceDir, {recursive: true});
	fs.writeFileSync(path.join(voiceDir, 'job.json'), JSON.stringify({outDir: voiceDir, voice: cfg.life.voice, items: PVNP_SCRIPT.map((l) => ({id: l.id, text: l.say ?? l.text, speed: l.speed}))}));
	const out = execFileSync(kokoroPython(), [path.join(ROOT, 'scripts', 'tts_kokoro.py'), path.join(voiceDir, 'job.json')], {encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe']});
	const {durations} = JSON.parse(out.trim().split('\n').pop()!) as {durations: Record<string, number>};
	let t = 1.6;
	const lines = PVNP_SCRIPT.map((l) => {
		const line = {id: l.id, beat: l.beat, text: l.text, start: t, dur: durations[l.id]};
		t += durations[l.id] + 0.55;
		return line;
	});
	const total = t + 1.4;
	const props: PvnpShortProps = {lines, total};
	fs.writeFileSync(path.join(work, 'props.json'), JSON.stringify(props, null, 2));
	console.log(`Timeline: ${lines.length} lines, ${total.toFixed(1)} s`);

	if (process.argv.includes('--stills')) {
		const r = await stills({compositionId: 'PvnpShort', inputProps: props, frames: lines.map((l) => Math.round((l.start + l.dur * 0.8) * 60)), outDir: path.join(work, 'stills'), prefix: 's'});
		console.log(r.files.join('\n'));
		return;
	}

	// soundtrack: voice + calm synthwave following each beat, ducked under the voice
	const n = Math.ceil(total * SR);
	const voice = stereo(n);
	for (const l of lines) addInto(voice, decodeAudio(path.join(voiceDir, `${l.id}.wav`)), Math.round(l.start * SR), 1);
	const master = stereo(n);
	addInto(master, voice, 0, 1);
	const stretches = lines.map((l, i) => ({mood: MOOD[l.beat], start: i === 0 ? 0 : l.start - 0.2, end: (lines[i + 1]?.start ?? total) - 0.2}));
	addInto(master, lifeScore({total: n, key: 57, seed: 1971, stretches, chimes: [], voice, level: cfg.life.musicLevel}), 0, 1);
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

	// render
	const fps = 60;
	const frames = Math.round(total * fps);
	const chunkDir = path.join(work, 'chunks');
	fs.rmSync(chunkDir, {recursive: true, force: true});
	fs.mkdirSync(chunkDir, {recursive: true});
	const chunks = planChunks(frames, chunkDir, 10 * fps);
	const rr = await renderChunks({compositionId: 'PvnpShort', inputProps: props, chunks, workers: cfg.render.workers, concurrencyPerWorker: cfg.render.concurrencyPerWorker, isProduction: true});
	console.log(`Rendered ${rr.renderedFrames} frames at ${(rr.renderedFrames / Math.max(1, rr.seconds)).toFixed(1)} fps`);
	const d = new Date();
	const date = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
	const folder = path.join(OUTPUT_DIR, `${date}-short-p-vs-np`);
	fs.mkdirSync(folder, {recursive: true});
	const silent = path.join(work, 'silent.mp4');
	concatChunks(chunks, silent);
	const mp4 = path.join(folder, 'short-p-vs-np.mp4');
	muxAudio(silent, wav, mp4);
	const p = ffprobeJson(['-show_entries', 'format=duration:stream=width,height,codec_type', mp4]);
	console.log('Output:', mp4, Number(p.format.duration).toFixed(1), 's');
	fs.writeFileSync(
		path.join(folder, 'shorts-info.md'),
		`# Short: P vs NP on One Plane

## Title
P vs NP, Explained on One Plane #shorts

## Description
\`\`\`text
One plane, the whole P vs NP question: polynomial vs exponential time, what P and NP mean, why checking a Sudoku is easy but solving one seems hard, and why NP-complete problems all stand or fall together. Every curve is the real function.

In November 2026, AI models posted computer-checked proofs of an algebraic cousin, VP ≠ VNP. They don't settle P vs NP, which is still open.

#shorts #math #PvsNP #computerscience
\`\`\`

## Tags
p vs np, p vs np explained, np complete, polynomial time, exponential time, computer science, millennium prize problems, vp vs vnp, math shorts, outrun physics

## Notes
- ${Number(p.format.duration).toFixed(1)} s, 1080x1920, 60 fps. Same design as the Riemann one-plane Short. Facts: research/p-vs-np-2026.md.
- Real people are not named or drawn.
`,
	);
	for (const f of [chunkDir, silent, pre]) fs.rmSync(f, {recursive: true, force: true});
	console.log('Done:', folder);
};

main().catch((e) => {
	console.error(e);
	process.exit(1);
});
