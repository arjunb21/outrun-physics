/**
 * npx tsx scripts/make-riemann-short.ts [--minimal] [--stills]
 * --minimal: the clean one-plane version (src/riemann/MinimalShort.tsx), calm music
 *
 * Makes "The Riemann hypothesis in 60 seconds", a vertical Short:
 * narration (Kokoro) -> timeline from the voice -> synthwave score that
 * follows each section -> render (src/riemann/RiemannShort.tsx) -> mux ->
 * output/<date>-short-riemann-hypothesis/ with shorts-info.md.
 * --stills only renders one still per section (for checking).
 * The narration's facts come from research/riemann-hypothesis-2026.md.
 */
import {execFileSync} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {SCRIPT, type Panel} from '../src/riemann/script';
import {MINIMAL_SCRIPT, type Beat} from '../src/riemann/minimalScript';
import type {ShortLine} from '../src/riemann/RiemannShort';
import type {Mood} from '../src/life/schema';
import {kokoroPython} from '../pipeline/life/voice';
import {lifeScore} from '../pipeline/life/music';
import {SR, addInto, stereo} from '../pipeline/audio/dsp';
import {decodeAudio, writeWav} from '../pipeline/audio/wav';
import {normalize} from '../pipeline/audio/loudness';
import {masterLoudness} from '../pipeline/audio/master';
import {cue} from '../pipeline/audio/synth';
import {planChunks, renderChunks, concatChunks, muxAudio} from '../pipeline/render/chunks';
import {stills} from '../pipeline/render/remotion';
import {ffprobeJson} from '../pipeline/util/ffmpeg';
import {loadConfig} from '../pipeline/util/config';
import {OUTPUT_DIR, ROOT, WORK_DIR} from '../pipeline/util/paths';

const MOOD: Record<Panel, Mood> = {line: 'curious', primes: 'sneaky', formula: 'curious', spiral: 'tense', hypothesis: 'epic', music: 'triumphant', even: 'calm', checked: 'epic', lean: 'tense', why: 'night', end: 'triumphant'};
const GAP = 0.3;
const MINIMAL = process.argv.includes('--minimal');
const MINIMAL_MOOD: Record<Beat, Mood> = {plane: 'calm', formula: 'calm', extend: 'curious', trivial: 'curious', strip: 'curious', walk: 'night', zeros: 'night', hypothesis: 'calm', primes: 'curious', staircase: 'calm', checked: 'calm', proof: 'night'};

