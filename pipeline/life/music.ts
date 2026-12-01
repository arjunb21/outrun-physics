/**
 * Light background music for the LIFE series, generated in code (free and
 * original): soft marimba-like plucks, a warm pad, a gentle bass and, for the
 * upbeat moods, a quiet shaker. Each scene's mood picks the mode, tempo, chords
 * and rhythm; scenes crossfade; a pop-up gets a small rising chime. The whole
 * bed dips under the narration (ducking), so the voice always leads.
 * The video's key is fixed (from its seed), so the moods sound like one score.
 */
import type {Mood} from '../../src/life/schema';
import {Biquad, SR, midiToHz, prng, stereo, whiteNoise, type Stereo} from '../audio/dsp';

type Style = {
	bpm: number;
	minor: boolean;
	/** Chord roots as scale degrees (0-6), one per bar */
	prog: number[];
	/** Plucks per beat, the pattern of chord tones (-1 = rest), octave offset */
	pluck: {perBeat: number; pattern: number[]; octave: number; gain: number; staccato: boolean};
	pad: number;
	bass: number;
	shaker: number;
};

const STYLES: Record<Mood, Style> = {
	cheerful: {bpm: 108, minor: false, prog: [0, 4, 5, 3], pluck: {perBeat: 2, pattern: [0, 2, 1, 2, 0, 2, 1, 3], octave: 1, gain: 0.5, staccato: false}, pad: 0.3, bass: 0.45, shaker: 0.12},
	curious: {bpm: 94, minor: false, prog: [0, 1, 3, 0], pluck: {perBeat: 2, pattern: [0, -1, 2, 1, -1, 2, 3, -1], octave: 1, gain: 0.5, staccato: true}, pad: 0.25, bass: 0.35, shaker: 0},
	sneaky: {bpm: 90, minor: true, prog: [0, 5, 0, 4], pluck: {perBeat: 2, pattern: [-1, 0, -1, 2, -1, 0, 1, -1], octave: 0, gain: 0.55, staccato: true}, pad: 0.15, bass: 0.5, shaker: 0},
	tense: {bpm: 100, minor: true, prog: [0, 5, 3, 4], pluck: {perBeat: 4, pattern: [0, 0, 2, 0, 0, 0, 1, 0], octave: 0, gain: 0.35, staccato: true}, pad: 0.4, bass: 0.5, shaker: 0},
	sad: {bpm: 70, minor: true, prog: [0, 5, 2, 6], pluck: {perBeat: 1, pattern: [0, 2, 1, -1], octave: 1, gain: 0.45, staccato: false}, pad: 0.5, bass: 0.3, shaker: 0},
	triumphant: {bpm: 116, minor: false, prog: [0, 4, 3, 4], pluck: {perBeat: 2, pattern: [0, 1, 2, 3, 2, 1, 2, 3], octave: 1, gain: 0.5, staccato: false}, pad: 0.45, bass: 0.5, shaker: 0.14},
	calm: {bpm: 78, minor: false, prog: [0, 5, 3, 4], pluck: {perBeat: 1, pattern: [0, 2, 1, 2], octave: 1, gain: 0.4, staccato: false}, pad: 0.45, bass: 0.3, shaker: 0},
	epic: {bpm: 100, minor: true, prog: [0, 5, 2, 6], pluck: {perBeat: 2, pattern: [0, 2, 3, 2, 0, 2, 3, 1], octave: 0, gain: 0.4, staccato: false}, pad: 0.55, bass: 0.55, shaker: 0.08},
	silly: {bpm: 120, minor: false, prog: [0, 5, 1, 4], pluck: {perBeat: 2, pattern: [0, -1, 2, -1, 3, -1, 2, -1], octave: 1, gain: 0.45, staccato: true}, pad: 0.15, bass: 0.4, shaker: 0.08},
	night: {bpm: 64, minor: false, prog: [0, 2, 3, 0], pluck: {perBeat: 1, pattern: [2, 1, 0, -1], octave: 2, gain: 0.35, staccato: false}, pad: 0.45, bass: 0.2, shaker: 0},
};

