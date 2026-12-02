/**
 * npx tsx scripts/make-pov-short.ts [--stills]
 *
 * Makes "POV: your friend is a quant trader", a vertical Short in the low-poly
 * 3D style:
 *  1. narration (Kokoro, the channel's voice) for each line of src/pov/script.ts
 *     (kept if already recorded);
 *  2. the 3D shots: blender/pov_shots.py renders each line's shot with EEVEE,
 *     as long as its line (frames from the voice), then they are encoded to
 *     public/pov/<id>.mp4;
 *  3. soundtrack: voice + quiet synthwave (lifeScore) + soft taps for the texts;
 *  4. render src/pov/PovShort.tsx, mux, output/<date>-short-pov-quant-trader/.
 * --stills renders one still per line instead (for checking).
 */
import {execFileSync} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {POV_SCRIPT, type PovShot} from '../src/pov/script';
import type {PovShortProps} from '../src/pov/PovShort';
import type {Mood} from '../src/life/schema';
import {kokoroPython} from '../pipeline/life/voice';
import {lifeScore} from '../pipeline/life/music';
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
import {OUTPUT_DIR, ROOT, WORK_DIR} from '../pipeline/util/paths';

const FPS = 30;
const LEAD = 0.25;
const GAP = 0.15; // short breaths between lines, so the story flows
const HOLD = 1.6;
const DRAWN: PovShot[] = ['phone-vc', 'phone-gym', 'phone-dinner', 'end'];
const MOOD: Partial<Record<PovShot, Mood>> = {couch: 'curious', banker: 'sneaky', 'kitchen-ask': 'curious', cards: 'sneaky', 'night-window': 'night', 'kitchen-morning': 'calm', end: 'calm'};
// a soft whoosh into each friend in the comparison
const WHOOSH: PovShot[] = ['banker', 'cafe', 'phone-vc', 'kitchen-ask'];
// the phone texts pop in at these seconds into their line (kept in step with PHONES in PovShort.tsx)
const TAPS: Partial<Record<PovShot, number[]>> = {'phone-gym': [0.3, 1.2, 2.4, 3.5], 'phone-dinner': [0.05, 0.8, 1.5], 'phone-vc': [2.1]};

