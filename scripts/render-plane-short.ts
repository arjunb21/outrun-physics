/**
 * npx tsx scripts/render-plane-short.ts <spec.json> <outDir> [--stills]
 *
 * Renders any PlaneSpec (src/shorts/spec.ts) as an "Explained on One Plane"
 * Short, in the design of the Riemann and P vs NP Shorts, with no per-video code:
 * check the spec -> narration (Kokoro, cached by text) -> timeline from the
 * voice -> a calm played band (keys, guitar, bass, brushes) following each line's mood -> render
 * (src/shorts/PlaneShort.tsx, 60 fps, 10 s chunks) -> mux -> <outDir>/<slug>.mp4.
 * The absolute mp4 path is the LAST line on stdout.
 *
 * --stills renders one still per line (at 80% of the line) instead and prints
 * their paths, for checking.
 *
 * checkPlaneSpec() is exported for the team pipeline: it finds what zod cannot
 * (unknown ids, expressions that do not parse or give no numbers, bad views).
 */
import {execFileSync} from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import {pathToFileURL} from 'node:url';
import {compile} from 'mathjs';
import {planeSpecSchema, type PlaneSpec} from '../src/shorts/spec';
import type {PlaneShortProps, PlaneTimedLine} from '../src/shorts/PlaneShort';
import type {Mood} from '../src/life/schema';
import {kokoroPython} from '../pipeline/life/voice';
import {bandScore} from '../pipeline/audio/band';
import {SR, addInto, stereo} from '../pipeline/audio/dsp';
import {decodeAudio, writeWav} from '../pipeline/audio/wav';
import {normalize} from '../pipeline/audio/loudness';
import {masterLoudness} from '../pipeline/audio/master';
import {planChunks, renderChunks, concatChunks, muxAudio} from '../pipeline/render/chunks';
import {stills} from '../pipeline/render/remotion';
import {ffprobeJson} from '../pipeline/util/ffmpeg';
import {loadConfig} from '../pipeline/util/config';
import {ROOT, WORK_DIR} from '../pipeline/util/paths';

const FPS = 60;

/** Same scope as PlaneShort's makeFn: x (also n, t and the x-axis name if it is one word), plus ln. */
let xName: string | null = null;
const evalAt = (src: string, x?: number): number => {
	const scope: Record<string, unknown> = {ln: Math.log};
	if (x !== undefined) Object.assign(scope, {x, n: x, t: x}, xName ? {[xName]: x} : {});
	const r = compile(src).evaluate(scope) as unknown;
	if (typeof r === 'number') return r;
	const o = r as {re?: number; im?: number};
	if (o && typeof o.re === 'number' && typeof o.im === 'number' && Math.abs(o.im) < 1e-12) return o.re;
	return NaN;
};