/** Each mood's loudness relative to the others (dB), after levelling */
const MOOD_DB: Record<Mood, number> = {cheerful: 0, curious: -1, sneaky: -1, tense: 0, sad: -2, triumphant: 1, calm: -2, epic: 1, silly: -1, night: -3};
const TARGET_DB = -19;

const MAJOR = [0, 2, 4, 5, 7, 9, 11];
const MINOR = [0, 2, 3, 5, 7, 8, 10];

/** A chord (MIDI notes) on a scale degree: root, third, fifth, seventh. */
const chord = (root: number, deg: number, minor: boolean) => {
	const sc = minor ? MINOR : MAJOR;
	const at = (k: number) => root + sc[(deg + k) % 7] + 12 * Math.floor((deg + k) / 7);
	return [at(0), at(2), at(4), at(6)];
};

/** A marimba-like pluck: sine + a soft 4th partial, fast decay. */
const pluckInto = (out: Float32Array, at: number, hz: number, gain: number, short: boolean) => {
	const n = Math.round((short ? 0.35 : 0.9) * SR);
	const decay = short ? 11 : 4.5;
	for (let i = 0; i < n && at + i < out.length; i++) {
		if (at + i < 0) continue;
		const t = i / SR;
		const env = Math.min(1, t / 0.004) * Math.exp(-t * decay);
		out[at + i] += gain * env * (Math.sin(2 * Math.PI * hz * t) + 0.22 * Math.sin(2 * Math.PI * hz * 4 * t) * Math.exp(-t * 18));
	}
};

/** A warm pad chord: three slightly detuned sines per note, slow swell. */
const padInto = (out: Float32Array, at: number, notes: number[], seconds: number, gain: number) => {
	const n = Math.round(seconds * SR);
	const hz = notes.slice(0, 3).flatMap((m) => [midiToHz(m) * 0.997, midiToHz(m), midiToHz(m) * 1.003]);
	const g = gain / hz.length;
	for (let i = 0; i < n && at + i < out.length; i++) {
		if (at + i < 0) continue;
		const t = i / SR;
		const env = Math.min(1, t / 0.6) * Math.min(1, (seconds - t) / 0.5);
		let v = 0;
		for (const f of hz) v += Math.sin(2 * Math.PI * f * t);
		out[at + i] += g * env * v;
	}
};

const bassInto = (out: Float32Array, at: number, hz: number, seconds: number, gain: number) => {
	const n = Math.round(seconds * SR);
	for (let i = 0; i < n && at + i < out.length; i++) {
		if (at + i < 0) continue;
		const t = i / SR;
		const env = Math.min(1, t / 0.01) * Math.exp(-t * 1.6) * Math.min(1, (seconds - t) / 0.05);
		out[at + i] += gain * env * (Math.sin(2 * Math.PI * hz * t) + 0.15 * Math.sin(4 * Math.PI * hz * t));
	}
};

