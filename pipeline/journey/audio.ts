/**
 * The journey soundtrack, in sync with the picture (same plan as the video):
 *  - a drone bed per world family (hopeful on the road, awe in space,
 *    dread deep underground), swelling with how fast things escalate;
 *  - ambience: wind that grows with your speed, the hum of space, rumbling
 *    rock, water;
 *  - a whoosh as you pass every landmark, a riser and boom on the big ones;
 *  - the hook, the sting and a calm end card;
 *  - optional music from assets/music; mastered to -14 LUFS.
 */
import fs from 'node:fs';
import type {AudioMood} from '../../src/storyboard/schema';
import type {JourneyStoryboard} from '../../src/journey/schema';
import {END_CARD_SEC, HOOK_SEC, planOf} from '../../src/journey/plan';
import {worldFamily, type Family} from '../../src/journey/worlds/families';
import {Reverb, SR, addInto, hashSeed, prng, stereo, type Stereo} from '../audio/dsp';
import {ambience, cue, drone} from '../audio/synth';
import {normalize} from '../audio/loudness';
import {decodeAudio, writeWav} from '../audio/wav';
import {scanLibrary} from '../audio/library';
import {masterLoudness} from '../audio/master';
import {addFaded, loopTo} from '../audio/mixer';
import {loadConfig} from '../util/config';
import {log} from '../util/log';

const MOOD: Record<string, AudioMood> = {road: 'hope', air: 'wonder', orbit: 'awe', space: 'awe', shaft: 'tension', sea: 'eerie'};
const deepMood = (w: string): AudioMood | null => (w === 'mantle' || w === 'core' ? 'dread' : w === 'abyss' ? 'dread' : w === 'intergalactic' || w === 'void' ? 'melancholy' : w === 'nebula' ? 'wonder' : null);
const AMB: Record<Family, [string, number][]> = {
	road: [['wind', 0.35]],
	air: [['wind', 0.7]],
	orbit: [['space', 0.6]],
	space: [['space', 0.7]],
	shaft: [['rumble', 0.8]],
	sea: [['underwater', 0.7]],
};

