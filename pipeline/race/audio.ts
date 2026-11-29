/**
 * The race soundtrack, in sync with the simulated race: a tension bed that
 * builds towards the finish and swells into lead changes, wind/space
 * ambience following the leader's world, a whoosh when the leader passes a
 * checkpoint, a riser + boom on every lead change, a big finish, the bet,
 * Reality Checks and Big Pictures. Mastered to -14 LUFS.
 */
import fs from 'node:fs';
import type {RaceStoryboard} from '../../src/race/schema';
import {planRace} from '../../src/race/plan';
import {END_CARD_SEC, HOOK_SEC} from '../../src/journey/plan';
import {worldFamily} from '../../src/journey/worlds/families';
import {Reverb, SR, addInto, hashSeed, stereo} from '../audio/dsp';
import {ambience, cue, drone} from '../audio/synth';
import {normalize} from '../audio/loudness';
import {writeWav} from '../audio/wav';
import {masterLoudness} from '../audio/master';
import {addFaded} from '../audio/mixer';
import {beat} from '../audio/beat';
import {loadConfig} from '../util/config';

export const buildRaceSoundtrack = (sb: RaceStoryboard, outWav: string) => {
	const cfg = loadConfig();
	const p = planRace(sb);
	const total = Math.ceil(p.totalSec * SR);
	const master = stereo(total);
	const send = stereo(total);
	const seed = sb.meta.seed;
	const root = [36, 38, 40, 41, 43, 45][seed % 6];
	const S = (t: number) => Math.round(t * SR);
	// Tension bed: rises through the race, leans into each lead change
	const intensity = (t: number) => {
		let k = 0.35 + 0.45 * Math.min(1, (t - p.storyStart) / p.raceSec);
		for (const e of p.leadEvents) {
			const d = e.t - t;
			if (d > -2 && d < 8) k += 0.3 * (d > 0 ? 1 - d / 8 : 1 + d / 2);
		}
		if (t > p.raceEnd) k *= Math.max(0.3, 1 - (t - p.raceEnd) / 20);
		return Math.min(1, k);
	};
	const a0 = p.storyStart - 0.5;
	addFaded(master, drone({mood: 'tension', root, seconds: p.endCardStart - a0 + 1, seed: seed * 31, intensity: (t) => intensity(a0 + t)}), S(a0), 0.5, 1.8);
	// The driving beat: 100 -> 128 BPM over the race, a drop on every lead change
	addInto(master, beat({seconds: p.totalSec, start: p.storyStart, end: p.raceEnd, bpmStart: 100, bpmEnd: 128, root: root + 12, seed: seed * 7 + 3, energy: (t) => intensity(t), drops: p.leadEvents.map((e) => e.t), mutes: [...p.realityChecks, ...p.twists]}), 0, 0.62);
	addFaded(master, drone({mood: 'chaos', root, seconds: HOOK_SEC + 0.6, seed: seed + 5, intensity: () => 0.85}), 0, 0.8, 0.4);
	addFaded(master, drone({mood: 'eerie', root, seconds: p.stingStart - HOOK_SEC + 1, seed: seed + 7, intensity: () => 0.35}), S(HOOK_SEC - 0.3), 0.55, 0.6);
	addFaded(master, drone({mood: 'calm', root, seconds: END_CARD_SEC, seed: seed + 999, intensity: () => 0.3}), S(p.endCardStart), 0.6, 2.5);
	// Ambience follows the leader's world family, in 20 s blocks
	for (let t = p.storyStart; t < p.raceEnd; t += 20) {
		const st = p.state(t + 10);
		const fam = worldFamily(st.racers[st.leader].world);
		const type = fam === 'road' || fam === 'air' ? 'wind' : fam === 'shaft' ? 'rumble' : fam === 'sea' ? 'underwater' : 'space';
		addFaded(master, ambience(type as never, 21, hashSeed(`${seed}-${type}-${t}`), 0.6), S(t), 0.5, 1.5);
	}
	// Duck under Reality Checks and Big Pictures
	for (const w of [...p.realityChecks, ...p.twists]) {
		const a = S(w.start - 0.1);
		const b = S(w.end + 0.3);
		for (let i = Math.max(0, a); i < Math.min(total, b); i++) {
			const u = (i - a) / (b - a);
			const g = 1 - 0.65 * Math.min(1, u * 12, (1 - u) * 6);
			master.L[i] *= g;
			master.R[i] *= g;
		}
	}
	const fx = cfg.audio.sfxLevel;
	let cues = 0;
	const put = (kind: Parameters<typeof cue>[0], at: number, o: {seconds?: number; intensity?: number; gain?: number; alignHit?: boolean} = {}) => {
		const {buf, hit} = cue(kind, hashSeed(`${seed}-${kind}-${at}`), o);
		const off = S(at) - (o.alignHit === false ? 0 : hit);
		addInto(master, buf, off, (o.gain ?? 1) * fx);
		addInto(send, buf, off, (o.gain ?? 1) * fx * 0.5);
		cues++;
	};
	put('hit', 0.75, {intensity: 0.8, gain: 0.7});
	[0, 1, 2].slice(0, sb.race.racers.length).forEach((i) => put('tick', HOOK_SEC + 1.55 + i * 0.55, {gain: 0.55}));
	put('sting', p.stingStart + 0.8, {gain: 0.85});
	put('boom', p.storyStart + 0.1, {intensity: 0.7, gain: 0.6});
	for (const e of p.events) {
		if (e.kind === 'pass' && p.state(e.t).leader === e.racer) put('whoosh', e.t, {gain: 0.45, seconds: 1});
		if (e.kind === 'lead') {
			put('riser', e.t, {seconds: 3, intensity: 0.7});
			put('boom', e.t, {intensity: 0.9, gain: 0.85});
		}
	}
	put('riser', p.raceEnd, {seconds: 5, intensity: 0.9});
	put('boom', p.raceEnd, {intensity: 1, gain: 0.95});
	put('swell', p.raceEnd + 1, {seconds: 6, gain: 0.7, alignHit: false});
	put('riser', p.answerStart + 1.85, {seconds: 1.8, intensity: 0.6});
	put('hit', p.answerStart + 1.85, {intensity: 0.8, gain: 0.8});
	for (const w of p.twists) {
		put('whoosh', w.start + 0.3, {gain: 0.6, seconds: 1.6});
		put('swell', w.start + 3.2, {seconds: 4, gain: 0.7, alignHit: false});
	}
	for (const rc of p.realityChecks) {
		put('glitch', rc.start, {alignHit: false, gain: 0.45});
		put('hit', rc.start + 0.1, {intensity: 0.9, gain: 0.85});
	}
	new Reverb(0.86, 0.3).process(send.L, send.R, master.L, master.R, 0.9);
	const fo = S(1.5);
	for (let i = total - fo; i < total; i++) {
		const g = Math.sin((Math.PI / 2) * ((total - i) / fo));
		master.L[i] *= g;
		master.R[i] *= g;
	}
	const r = normalize(master, cfg.audio.targetLufs, cfg.audio.truePeakDb - 2.5);
	const pre = outWav.replace(/\.wav$/, '.premaster.wav');
	writeWav(pre, master);
	// the beat's transients gain ~2 dB in AAC encoding, so master with extra headroom
	masterLoudness(pre, outWav, cfg.audio.targetLufs, cfg.audio.truePeakDb - 2);
	fs.rmSync(pre, {force: true});
	return {lufs: r.lufs, peakDb: r.peakDb, seconds: total / SR, cues, filesUsed: [] as string[], proceduralOnly: true};
};
