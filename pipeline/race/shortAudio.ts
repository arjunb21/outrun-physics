/**
 * Soundtrack for the vertical race Short, timed to the Short's own clock:
 * a tension bed that climbs through the race, a countdown, a riser + boom on
 * every lead change, whooshes on the leader's checkpoints, a big finish and
 * a calm end card. Procedural only, mastered to -14 LUFS.
 */
import fs from 'node:fs';
import type {RaceStoryboard} from '../../src/race/schema';
import {planRaceShort, SHORT, type ShortVariant} from '../../src/race/shortPlan';
import {worldFamily} from '../../src/journey/worlds/families';
import {Reverb, SR, addInto, hashSeed, stereo} from '../audio/dsp';
import {ambience, cue, drone} from '../audio/synth';
import {normalize} from '../audio/loudness';
import {writeWav} from '../audio/wav';
import {masterLoudness} from '../audio/master';
import {addFaded} from '../audio/mixer';
import {beat} from '../audio/beat';
import {loadConfig} from '../util/config';
import {measureLoudness} from '../qa/probe';

export const buildRaceShortSoundtrack = (sb: RaceStoryboard, variant: ShortVariant, outWav: string) => {
	const cfg = loadConfig();
	const sp = planRaceShort(sb, variant);
	const total = Math.ceil(sp.totalSec * SR);
	const master = stereo(total);
	const send = stereo(total);
	const seed = sb.meta.seed + (variant === 'tease' ? 17 : 0);
	const root = [36, 38, 40, 41, 43, 45][sb.meta.seed % 6];
	const S = (t: number) => Math.round(t * SR);
	const raceLen = sp.raceEnd - sp.raceStart;
	const intensity = (t: number) => {
		let k = 0.45 + 0.5 * Math.min(1, Math.max(0, (t - sp.raceStart) / raceLen));
		for (const l of sp.leads) {
			const d = l.t - t;
			if (d > -1 && d < 4) k += 0.3 * (d > 0 ? 1 - d / 4 : 1 + d);
		}
		return Math.min(1, k);
	};
	// Intro bed, race bed, end bed
	addFaded(master, drone({mood: 'eerie', root, seconds: sp.raceStart + 0.8, seed: seed + 7, intensity: () => 0.45}), 0, 0.7, 0.2);
	addFaded(master, drone({mood: 'tension', root, seconds: raceLen + 1.2, seed: seed * 31, intensity: (t) => intensity(sp.raceStart + t)}), S(sp.raceStart - 0.1), 0.5, 0.8);
	addInto(master, beat({seconds: sp.totalSec, start: sp.raceStart, end: sp.raceEnd, bpmStart: 118, bpmEnd: 134, root: root + 12, seed: seed * 7 + 3, energy: (t) => intensity(t), drops: [sp.raceStart, ...sp.leads.map((l) => l.t)], mutes: []}), 0, 0.62);
	const endFrom = variant !== 'tease' ? sp.finishStart : sp.outroStart;
	addFaded(master, drone({mood: variant === 'tease' ? 'chaos' : 'calm', root, seconds: sp.totalSec - endFrom, seed: seed + 999, intensity: () => (variant === 'tease' ? 0.7 : 0.35)}), S(endFrom), 0.6, 1.2);
	// Ambience follows the leader's world, in 6 s blocks
	for (let t = sp.raceStart; t < sp.raceEnd; t += 6) {
		const st = sp.state(t + 3);
		const fam = worldFamily(st.racers[st.leader].world);
		const type = fam === 'road' || fam === 'air' ? 'wind' : fam === 'shaft' ? 'rumble' : fam === 'sea' ? 'underwater' : 'space';
		addFaded(master, ambience(type as never, 7, hashSeed(`${seed}-${type}-${t}`), 0.5), S(t), 0.45, 0.8);
	}
	const fx = cfg.audio.sfxLevel;
	let cues = 0;
	const put = (kind: Parameters<typeof cue>[0], at: number, o: {seconds?: number; intensity?: number; gain?: number; alignHit?: boolean} = {}) => {
		const {buf, hit} = cue(kind, hashSeed(`${seed}-${kind}-${at}`), o);
		const off = S(at) - (o.alignHit === false ? 0 : hit);
		addInto(master, buf, Math.max(0, off), (o.gain ?? 1) * fx);
		addInto(send, buf, Math.max(0, off), (o.gain ?? 1) * fx * 0.5);
		cues++;
	};
	// Hook: the frozen lead change lands with a boom, then a rewind glitch into the start line
	put('hit', 0.05, {intensity: 0.85, gain: 0.8});
	put('boom', 0.08, {intensity: 0.9, gain: 0.8});
	put('glitch', sp.hookSec - 0.55, {alignHit: false, gain: 0.5});
	put('whoosh', sp.hookSec - 0.25, {gain: 0.55, seconds: 0.8});
	[3, 2, 1].forEach((k) => put('tick', sp.raceStart - k, {gain: 0.6}));
	put('boom', sp.raceStart, {intensity: 0.8, gain: 0.8});
	put('whoosh', sp.raceStart + 0.05, {gain: 0.6, seconds: 1});
	for (const tst of sp.toasts) put('whoosh', tst.start, {gain: 0.4, seconds: 0.9});
	for (const l of sp.leads) {
		put('riser', l.t, {seconds: 2, intensity: 0.75});
		put('boom', l.t, {intensity: 0.95, gain: 0.9});
	}
	if (variant !== 'tease') {
		put('riser', sp.finishStart, {seconds: 3.2, intensity: 0.95});
		put('boom', sp.finishStart, {intensity: 1, gain: 1});
		put('swell', sp.finishStart + 0.4, {seconds: 4, gain: 0.7, alignHit: false});
		put('sting', sp.outroStart + 0.5, {gain: 0.8});
	} else {
		put('riser', sp.outroStart, {seconds: 2.4, intensity: 0.9});
		put('hit', sp.outroStart, {intensity: 1, gain: 0.95});
		put('sting', sp.outroStart + 1.2, {gain: 0.75});
	}
	new Reverb(0.82, 0.3).process(send.L, send.R, master.L, master.R, 0.85);
	// short fade: the picture loops back to the hook frame, so the sound should not die away
	const fo = S(0.35);
	for (let i = total - fo; i < total; i++) {
		const g = Math.sin((Math.PI / 2) * ((total - i) / fo));
		master.L[i] *= g;
		master.R[i] *= g;
	}
	// Short, punchy mixes need more limiter passes than normalize's default three to reach the target
	let r = normalize(master, cfg.audio.targetLufs + 0.3, cfg.audio.truePeakDb - 2.5);
	for (let k = 0; k < 4 && r.lufs < cfg.audio.targetLufs - 0.2; k++) r = normalize(master, cfg.audio.targetLufs + 0.3, cfg.audio.truePeakDb - 2.5);
	// The limiter above already holds the peaks, so a short clip skips the ffmpeg
	// loudnorm pass (it pulls punchy clips about 1 dB under target); it is only
	// used as a fallback if the true peak still comes out too hot.
	writeWav(outWav, master);
	const m = measureLoudness(outWav);
	if (m && m.truePeakDb > cfg.audio.truePeakDb - 2) {
		const pre = outWav.replace(/\.wav$/, '.premaster.wav');
		fs.renameSync(outWav, pre);
		// the beat's transients gain ~2 dB in AAC encoding, so master with extra headroom
	masterLoudness(pre, outWav, cfg.audio.targetLufs, cfg.audio.truePeakDb - 2);
		fs.rmSync(pre, {force: true});
	}
	void SHORT;
	return {lufs: r.lufs, peakDb: r.peakDb, seconds: total / SR, cues};
};