export const buildJourneySoundtrack = (sb: JourneyStoryboard, outWav: string) => {
	const cfg = loadConfig();
	const j = sb.journey;
	const plan = planOf(sb);
	const total = Math.ceil(plan.totalSec * SR);
	const master = stereo(total);
	const send = stereo(total);
	const seed = sb.meta.seed;
	const rnd = prng(seed * 7919 + 17);
	const root = [36, 38, 40, 41, 43, 45][seed % 6];
	const lib = scanLibrary();
	const files: string[] = [];
	const load = (f: string) => decodeAudio(f);
	const pick = (xs: string[]) => (xs.length ? xs[Math.floor(rnd() * xs.length)] : undefined);
	const S = (t: number) => Math.round(t * SR);

	// ---------- runs of the same world mood ----------
	type Run = {mood: AudioMood; fam: Family; world: string; a: number; b: number};
	const runs: Run[] = [];
	j.landmarks.forEach((l, i) => {
		const a = i === 0 ? plan.storyStart : plan.passTimes[i - 1];
		const b = i === j.landmarks.length - 1 ? plan.endCardStart : plan.passTimes[i];
		const fam = worldFamily(l.world);
		const mood = deepMood(l.world) ?? MOOD[fam];
		const last = runs[runs.length - 1];
		if (last && last.mood === mood && last.fam === fam) last.b = b;
		else runs.push({mood, fam, world: l.world, a, b});
	});
	// Escalation drives intensity: faster change = more intense; rises into dramatic passes
	const intensityAt = (t: number) => {
		const s = plan.state(t);
		let k = 0.3 + 0.45 * Math.min(1, s.flowSpeed / 3.5);
		j.landmarks.forEach((l, i) => {
			const d = plan.passTimes[i] - t;
			if (l.dramatic && d > -2 && d < 8) k += 0.3 * (d > 0 ? 1 - d / 8 : 1 + d / 2);
		});
		if (s.phase === 'outro') k *= Math.max(0.3, 1 - (t - plan.lastPass) / 25);
		return Math.min(1, k);
	};
	runs.forEach((r, i) => {
		const a = Math.max(plan.storyStart - 0.5, r.a - 1.5);
		const b = Math.min(plan.endCardStart + 1, r.b + 1.5);
		const buf = drone({mood: r.mood, root, seconds: b - a, seed: seed * 31 + i, intensity: (t) => intensityAt(a + t)});
		addFaded(master, buf, S(a), 0.85, 1.8);
	});
	// Hook: a tense flash-forward bed
	addFaded(master, drone({mood: 'chaos', root, seconds: HOOK_SEC + 0.6, seed: seed + 5, intensity: () => 0.85}), 0, 0.8, 0.4);
	// The Quick Bet: a quiet, suspended bed
	if (plan.hasBet) addFaded(master, drone({mood: 'eerie', root, seconds: plan.stingStart - HOOK_SEC + 1, seed: seed + 7, intensity: () => 0.35}), S(HOOK_SEC - 0.3), 0.55, 0.6);
	// End card
	addFaded(master, drone({mood: 'calm', root, seconds: END_CARD_SEC, seed: seed + 999, intensity: () => 0.3}), S(plan.endCardStart), 0.6, 2.5);

	// ---------- ambience per family, louder with speed ----------
	const famRuns: {fam: Family; a: number; b: number}[] = [];
	runs.forEach((r) => {
		const last = famRuns[famRuns.length - 1];
		if (last && last.fam === r.fam) last.b = r.b;
		else famRuns.push({fam: r.fam, a: r.a, b: r.b});
	});
	famRuns.forEach((r) => {
		for (const [type, g] of AMB[r.fam]) {
			const a = Math.max(0, r.a - 1);
			const b = r.b + 1;
			const k = (plan.state(a + 2).flowSpeed + plan.state(b - 2).flowSpeed) / 7;
			const proc = ambience(type as never, b - a, hashSeed(`${seed}-${type}-${a}`), Math.min(1, 0.4 + k));
			const file = pick(lib.sfxFor[type as keyof typeof lib.sfxFor] ?? []);
			if (file) {
				try {
					addFaded(master, loopTo(load(file), S(b - a)), S(a), g * 0.6, 2);
					files.push(file);
				} catch (e) {
					log.warn(`Could not use ${file}: ${(e as Error).message}`);
				}
			}
			addFaded(master, proc, S(a), g * (file ? 0.45 : 0.9), 2);
		}
	});

	// ---------- Reality Checks: everything ducks while the stamp is up ----------
	for (const rc of [...plan.realityChecks, ...plan.twists]) {
		const a = S(rc.start - 0.1);
		const b = S(rc.end + 0.3);
		for (let i = Math.max(0, a); i < Math.min(total, b); i++) {
			const u = (i - a) / (b - a);
			const amt = Math.min(1, u * 12, (1 - u) * 6);
			const g = 1 - 0.65 * amt;
			master.L[i] *= g;
			master.R[i] *= g;
		}
	}

	// ---------- cues ----------
	const fx = cfg.audio.sfxLevel;
	const put = (kind: Parameters<typeof cue>[0], at: number, o: {seconds?: number; intensity?: number; gain?: number; alignHit?: boolean} = {}) => {
		const {buf, hit} = cue(kind, hashSeed(`${seed}-${kind}-${at}`), o);
		const off = S(at) - (o.alignHit === false ? 0 : hit);
		const g = (o.gain ?? 1) * fx;
		addInto(master, buf, off, g);
		addInto(send, buf, off, g * 0.5);
	};
	put('hit', 0.75, {intensity: 0.8, gain: 0.7});
	put('whoosh', HOOK_SEC - 0.2, {gain: 0.6, seconds: 1});
	put('sting', plan.stingStart + 0.8, {gain: 0.85});
	let cues = 3;
	if (plan.hasBet) {
		[0, 1, 2].forEach((i) => put('tick', HOOK_SEC + 1.55 + i * 0.55, {gain: 0.55}));
		put('whoosh', plan.stingStart - 0.2, {gain: 0.5, seconds: 0.9});
		// The answer: a short riser into a hit when the right option lights up
		put('riser', plan.answerStart + 1.85, {seconds: 1.8, intensity: 0.6});
		put('hit', plan.answerStart + 1.85, {intensity: 0.8, gain: 0.8});
		cues += 6;
	}
	// The Big Picture: a long whoosh out, a swell under the twist line, a whoosh back in
	for (const w of plan.twists) {
		put('whoosh', w.start + 0.3, {gain: 0.6, seconds: 1.6});
		put('swell', w.start + 3.2, {seconds: 4, gain: 0.7, alignHit: false});
		put('whoosh', w.end - 0.3, {gain: 0.45, seconds: 1});
		cues += 3;
	}
	for (const rc of plan.realityChecks) {
		put('glitch', rc.start, {alignHit: false, gain: 0.45});
		put('hit', rc.start + 0.1, {intensity: 0.9, gain: 0.85});
		put('whoosh', rc.end - 0.1, {gain: 0.45, seconds: 0.8});
		cues += 3;
	}
	j.landmarks.forEach((l, i) => {
		const t = plan.passTimes[i];
		const speedy = Math.min(1, plan.state(t).flowSpeed / 3.5);
		put('whoosh', t, {gain: 0.45 + 0.35 * speedy, seconds: 1.4 - 0.6 * speedy});
		cues++;
		if (l.dramatic) {
			put('riser', t, {seconds: 4, intensity: 0.7});
			put('boom', t, {intensity: 0.9, gain: 0.8});
			cues += 2;
		}
	});
	// A soft swell under the ending captions
	put('swell', plan.lastPass + 3, {seconds: 6, gain: 0.6, alignHit: false});

	// ---------- music (optional) ----------
	const music = pick(lib.musicFor.awe ?? []) ?? pick(lib.music);
	if (music) {
		try {
			const a = plan.storyStart - 0.5;
			const b = plan.endCardStart + END_CARD_SEC;
			addFaded(master, loopTo(load(music), S(b - a)), S(a), cfg.audio.musicLevel * 0.5, 3);
			files.push(music);
		} catch (e) {
			log.warn(`Could not use music ${music}: ${(e as Error).message}`);
		}
	}

	new Reverb(0.86, 0.3).process(send.L, send.R, master.L, master.R, 0.9);
	const fo = S(1.5);
	for (let i = total - fo; i < total; i++) {
		const g = Math.sin((Math.PI / 2) * ((total - i) / fo));
		master.L[i] *= g;
		master.R[i] *= g;
	}
	const r = normalize(master, cfg.audio.targetLufs, cfg.audio.truePeakDb - 1.0);
	const pre = outWav.replace(/\.wav$/, '.premaster.wav');
	writeWav(pre, master as Stereo);
	masterLoudness(pre, outWav, cfg.audio.targetLufs, cfg.audio.truePeakDb);
	fs.rmSync(pre, {force: true});
	const used = [...new Set(files)];
	return {lufs: r.lufs, peakDb: r.peakDb, seconds: total / SR, cues, filesUsed: used, proceduralOnly: used.length === 0};
};
