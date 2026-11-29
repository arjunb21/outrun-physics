/**
 * Builds the whole soundtrack from the storyboard, in sync with the
 * picture (same timeline as the video engine):
 *  - a drone bed that follows each scene's mood and intensity, crossfading
 *    between moods, quieter in calm scenes, building before reveals;
 *  - ambience beds per scene (procedural, blended with your own files when
 *    assets/sfx has a matching sound);
 *  - cues: risers into reveals, hits/booms on them, whooshes on flashy
 *    transitions, counter ticks, number "landings", the rewind and sting;
 *  - optional music from assets/music, chosen per chapter by mood;
 *  - loudness normalised to -14 LUFS with a -1 dBTP-safe ceiling.
 */
import {Easing, interpolate} from 'remotion';
import type {AudioMood, Scene, Storyboard} from '../../src/storyboard/schema';
import {buildTimeline, type TimelineScene} from '../../src/storyboard/timeline';
import {Reverb, SR, addInto, hashSeed, prng, stereo, type Stereo} from './dsp';
import {ambience, cue, drone} from './synth';
import {normalize} from './loudness';
import {decodeAudio, writeWav} from './wav';
import {scanLibrary} from './library';
import {loadConfig} from '../util/config';
import fs from 'node:fs';
import {masterLoudness} from './master';
import {log} from '../util/log';

const FPS = 60;
const inOut = Easing.bezier(0.65, 0, 0.35, 1);

const AMB_GAIN: Record<string, number> = {rain: 0.55, storm: 0.6, wind: 0.5, ocean: 0.55, rumble: 0.8, fire: 0.45, space: 0.6, city: 0.35, underwater: 0.5, heartbeat: 0.7, ice: 0.5, birds: 0.45};
const MOOD_GAIN: Record<AudioMood, number> = {calm: 0.7, wonder: 0.85, eerie: 0.85, tension: 1, dread: 1, chaos: 1.1, awe: 1, melancholy: 0.8, hope: 0.85, silence: 0.25};
const ROOTS = [36, 38, 40, 41, 43, 45];

type Placed = {kind: string; at: number; file?: string};

/** Equal-power fade multiplier for position i in a run of n samples. */
const fadeMul = (i: number, n: number, fadeIn: number, fadeOut: number) => {
	let g = 1;
	if (i < fadeIn) g *= Math.sin((Math.PI / 2) * (i / fadeIn));
	if (i > n - fadeOut) g *= Math.sin((Math.PI / 2) * Math.max(0, (n - i) / fadeOut));
	return g;
};

export const addFaded = (dst: Stereo, src: Stereo, offset: number, gain: number, fadeSec: number) => {
	const n = src.L.length;
	const f = Math.round(fadeSec * SR);
	for (let i = 0; i < n; i++) {
		const j = offset + i;
		if (j < 0 || j >= dst.L.length) continue;
		const g = gain * fadeMul(i, n, f, f);
		dst.L[j] += src.L[i] * g;
		dst.R[j] += src.R[i] * g;
	}
};

/** Loop a decoded file to `n` samples with 2 s crossfades. */
export const loopTo = (src: Stereo, n: number): Stereo => {
	const o = stereo(n);
	const xf = Math.min(Math.round(2 * SR), Math.floor(src.L.length / 3));
	let pos = 0;
	while (pos < n) {
		for (let i = 0; i < src.L.length && pos + i < n; i++) {
			const g = pos > 0 && i < xf ? Math.sin((Math.PI / 2) * (i / xf)) : 1;
			const gout = i > src.L.length - xf ? Math.cos((Math.PI / 2) * ((i - (src.L.length - xf)) / xf)) : 1;
			o.L[pos + i] += src.L[i] * g * gout;
			o.R[pos + i] += src.R[i] * g * gout;
		}
		pos += src.L.length - xf;
		if (src.L.length - xf <= 0) break;
	}
	return o;
};

