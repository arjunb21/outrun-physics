/**
 * The LIFE soundtrack: the narration, a quiet bed of each place's sound
 * (street traffic, park birds, the bus), small cartoon effects (a whoosh into
 * every scene, a hit for pop-ups, the beat's own effect) and the channel's
 * sting on the end card. No music. Mastered to -14 LUFS.
 */
import fs from 'node:fs';
import path from 'node:path';
import type {LifeStoryboard, Setting} from '../../src/life/schema';
import {planLife} from '../../src/life/plan';
import {SR, addInto, hashSeed, stereo} from '../audio/dsp';
import {ambience, cue} from '../audio/synth';
import {normalize} from '../audio/loudness';
import {decodeAudio, writeWav} from '../audio/wav';
import {masterLoudness} from '../audio/master';
import {addFaded} from '../audio/mixer';
import {loadConfig} from '../util/config';

const AMBIENCE: Partial<Record<Setting, {kind: Parameters<typeof ambience>[0]; gain: number}>> = {
	street: {kind: 'city', gain: 0.22},
	park: {kind: 'birds', gain: 0.25},
	bus: {kind: 'rumble', gain: 0.18},
	cafeteria: {kind: 'city', gain: 0.12},
	gym: {kind: 'wind', gain: 0.08},
};

const SFX: Record<string, Parameters<typeof cue>[0]> = {pop: 'hit', whoosh: 'whoosh', ding: 'tick', boing: 'drop', thud: 'thud', tick: 'tick', gasp: 'swell', bell: 'glitch'};

export const buildLifeSoundtrack = (sb: LifeStoryboard, voiceDir: string, outWav: string) => {
	const cfg = loadConfig();
	const p = planLife(sb);
	const total = Math.ceil(p.totalSec * SR);
	const master = stereo(total);
	const S = (t: number) => Math.round(t * SR);
	const seed = sb.meta.seed;
	// the narration
	for (const n of p.narration) addInto(master, decodeAudio(path.join(voiceDir, `${n.id}.wav`)), S(n.at), 1);
	// each place's quiet sound
	for (const s of p.scenes) {
		const a = AMBIENCE[s.scene.setting];
		if (a) addFaded(master, ambience(a.kind, s.end - s.start + 0.5, hashSeed(`${seed}-${s.scene.id}`), 0.5), S(s.start), a.gain, 0.6);
	}
	const fx = cfg.audio.sfxLevel * 0.5;
	let cues = 0;
	const put = (kind: Parameters<typeof cue>[0], at: number, o: {seconds?: number; intensity?: number; gain?: number; alignHit?: boolean} = {}) => {
		const {buf, hit} = cue(kind, hashSeed(`${seed}-${kind}-${at}`), o);
		addInto(master, buf, S(at) - (o.alignHit === false ? 0 : hit), (o.gain ?? 1) * fx);
		cues++;
	};
	put('hit', 0.6, {intensity: 0.5, gain: 0.5});
	for (const s of p.scenes) {
		put('whoosh', s.start + 0.25, {seconds: 0.8, gain: 0.45});
		for (const b of s.beats) {
			if (b.beat.pop) put('hit', b.start + 0.2, {intensity: 0.45, gain: 0.55});
			const k = SFX[b.beat.sfx];
			if (k) put(k, b.start + 0.15, {seconds: 1, intensity: 0.4, gain: 0.4, alignHit: k !== 'swell'});
		}
	}
	put('whoosh', p.ask.start + 0.2, {seconds: 0.8, gain: 0.45});
	put('sting', p.endCardStart + 0.8, {gain: 0.7});
	const fo = S(1.5);
	for (let i = total - fo; i < total; i++) {
		const g = Math.sin((Math.PI / 2) * ((total - i) / fo));
		master.L[i] *= g;
		master.R[i] *= g;
	}
	const r = normalize(master, cfg.audio.targetLufs, cfg.audio.truePeakDb - 1.5);
	const pre = outWav.replace(/\.wav$/, '.premaster.wav');
	writeWav(pre, master);
	masterLoudness(pre, outWav, cfg.audio.targetLufs, cfg.audio.truePeakDb - 1);
	fs.rmSync(pre, {force: true});
	return {lufs: r.lufs, peakDb: r.peakDb, seconds: total / SR, cues};
};