/** Problems zod cannot see. Empty list = fine. */
export const checkPlaneSpec = (spec: PlaneSpec): string[] => {
	const errs: string[] = [];
	xName = /^[A-Za-z]\w*$/.test(spec.axes.x) && !['e', 'pi', 'i'].includes(spec.axes.x) ? spec.axes.x : null;
	const ids = new Set<string>();
	for (const e of spec.elements) {
		if (ids.has(e.id)) errs.push(`element id "${e.id}" is used twice`);
		ids.add(e.id);
	}
	const num = (where: string, src: string | undefined) => {
		if (src === undefined) return;
		try {
			const v = evalAt(src);
			if (!Number.isFinite(v)) errs.push(`${where}: "${src}" is not a finite number`);
		} catch (e) {
			errs.push(`${where}: "${src}" does not parse (${(e as Error).message})`);
		}
	};
	const views = [{where: 'spec.view', v: spec.view}, ...spec.lines.filter((l) => l.view).map((l) => ({where: `${l.id}.view`, v: l.view!}))];
	for (const {where, v} of views) {
		for (const k of ['xMin', 'xMax', 'yMin', 'yMax'] as const) num(`${where}.${k}`, v[k]);
		try {
			if (!(evalAt(v.xMax) > evalAt(v.xMin))) errs.push(`${where}: xMax must be greater than xMin`);
			if (!(evalAt(v.yMax) > evalAt(v.yMin))) errs.push(`${where}: yMax must be greater than yMin`);
			if (v.yScale === 'log' && !(evalAt(v.yMin) > 0)) errs.push(`${where}: a log view needs yMin > 0 (e.g. "10^-3")`);
		} catch {
			/* reported above */
		}
	}
	const all = views.map(({v}) => {
		try {
			return [evalAt(v.xMin), evalAt(v.xMax)];
		} catch {
			return [0, 10];
		}
	});
	const xLo = Math.min(...all.map((a) => a[0]));
	const xHi = Math.max(...all.map((a) => a[1]));
	for (const e of spec.elements) {
		const w = `element "${e.id}"`;
		if (e.type === 'curve') {
			try {
				let ok = 0;
				for (let i = 0; i <= 50; i++) if (Number.isFinite(evalAt(e.expr, xLo + ((xHi - xLo) * i) / 50))) ok++;
				if (!ok) errs.push(`${w}: "${e.expr}" gives no finite value for x in the views (use x as the variable)`);
			} catch (err) {
				errs.push(`${w}: "${e.expr}" does not parse or uses an unknown name (${(err as Error).message})`);
			}
			num(`${w}.from`, e.from);
			num(`${w}.to`, e.to);
			num(`${w}.labelAt`, e.labelAt);
		} else if (e.type === 'point' || e.type === 'note') {
			num(`${w}.x`, e.x);
			num(`${w}.y`, e.y);
		} else if (e.type === 'region') {
			const u = spec.elements.find((q) => q.id === e.under);
			if (!u || u.type !== 'curve') errs.push(`${w}: "under" must be the id of a curve (got "${e.under}")`);
			num(`${w}.from`, e.from);
			num(`${w}.to`, e.to);
		} else if (e.type === 'vline' || e.type === 'hline') num(`${w}.at`, e.at);
	}
	for (const l of spec.lines) {
		for (const id of l.show) if (!ids.has(id)) errs.push(`${l.id}.show: unknown element "${id}"`);
		for (const id of l.highlight ?? []) {
			if (!ids.has(id)) errs.push(`${l.id}.highlight: unknown element "${id}"`);
			else if (!l.show.includes(id)) errs.push(`${l.id}.highlight: "${id}" is not in show`);
		}
	}
	return errs;
};

const hash = (s: string) => crypto.createHash('sha1').update(s).digest('hex');