export const buildSoundtrack = (sb: Storyboard, outWav: string) => {
	const cfg = loadConfig();
	const tl = buildTimeline(sb, FPS);
	const total = Math.ceil((tl.totalFrames / FPS) * SR);
	const master = stereo(total);
	const send = stereo(total);
	const seed = sb.meta.seed;
	const rnd = prng(seed * 7919 + 13);
	const root = ROOTS[seed % ROOTS.length];
	const lib = scanLibrary();
	const decoded = new Map<string, Stereo>();
	const load = (f: string) => {
		if (!decoded.has(f)) decoded.set(f, decodeAudio(f));
		return decoded.get(f)!;
	};
	const pick = (files: string[]) => (files.length ? files[Math.floor(rnd() * files.length)] : undefined);
	const placed: Placed[] = [];
	const sec = (frames: number) => frames / FPS;
	const scenes = tl.items.filter((i): i is TimelineScene => i.kind === 'scene');
	const sting = tl.items.find((i) => i.kind === 'sting')!;
	const endCard = tl.items.find((i) => i.kind === 'endCard')!;

	// ---------- drone bed: runs of the same mood ----------
	type Run = {mood: AudioMood; items: TimelineScene[]};
	const runs: Run[] = [];
	for (const it of scenes) {
		const last = runs[runs.length - 1];
		const contiguous = last && last.items[last.items.length - 1].from + last.items[last.items.length - 1].durationInFrames >= it.from - 2;
		if (last && last.mood === it.scene.audio.mood && contiguous) last.items.push(it);
		else runs.push({mood: it.scene.audio.mood, items: [it]});
	}
	for (const [ri, run] of runs.entries()) {
		const a = sec(run.items[0].from) - 1.2;
		const b = sec(run.items[run.items.length - 1].from + run.items[run.items.length - 1].durationInFrames) + 1.2;
		const mids = run.items.map((it) => sec(it.from + it.durationInFrames / 2) - a);
		const vals = run.items.map((it, k) => {
			// build tension into a reveal: the scene before a reveal leans up
			const next = scenes[scenes.indexOf(it) + 1];
			const lean = next?.scene.reveal ? 0.2 : 0;
			return Math.min(1, run.items[k].scene.audio.intensity + lean);
		});
		const intensity = (t: number) => (mids.length === 1 ? vals[0] : interpolate(t, mids, vals, {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'}));
		const buf = drone({mood: run.mood, root, seconds: b - a, seed: seed * 31 + ri, intensity});
		addFaded(master, buf, Math.round(a * SR), 0.9 * MOOD_GAIN[run.mood], 1.6);
	}
	// calm pad under the end card
	{
		const a = sec(endCard.from);
		const len = sec(endCard.durationInFrames);
		addFaded(master, drone({mood: 'calm', root, seconds: len, seed: seed + 999, intensity: () => 0.3}), Math.round(a * SR), 0.6, 2.5);
	}

	// ---------- ambience beds: runs per ambience type ----------
	const ambTypes = [...new Set(scenes.flatMap((s) => s.scene.audio.ambience))];
	for (const type of ambTypes) {
		let start = -1;
		let acc: TimelineScene[] = [];
		const flush = () => {
			if (!acc.length) return;
			const a = sec(acc[0].from) - 0.8;
			const b = sec(acc[acc.length - 1].from + acc[acc.length - 1].durationInFrames) + 0.8;
			const k = acc.reduce((s, it) => s + it.scene.audio.intensity, 0) / acc.length;
			const n = Math.round((b - a) * SR);
			const gain = AMB_GAIN[type] * (0.55 + 0.6 * k);
			const proc = ambience(type, b - a, hashSeed(`${seed}-${type}-${a}`), k);
			const file = pick(lib.sfxFor[type]);
			if (file) {
				try {
					addFaded(master, loopTo(load(file), n), Math.round(a * SR), gain * 0.7, 1.5);
					addFaded(master, proc, Math.round(a * SR), gain * 0.4, 1.5);
					placed.push({kind: type, at: a, file});
				} catch (e) {
					log.warn(`Could not use ${file}: ${(e as Error).message}`);
					addFaded(master, proc, Math.round(a * SR), gain, 1.5);
				}
			} else addFaded(master, proc, Math.round(a * SR), gain, 1.5);
			acc = [];
			start = -1;
		};
		for (const it of scenes) {
			if (it.scene.audio.ambience.includes(type)) {
				if (start < 0) start = it.from;
				acc.push(it);
			} else flush();
		}
		flush();
	}

	// ---------- cues ----------
	const fxGain = cfg.audio.sfxLevel;
	const put = (kind: Parameters<typeof cue>[0], atSec: number, opts: {seconds?: number; intensity?: number; gain?: number; alignHit?: boolean} = {}) => {
		const fileKind = kind as keyof typeof lib.sfxFor;
		const file = lib.sfxFor[fileKind] ? pick(lib.sfxFor[fileKind]) : undefined;
		let buf: Stereo;
		let hit = 0;
		if (file && rnd() < 0.6) {
			try {
				buf = load(file);
				hit = kind === 'riser' ? buf.L.length : 0;
				placed.push({kind, at: atSec, file});
			} catch {
				({buf, hit} = cue(kind, hashSeed(`${seed}-${kind}-${atSec}`), opts));
			}
		} else ({buf, hit} = cue(kind, hashSeed(`${seed}-${kind}-${atSec}`), opts));
		const off = Math.round(atSec * SR) - (opts.alignHit === false ? 0 : hit);
		const g = (opts.gain ?? 1) * fxGain;
		addInto(master, buf, off, g);
		addInto(send, buf, off, g * 0.5);
		placed.push({kind, at: atSec});
	};

	const countTicks = (it: TimelineScene) => {
		if (it.scene.type !== 'timelineCounter') return;
		const v = it.scene.visual;
		const t0 = sec(it.from);
		const dur = sec(it.durationInFrames);
		const transIn = sec(it.transitionInFrames);
		const start = transIn * 0.5 + 0.2;
		const end = Math.min(dur * 0.55, start + 2.6);
		let last = Math.round(v.from);
		let lastT = -1;
		for (let f = Math.round(start * FPS); f <= Math.round(end * FPS); f++) {
			const t = f / FPS;
			const val = Math.round(v.from + (v.to - v.from) * inOut(Math.min(1, Math.max(0, (t - start) / (end - start)))));
			if (val !== last && t - lastT > 0.055) {
				put('tick', t0 + t, {gain: 0.5});
				last = val;
				lastT = t;
			}
		}
		put('thud', t0 + end, {gain: 0.5});
	};

	scenes.forEach((it, idx) => {
		const s: Scene = it.scene;
		const t0 = sec(it.from);
		const dur = sec(it.durationInFrames);
		const transIn = sec(it.transitionInFrames);
		const k = s.audio.intensity;
		// transition sounds
		if (s.transitionIn === 'flash' || s.transitionIn === 'zoomThrough' || s.transitionIn === 'slide' || s.transitionIn === 'wipe') put('whoosh', t0 + transIn / 2, {gain: 0.6, seconds: Math.max(0.6, transIn * 1.6)});
		if (s.transitionIn === 'glitch') put('glitch', t0, {gain: 0.6, alignHit: false});
		// explicit cue
		const c = s.audio.cue;
		if (c === 'riser') put('riser', t0 + dur, {seconds: Math.min(3.5, dur * 0.8), intensity: k});
		else if (c === 'hit' || c === 'boom' || c === 'drop') put(c, t0 + transIn, {intensity: k});
		else if (c === 'whoosh') put('whoosh', t0 + transIn / 2, {gain: 0.7});
		else if (c === 'glitch') put('glitch', t0 + transIn, {alignHit: false});
		else if (c === 'swell') put('swell', t0 + transIn * 0.5, {seconds: Math.min(4, dur * 0.8), gain: 0.8, alignHit: false});
		else if (c === 'tick') countTicks(it);
		if (c !== 'tick' && s.type === 'timelineCounter') countTicks(it);
		// automatic reveal design: riser into it, hit on it
		if (s.reveal) {
			const prev = scenes[idx - 1];
			if (prev && prev.scene.audio.cue === 'none' && sec(prev.durationInFrames) > 2.5) put('riser', t0 + transIn * 0.5, {seconds: 2.4, intensity: 0.6});
			if (c === 'none') put('hit', t0 + transIn, {intensity: Math.max(0.5, k)});
		}
		// scene-specific moments that match the animation
		if (s.type === 'bigNumber') {
			const start = transIn * 0.5 + 0.25;
			const countDur = s.visual.countUp ? Math.min(2.4, dur * 0.4) : 0.01;
			put('thud', t0 + start + countDur, {gain: 0.55});
		}
		if (s.type === 'statement' && s.visual.style === 'impact' && c === 'none' && !s.reveal) put('hit', t0 + transIn * 0.6 + 0.1, {intensity: 0.8});
		if (s.type === 'titleCard') put('whoosh', t0 + transIn * 0.6 + 0.2, {gain: 0.35, seconds: 1.2, alignHit: false});
	});
	// rewind + sting
	const rw = tl.items[tl.items.indexOf(sting)];
	if (rw.transitionIn === 'rewind') put('rewind', sec(sting.from), {seconds: sec(sting.transitionInFrames), alignHit: false, gain: 0.8});
	put('sting', sec(sting.from) + sec(sting.transitionInFrames) * 0.3 + 0.9, {gain: 0.9});

	// ---------- music (optional) ----------
	if (lib.music.length) {
		const chapters = tl.chapters.filter((c) => c.index > 0);
		chapters.forEach((ch, i) => {
			const a = sec(ch.startFrame) - 1.5;
			const b = i + 1 < chapters.length ? sec(chapters[i + 1].startFrame) + 1.5 : sec(endCard.from + endCard.durationInFrames);
			const moods = scenes.filter((s) => s.scene.chapter === ch.index).map((s) => s.scene.audio.mood);
			const top = (Object.entries(moods.reduce<Record<string, number>>((m, x) => ((m[x] = (m[x] ?? 0) + 1), m), {})).sort((x, y) => y[1] - x[1])[0]?.[0] ?? 'wonder') as AudioMood;
			const file = pick(lib.musicFor[top]) ?? pick(lib.music);
			if (!file) return;
			try {
				const buf = loopTo(load(file), Math.round((b - a) * SR));
				addFaded(master, buf, Math.round(a * SR), cfg.audio.musicLevel * 0.6, 3);
				placed.push({kind: `music:${top}`, at: a, file});
			} catch (e) {
				log.warn(`Could not use music ${file}: ${(e as Error).message}`);
			}
		});
	}

	// ---------- space: reverb on the cue send ----------
	new Reverb(0.86, 0.3).process(send.L, send.R, master.L, master.R, 0.9);

	// gentle overall fades
	const fi = Math.round(0.4 * SR);
	const fo = Math.round(1.5 * SR);
	for (let i = 0; i < total; i++) {
		const g = fadeMul(i, total, fi, fo);
		master.L[i] *= g;
		master.R[i] *= g;
	}
	const r = normalize(master, cfg.audio.targetLufs, cfg.audio.truePeakDb - 1.0);
	// Our limiter only sees sample peaks; ffmpeg's loudnorm does the final true-peak pass
	const pre = outWav.replace(/\.wav$/, '.premaster.wav');
	writeWav(pre, master);
	masterLoudness(pre, outWav, cfg.audio.targetLufs, cfg.audio.truePeakDb);
	fs.rmSync(pre, {force: true});
	const files = [...new Set(placed.filter((p) => p.file).map((p) => p.file!))];
	return {lufs: r.lufs, peakDb: r.peakDb, seconds: total / SR, cues: placed.length, filesUsed: files, proceduralOnly: files.length === 0};
};