const main = async () => {
	const cfg = loadConfig();
	const work = path.join(WORK_DIR, 'pov-short');
	const voiceDir = path.join(work, 'voice');
	fs.mkdirSync(voiceDir, {recursive: true});

	// 1. narration
	const missing = POV_SCRIPT.filter((l) => !fs.existsSync(path.join(voiceDir, `${l.id}.wav`)));
	if (missing.length) {
		fs.writeFileSync(path.join(voiceDir, 'job.json'), JSON.stringify({outDir: voiceDir, voice: cfg.life.voice, items: missing.map((l) => ({id: l.id, text: l.say ?? l.text, speed: l.speed}))}));
		execFileSync(kokoroPython(), [path.join(ROOT, 'scripts', 'tts_kokoro.py'), path.join(voiceDir, 'job.json')], {stdio: ['ignore', 'pipe', 'inherit']});
	}
	const dur = (id: string) => decodeAudio(path.join(voiceDir, `${id}.wav`)).L.length / SR;
	let t = LEAD;
	const lines = POV_SCRIPT.map((l) => {
		const d = dur(l.id);
		const line = {id: l.id, shot: l.shot, text: l.text, gold: l.gold, tag: l.tag, start: t, dur: d};
		t += d + GAP;
		return line;
	});
	const last = lines[lines.length - 1];
	const total = last.start + last.dur + HOLD;
	console.log(`Timeline: ${lines.length} lines, ${total.toFixed(1)} s`);

	// 2. the 3D shots
	const shotDir = path.join(work, 'shots');
	const shots = lines.filter((l) => !DRAWN.includes(l.shot)).map((l) => ({id: l.id, shot: l.shot, frames: Math.ceil((l.dur + GAP) * FPS) + 8}));
	const job = path.join(work, 'render.json');
	fs.writeFileSync(job, JSON.stringify({outDir: shotDir, fps: FPS, shots}));
	const blender = findBlender();
	if (!blender) throw new Error('Blender not found (brew install --cask blender)');
	execFileSync(blender, ['-b', '--python', path.join(ROOT, 'blender', 'pov_shots.py'), '--', job], {stdio: ['ignore', 'ignore', 'inherit']});
	const pub = path.join(ROOT, 'public', 'pov');
	fs.mkdirSync(pub, {recursive: true});
	for (const s of shots) {
		const mp4 = path.join(pub, `${s.id}.mp4`);
		const lastPng = path.join(shotDir, s.id, `${String(s.frames).padStart(4, '0')}.png`);
		if (fs.existsSync(mp4) && fs.statSync(mp4).mtimeMs > fs.statSync(lastPng).mtimeMs) continue;
		ffmpeg(['-y', '-framerate', String(FPS), '-i', path.join(shotDir, s.id, '%04d.png'), '-c:v', 'libx264', '-crf', '14', '-preset', 'slow', '-pix_fmt', 'yuv420p', mp4]);
	}
	const smile = shots.find((s) => s.shot === 'smile');
	if (smile) fs.copyFileSync(path.join(shotDir, smile.id, `${String(smile.frames - 8).padStart(4, '0')}.png`), path.join(pub, 'end.png'));
	const props: PovShortProps = {lines, total, endStill: smile ? 'pov/end.png' : undefined};
	fs.writeFileSync(path.join(work, 'props.json'), JSON.stringify(props, null, 2));

	if (process.argv.includes('--stills')) {
		const r = await stills({compositionId: 'PovShort', inputProps: props, frames: lines.map((l) => Math.round((l.start + l.dur * 0.7) * FPS)), outDir: path.join(work, 'stills'), prefix: 's'});
		console.log(r.files.join('\n'));
		return;
	}

	// 3. soundtrack
	const n = Math.ceil(total * SR);
	const voice = stereo(n);
	for (const l of lines) addInto(voice, decodeAudio(path.join(voiceDir, `${l.id}.wav`)), Math.round(l.start * SR), 1);
	const master = stereo(n);
	addInto(master, voice, 0, 1);
	let mood: Mood = 'curious';
	const stretches = lines.map((l, i) => {
		mood = MOOD[l.shot] ?? mood;
		return {mood, start: i === 0 ? 0 : l.start - 0.2, end: (lines[i + 1]?.start ?? total) - 0.2};
	});
	addInto(master, lifeScore({total: n, key: 55, seed: 2026, stretches, chimes: [], voice, level: cfg.life.musicLevel * 1.15}), 0, 1);
	for (const l of lines)
		for (const at of TAPS[l.shot] ?? []) {
			const {buf, hit} = cue('tick', Math.round((l.start + at) * 100), {seconds: 0.2});
			addInto(master, buf, Math.round((l.start + at) * SR) - hit, 0.35);
		}
	for (const l of lines.filter((x) => WHOOSH.includes(x.shot))) {
		const {buf, hit} = cue('whoosh', 11 + Math.round(l.start * 10), {seconds: 0.7});
		addInto(master, buf, Math.round(l.start * SR) - hit - Math.round(0.1 * SR), 0.22);
	}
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
	const rr = await renderChunks({compositionId: 'PovShort', inputProps: props, chunks, workers: cfg.render.workers, concurrencyPerWorker: cfg.render.concurrencyPerWorker, isProduction: true});
	console.log(`Rendered ${rr.renderedFrames} frames at ${(rr.renderedFrames / Math.max(1, rr.seconds)).toFixed(1)} fps`);
	const d = new Date();
	const date = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
	const folder = path.join(OUTPUT_DIR, `${date}-short-pov-quant-trader`);
	fs.mkdirSync(folder, {recursive: true});
	const silent = path.join(work, 'silent.mp4');
	concatChunks(chunks, silent);
	const mp4 = path.join(folder, 'short-pov-quant-trader.mp4');
	muxAudio(silent, wav, mp4);
	const p = ffprobeJson(['-show_entries', 'format=duration:stream=width,height,codec_type', mp4]);
	console.log('Output:', mp4, Number(p.format.duration).toFixed(1), 's');
	fs.writeFileSync(
		path.join(folder, 'shorts-info.md'),
		`# Short: POV, Your Friend Is a Quant Trader

## Title
POV: your friend is a quant trader #shorts

## Description
\`\`\`text
Your banker friend is fixing a logo at 3 AM. Your private equity friend bought your café. Your VC friend funded a sandwich app. Your quant friend? He makes a market on everything. But in the morning, the coffee is waiting.

A low-poly 3D short, made in Blender. Characters and story are fictional.

#shorts #pov #quant #trading #finance
\`\`\`

## Tags
pov, quant trader, quant, trading, finance humor, low poly, blender animation, roommate pov, outrun physics

## Notes
- ${Number(p.format.duration).toFixed(1)} s, 1080x1920, 30 fps. Narration by the Kokoro computer voice; synthwave made in code; every shot rendered in Blender.
- Fictional characters. Jane Street is only named in the narration: no logo, no claims about the firm.
`,
	);
	for (const f of [chunkDir, silent, pre]) fs.rmSync(f, {recursive: true, force: true});
	console.log('Done:', folder);
};

main().catch((e) => {
	console.error(e);
	process.exit(1);
});