const main = async () => {
	const args = process.argv.slice(2).filter((a) => !a.startsWith('--'));
	const wantStills = process.argv.includes('--stills');
	if (args.length < 2) {
		console.error('usage: npx tsx scripts/render-plane-short.ts <spec.json> <outDir> [--stills]');
		process.exit(2);
	}
	const parsed = planeSpecSchema.safeParse(JSON.parse(fs.readFileSync(args[0], 'utf8')));
	if (!parsed.success) {
		console.error('The spec does not match PlaneSpec:\n' + parsed.error.issues.map((i) => `  ${i.path.join('.')}: ${i.message}`).join('\n'));
		process.exit(1);
	}
	const spec = parsed.data;
	const problems = checkPlaneSpec(spec);
	if (problems.length) {
		console.error('The spec has problems:\n' + problems.map((p) => `  ${p}`).join('\n'));
		process.exit(1);
	}
	const outDir = path.resolve(args[1]);
	const cfg = loadConfig();
	const work = path.join(WORK_DIR, `plane-${spec.slug}`);
	const voiceDir = path.join(work, 'voice');
	fs.mkdirSync(voiceDir, {recursive: true});

	// narration, cached by (voice, speed, text)
	const vid = (l: PlaneSpec['lines'][number]) => 'v' + hash(`${cfg.life.voice}|${l.speed}|${l.say ?? l.text}`).slice(0, 16);
	const items = [...new Map(spec.lines.map((l) => [vid(l), {id: vid(l), text: l.say ?? l.text, speed: l.speed}])).values()];
	fs.writeFileSync(path.join(voiceDir, 'job.json'), JSON.stringify({outDir: voiceDir, voice: cfg.life.voice, items}));
	const out = execFileSync(kokoroPython(), [path.join(ROOT, 'scripts', 'tts_kokoro.py'), path.join(voiceDir, 'job.json')], {encoding: 'utf8', maxBuffer: 1024 * 1024 * 16, stdio: ['ignore', 'pipe', 'pipe']});
	const {durations} = JSON.parse(out.trim().split('\n').pop()!) as {durations: Record<string, number>};

	// timeline from the voice
	let t = 1.6;
	const lines: PlaneTimedLine[] = spec.lines.map((l) => {
		const dur = durations[vid(l)];
		if (!dur) throw new Error(`no narration for ${l.id}`);
		const line = {...l, start: t, dur};
		t += dur + 0.55;
		return line;
	});
	const total = t + 1.4;
	const {lines: _drop, ...specRest} = spec;
	void _drop;
	const props: PlaneShortProps = {spec: specRest, lines, total};
	fs.writeFileSync(path.join(work, 'props.json'), JSON.stringify(props, null, 2));
	console.log(`Timeline: ${lines.length} lines, ${total.toFixed(1)} s`);

	if (wantStills) {
		const dir = path.join(work, 'stills');
		fs.rmSync(dir, {recursive: true, force: true});
		const r = await stills({compositionId: 'PlaneShort', inputProps: props, frames: lines.map((l) => Math.round((l.start + l.dur * 0.8) * FPS)), outDir: dir, prefix: 's'});
		console.log(r.files.map((f) => path.resolve(f)).join('\n'));
		return;
	}

	// soundtrack: voice + a calm played band (keys, guitar, bass, brushes) following each line's mood, ducked under the voice
	const n = Math.ceil(total * SR);
	const voice = stereo(n);
	for (const l of lines) addInto(voice, decodeAudio(path.join(voiceDir, `${vid(l)}.wav`)), Math.round(l.start * SR), 1);
	const master = stereo(n);
	addInto(master, voice, 0, 1);
	const stretches = lines.map((l, i) => ({mood: (l.mood ?? 'calm') as Mood, start: i === 0 ? 0 : l.start - 0.2, end: (lines[i + 1]?.start ?? total) - 0.2}));
	const seed = parseInt(hash(spec.slug).slice(0, 6), 16) % 100000;
	addInto(master, bandScore({total: n, key: 57, seed, stretches, voice, level: cfg.life.musicLevel}), 0, 1);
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

	// render in 10 s chunks
	const frames = Math.round(total * FPS);
	const chunkDir = path.join(work, 'chunks');
	fs.rmSync(chunkDir, {recursive: true, force: true});
	fs.mkdirSync(chunkDir, {recursive: true});
	const chunks = planChunks(frames, chunkDir, 10 * FPS);
	const rr = await renderChunks({compositionId: 'PlaneShort', inputProps: props, chunks, workers: cfg.render.workers, concurrencyPerWorker: cfg.render.concurrencyPerWorker, isProduction: true});
	console.log(`Rendered ${rr.renderedFrames} frames in ${rr.seconds.toFixed(0)} s (${(rr.renderedFrames / Math.max(1, rr.seconds)).toFixed(1)} fps)`);
	fs.mkdirSync(outDir, {recursive: true});
	const silent = path.join(work, 'silent.mp4');
	concatChunks(chunks, silent);
	const mp4 = path.join(outDir, `${spec.slug}.mp4`);
	muxAudio(silent, wav, mp4);
	const p = ffprobeJson(['-show_entries', 'format=duration', mp4]);
	console.log(`Duration: ${Number(p.format.duration).toFixed(1)} s`);
	for (const f of [chunkDir, silent, pre]) fs.rmSync(f, {recursive: true, force: true});
	console.log(mp4);
};

if (process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href)
	main().catch((e) => {
		console.error(e);
		process.exit(1);
	});