/** One stretch of music in one mood, from `start` to `end` seconds (bars from `start`). */
const section = (o: {mood: Mood; start: number; end: number; key: number; seed: number}): Stereo => {
	const st = STYLES[o.mood];
	const total = Math.ceil((o.end - o.start + 1.5) * SR);
	const out = stereo(total);
	const mono = new Float32Array(total);
	const hats = new Float32Array(total);
	const beat = 60 / st.bpm;
	const bar = beat * 4;
	const rnd = prng(o.seed);
	const len = o.end - o.start;
	const bars = Math.ceil(len / bar);
	for (let b = 0; b < bars; b++) {
		const t0 = b * bar;
		const c = chord(o.key, st.prog[b % st.prog.length], st.minor);
		const S = (t: number) => Math.round(t * SR);
		if (st.pad) padInto(mono, S(t0), c.map((m) => m + 12), Math.min(bar + 0.4, len - t0 + 0.6), st.pad * 0.5);
		if (st.bass) {
			bassInto(mono, S(t0), midiToHz(c[0] - 12), beat * 2, st.bass * 0.6);
			bassInto(mono, S(t0 + beat * 2), midiToHz((b % 2 ? c[2] : c[0]) - 12), beat * 2, st.bass * 0.5);
		}
		const steps = st.pluck.perBeat * 4;
		for (let k = 0; k < steps; k++) {
			const tone = st.pluck.pattern[k % st.pluck.pattern.length];
			const t = t0 + (k * beat) / st.pluck.perBeat;
			if (tone < 0 || t > len) continue;
			const vel = 0.8 + 0.2 * rnd() + (k % st.pluck.perBeat === 0 ? 0.1 : 0);
			pluckInto(mono, S(t), midiToHz(c[tone] + 12 * st.pluck.octave), st.pluck.gain * vel * 0.5, st.pluck.staccato);
		}
		if (st.shaker) {
			const nb = Math.round(0.05 * SR);
			for (let k = 0; k < 8; k++) {
				const at = S(t0 + (k * beat) / 2);
				const nz = whiteNoise(nb, rnd);
				for (let i = 0; i < nb && at + i < total; i++) hats[at + i] += nz[i] * st.shaker * (k % 2 ? 0.6 : 1) * Math.exp(-(i / SR) * 70);
			}
		}
	}
	new Biquad('highpass', 6000).run(hats);
	const lp = new Biquad('lowpass', 5200);
	lp.run(mono);
	let e = 0;
	for (let i = 0; i < total; i++) {
		out.L[i] = mono[i] + hats[i] * 0.8;
		out.R[i] = mono[i] + hats[i] * 1.1;
		e += out.L[i] * out.L[i];
	}
	// level every mood to the same loudness, plus its small offset
	const rms = Math.sqrt(e / total) || 1e-9;
	const g = 10 ** ((TARGET_DB + MOOD_DB[o.mood]) / 20) / rms;
	for (let i = 0; i < total; i++) {
		out.L[i] *= g;
		out.R[i] *= g;
	}
	return out;
};

/**
 * The whole score: one section per stretch (title, each scene, the ask), with
 * 1.2 s crossfades, a rising chime on every pop-up, and ducking under `voice`.
 */
export const lifeScore = (o: {
	total: number;
	key: number;
	seed: number;
	stretches: {mood: Mood; start: number; end: number}[];
	chimes: number[];
	voice: Stereo;
	level: number;
}): Stereo => {
	const out = stereo(o.total);
	const X = 1.2;
	o.stretches.forEach((s, i) => {
		const sec = section({mood: s.mood, start: s.start, end: s.end + X, key: o.key, seed: o.seed + i * 101});
		const a = Math.round(s.start * SR);
		const b = Math.min(o.total, Math.round((s.end + X) * SR), a + sec.L.length);
		const fade = X * SR;
		for (let k = Math.max(0, a); k < b; k++) {
			const g = Math.min(1, i === 0 ? 1 : (k - a) / fade + 0.0001, (b - k) / fade);
			out.L[k] += sec.L[k - a] * Math.max(0, g);
			out.R[k] += sec.R[k - a] * Math.max(0, g);
		}
	});
	// a small rising chime on each pop-up (three notes up the major chord, high)
	const chime = new Float32Array(o.total);
	for (const t of o.chimes) [0, 4, 7].forEach((d, j) => pluckInto(chime, Math.round((t + j * 0.07) * SR), midiToHz(o.key + 24 + d), 0.28, false));
	// ducking: follow the narration's level (fast attack, slow release)
	let env = 0;
	const att = 1 - Math.exp(-1 / (0.02 * SR));
	const rel = 1 - Math.exp(-1 / (0.35 * SR));
	for (let i = 0; i < o.total; i++) {
		const v = Math.abs(o.voice.L[i]);
		env += (v > env ? att : rel) * (v - env);
		const duck = 1 - 0.75 * Math.min(1, env / 0.08);
		out.L[i] = (out.L[i] * duck + chime[i] * 0.9) * o.level;
		out.R[i] = (out.R[i] * duck + chime[i] * 0.9) * o.level;
	}
	return out;
};