const main = async () => {
	const cfg = loadConfig();
	const work = path.join(WORK_DIR, 'riemann-short');
	const voiceDir = path.join(work, MINIMAL ? 'voice-minimal' : 'voice');
	const script = MINIMAL ? MINIMAL_SCRIPT.map((l) => ({...l, panel: l.beat})) : SCRIPT;
	fs.mkdirSync(voiceDir, {recursive: true});
	fs.writeFileSync(path.join(voiceDir, 'job.json'), JSON.stringify({outDir: voiceDir, voice: cfg.life.voice, items: script.map((l) => ({id: l.id, text: l.text, speed: l.speed}))}));
	const out = execFileSync(kokoroPython(), [path.join(ROOT, 'scripts', 'tts_kokoro.py'), path.join(voiceDir, 'job.json')], {encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe']});
	const {durations} = JSON.parse(out.trim().split('\n').pop()!) as {durations: Record<string, number>};
	let t = MINIMAL ? 1.6 : 0.4;
	const lines = script.map((l) => {
		const line = {id: l.id, panel: l.panel, beat: l.panel, text: l.text, start: t, dur: durations[l.id]};
		t += durations[l.id] + (MINIMAL ? 0.55 : GAP);
		return line;
	});
	const total = t + 1.4;
	const props = {lines: lines as unknown as ShortLine[], total};
	const COMP = MINIMAL ? 'MinimalShort' : 'RiemannShort';
	fs.writeFileSync(path.join(work, 'props.json'), JSON.stringify(props, null, 2));
	console.log(`Timeline: ${lines.length} lines, ${total.toFixed(1)} s`);

	if (process.argv.includes('--stills')) {
		const r = await stills({compositionId: COMP, inputProps: props, frames: lines.map((l) => (l.start + l.dur * 0.75) * 60), outDir: path.join(work, MINIMAL ? 'stills-minimal' : 'stills'), prefix: 's'});
		console.log(r.files.join('\n'));
		return;
	}

	// soundtrack: voice + synthwave following each section, ducked, + a soft whoosh into each section
	const n = Math.ceil(total * SR);
	const voice = stereo(n);
	for (const l of lines) addInto(voice, decodeAudio(path.join(voiceDir, `${l.id}.wav`)), Math.round(l.start * SR), 1);
	const master = stereo(n);
	addInto(master, voice, 0, 1);
	const stretches = lines.map((l, i) => ({mood: MINIMAL ? MINIMAL_MOOD[l.panel as Beat] : MOOD[l.panel as Panel], start: i === 0 ? 0 : l.start - 0.2, end: (lines[i + 1]?.start ?? total) - 0.2}));
	addInto(master, lifeScore({total: n, key: 57, seed: 1859, stretches, chimes: [], voice, level: cfg.life.musicLevel * (MINIMAL ? 1.0 : 1.4)}), 0, 1);
	for (const l of MINIMAL ? [] : lines.slice(1)) {
		const {buf, hit} = cue('whoosh', 7 + l.start, {seconds: 0.8});
		addInto(master, buf, Math.round(l.start * SR) - hit - Math.round(0.15 * SR), 0.25);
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

	// render
	const fps = 60;
	const frames = Math.round(total * fps);
	const chunkDir = path.join(work, 'chunks');
	fs.rmSync(chunkDir, {recursive: true, force: true});
	fs.mkdirSync(chunkDir, {recursive: true});
	const chunks = planChunks(frames, chunkDir, 10 * fps);
	const rr = await renderChunks({compositionId: COMP, inputProps: props, chunks, workers: cfg.render.workers, concurrencyPerWorker: cfg.render.concurrencyPerWorker, isProduction: true});
	console.log(`Rendered ${rr.renderedFrames} frames at ${(rr.renderedFrames / Math.max(1, rr.seconds)).toFixed(1)} fps`);
	const d = new Date();
	const date = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
	const folder = path.join(OUTPUT_DIR, `${date}-short-riemann-hypothesis`);
	fs.mkdirSync(folder, {recursive: true});
	const silent = path.join(work, 'silent.mp4');
	concatChunks(chunks, silent);
	const mp4 = path.join(folder, MINIMAL ? 'short-riemann-hypothesis-minimal.mp4' : 'short-riemann-hypothesis.mp4');
	muxAudio(silent, wav, mp4);
	const p = ffprobeJson(['-show_entries', 'format=duration:stream=width,height,r_frame_rate,codec_type', mp4]);
	console.log('Output:', mp4, JSON.stringify(p.format), p.streams.map((s: {codec_type: string; width?: number; height?: number}) => `${s.codec_type}${s.width ? ` ${s.width}x${s.height}` : ''}`).join(', '));
	if (MINIMAL) {
		fs.writeFileSync(path.join(folder, 'shorts-info-minimal.md'), `# Short: The Riemann Hypothesis on One Plane\n\n## Title\nThe Riemann Hypothesis, Explained on One Plane #shorts\n\n## Description\n\`\`\`text\nOne plane, the whole Riemann hypothesis: what zeta does, where its zeros are, the critical line, and why the zeros control the primes. Every curve is computed from the real zeta function.\n\nIn November 2026 a proof made with help from Claude was checked by computer; mathematicians are working to understand it. Full story: https://youtu.be/K2VStAveImM\n\n#shorts #math #riemannhypothesis #primes\n\`\`\`\n\n## Tags\nriemann hypothesis, zeta function, complex plane, prime numbers, math explained, critical line, math shorts, outrun physics\n\n## Notes\n- ${Number(p.format.duration).toFixed(1)} s, 1080x1920, 60 fps. Facts: research/riemann-hypothesis-2026.md.\n- Set the full video (K2VStAveImM) as the Related video.\n`);
		for (const f of [chunkDir, silent, pre]) fs.rmSync(f, {recursive: true, force: true});
		console.log('Done:', folder);
		return;
	}
	fs.writeFileSync(
		path.join(folder, 'shorts-info.md'),
		`# Short: The Riemann Hypothesis in 60 Seconds

## Title
The Riemann Hypothesis in 60 Seconds #shorts

## Description
\`\`\`text
Every glowing dot is a zero of the zeta function, and every graph here is computed from the real thing: the zeta spiral, the zeros on the critical line, and the prime staircase rebuilt from the zeros (Riemann's explicit formula).

In November 2026 a proof found with help from Claude was checked by computer. Humans are still working to understand it. Full story on the channel.

#shorts #math #riemannhypothesis #primes
\`\`\`

## Tags
riemann hypothesis, zeta function, prime numbers, math shorts, claude ai, math explained, critical line, outrun physics

## Notes
- Length: ${Number(p.format.duration).toFixed(1)} s, 1080x1920, 60 fps. Narration by the Kokoro computer voice; synthwave made in code.
- Facts: research/riemann-hypothesis-2026.md. Real people are named, never drawn.
- Link it to the full video (https://youtu.be/K2VStAveImM) as the Related video once the channel has advanced features.
`,
	);
	for (const f of [chunkDir, silent, pre]) fs.rmSync(f, {recursive: true, force: true});
	console.log('Done:', folder);
};

main().catch((e) => {
	console.error(e);
	process.exit(1);
});
