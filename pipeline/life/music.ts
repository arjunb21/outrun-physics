/**
 * Background music for the LIFE series: SYNTHWAVE, generated in code (free and
 * original). Since 2026-12-01 evening; the first version (marimba plucks) was
 * too giddy and goofy.
 *
 *  - pad:  detuned saw chords through a low-pass filter that slowly opens
 *  - bass: a saw bass pulsing in eighths, pumping like a sidechain
 *  - arp:  a square-ish arpeggio over the chord, with a dotted-eighth echo
 *  - drums (only the high-energy moods): a soft kick, a gated-reverb snare
 *
 * Each scene's MOOD shifts the music with the story: the mode and chords, how
 * bright the filter is, how busy the arpeggio is, and whether the drums play.
 * The tempo stays near 92 BPM so the score feels like one piece; scenes
 * crossfade, every mood is levelled, and the whole bed dips under the voice.
 */
import type {Mood} from '../../src/life/schema';
import {Biquad, Reverb, SR, midiToHz, prng, stereo, whiteNoise, type Stereo} from '../audio/dsp';

type Style = {
	bpm: number;
	minor: boolean;
	/** Chord roots as scale degrees (0-6), one per bar */
	prog: number[];
	/** Filter brightness 0..1 (how open the pad and arp are) */
	bright: number;
	/** Arpeggio: notes per beat (0 = none) and octave */
	arp: {perBeat: 0 | 1 | 2 | 4; octave: number};
	bass: boolean;
	drums: 0 | 1 | 2; // 0 none, 1 kick only, 2 kick + snare
};

const STYLES: Record<Mood, Style> = {
	cheerful: {bpm: 96, minor: false, prog: [0, 4, 5, 3], bright: 0.6, arp: {perBeat: 2, octave: 1}, bass: true, drums: 1},
	curious: {bpm: 90, minor: true, prog: [0, 6, 5, 6], bright: 0.4, arp: {perBeat: 2, octave: 1}, bass: true, drums: 0},
	sneaky: {bpm: 90, minor: true, prog: [0, 5, 0, 4], bright: 0.3, arp: {perBeat: 2, octave: 0}, bass: true, drums: 0},
	tense: {bpm: 96, minor: true, prog: [0, 5, 3, 4], bright: 0.5, arp: {perBeat: 4, octave: 0}, bass: true, drums: 1},
	sad: {bpm: 84, minor: true, prog: [0, 5, 2, 6], bright: 0.25, arp: {perBeat: 1, octave: 1}, bass: false, drums: 0},
	triumphant: {bpm: 100, minor: false, prog: [0, 4, 5, 3], bright: 0.85, arp: {perBeat: 4, octave: 1}, bass: true, drums: 2},
	calm: {bpm: 86, minor: false, prog: [0, 5, 3, 4], bright: 0.3, arp: {perBeat: 1, octave: 1}, bass: false, drums: 0},
	epic: {bpm: 100, minor: true, prog: [0, 5, 2, 6], bright: 0.9, arp: {perBeat: 4, octave: 0}, bass: true, drums: 2},
	silly: {bpm: 94, minor: false, prog: [0, 5, 1, 4], bright: 0.5, arp: {perBeat: 2, octave: 1}, bass: true, drums: 1},
	night: {bpm: 80, minor: true, prog: [0, 5, 3, 6], bright: 0.2, arp: {perBeat: 1, octave: 2}, bass: false, drums: 0},
};

/** Each mood's loudness relative to the others (dB), after levelling */
const MOOD_DB: Record<Mood, number> = {cheerful: 0, curious: -1, sneaky: -1.5, tense: 0, sad: -2, triumphant: 1, calm: -2, epic: 1, silly: -0.5, night: -3};
const TARGET_DB = -19;

const MAJOR = [0, 2, 4, 5, 7, 9, 11];
const MINOR = [0, 2, 3, 5, 7, 8, 10];

const chord = (root: number, deg: number, minor: boolean) => {
	const sc = minor ? MINOR : MAJOR;
	const at = (k: number) => root + sc[(deg + k) % 7] + 12 * Math.floor((deg + k) / 7);
	return [at(0), at(2), at(4), at(6)];
};

/** A naive saw (filtered afterwards, so the aliasing stays inaudible). */
const saw = (ph: number) => 2 * (ph - Math.floor(ph + 0.5));
const square = (ph: number) => (ph - Math.floor(ph) < 0.5 ? 1 : -1);

/** One stretch of music in one mood, `len` seconds long (from 0). */
const section = (o: {mood: Mood; len: number; key: number; seed: number}): Stereo => {
	const st = STYLES[o.mood];
	const total = Math.ceil((o.len + 2) * SR);
	const padL = new Float32Array(total);
	const padR = new Float32Array(total);
	const arp = new Float32Array(total);
	const bass = new Float32Array(total);
	const drums = new Float32Array(total);
	const beat = 60 / st.bpm;
	const bar = beat * 4;
	const rnd = prng(o.seed);
	const bars = Math.ceil(o.len / bar);
	const S = (t: number) => Math.round(t * SR);

	for (let b = 0; b < bars; b++) {
		const t0 = b * bar;
		const c = chord(o.key, st.prog[b % st.prog.length], st.minor);
		const a = S(t0);
		const n = S(Math.min(bar + 0.25, o.len - t0 + 1.5));
		// pad: 3 chord tones x 2 detuned saws, left and right slightly different
		const hz = c.slice(0, 3).map((m) => midiToHz(m + 12));
		for (let i = 0; i < n && a + i < total; i++) {
			const t = i / SR;
			const env = Math.min(1, t / 0.35) * Math.min(1, (n / SR - t) / 0.3);
			let l = 0;
			let r = 0;
			for (const f of hz) {
				l += saw(f * 0.996 * t) + saw(f * 1.004 * t + 0.31);
				r += saw(f * 1.002 * t + 0.57) + saw(f * 0.998 * t + 0.13);
			}
			padL[a + i] += (env * l) / 6;
			padR[a + i] += (env * r) / 6;
		}
		// bass: eighth notes on the root, pumping
		if (st.bass) {
			const f = midiToHz(c[0] - 12);
			for (let k = 0; k < 8; k++) {
				const s0 = S(t0 + (k * beat) / 2);
				const len = S(beat / 2);
				for (let i = 0; i < len && s0 + i < total; i++) {
					const t = i / SR;
					const pump = Math.min(1, t / 0.06) * Math.exp(-t * 3);
					bass[s0 + i] += 0.55 * pump * (saw(f * t) * 0.6 + Math.sin(2 * Math.PI * f * t));
				}
			}
		}
		// arpeggio: up through the chord
		if (st.arp.perBeat) {
			const steps = st.arp.perBeat * 4;
			const order = [0, 1, 2, 3, 2, 1];
			for (let k = 0; k < steps; k++) {
				const t = t0 + (k * beat) / st.arp.perBeat;
				if (t > o.len) break;
				const f = midiToHz(c[order[(k + b) % order.length]] + 12 * (st.arp.octave + 1));
				const s0 = S(t);
				const len = S(Math.min(0.5, (beat / st.arp.perBeat) * 0.9));
				const vel = 0.75 + 0.25 * rnd();
				for (let i = 0; i < len && s0 + i < total; i++) {
					const tt = i / SR;
					const env = Math.min(1, tt / 0.004) * Math.exp(-tt * (6 + st.arp.perBeat * 2));
					arp[s0 + i] += 0.35 * vel * env * (0.6 * square(f * tt) + 0.4 * saw(f * 1.003 * tt));
				}
			}
		}
		// drums: a soft kick on 1 and 3, a gated-reverb snare on 2 and 4
		if (st.drums) {
			for (const k of [0, 2]) {
				const s0 = S(t0 + k * beat);
				for (let i = 0; i < S(0.4) && s0 + i < total; i++) {
					const t = i / SR;
					const f = 48 + 90 * Math.exp(-t * 30);
					drums[s0 + i] += 0.9 * Math.exp(-t * 9) * Math.sin(2 * Math.PI * f * t);
				}
			}
			if (st.drums === 2) {
				for (const k of [1, 3]) {
					const s0 = S(t0 + k * beat);
					const len = S(0.32);
					const nz = whiteNoise(len, rnd);
					for (let i = 0; i < len && s0 + i < total; i++) {
						const t = i / SR;
						const gate = t < 0.24 ? Math.exp(-t * 4) : Math.exp(-0.96) * Math.max(0, 1 - (t - 0.24) / 0.08);
						drums[s0 + i] += 0.32 * nz[i] * gate + 0.25 * Math.sin(2 * Math.PI * 190 * t) * Math.exp(-t * 25);
					}
				}
			}
		}
	}

	// filters: the pad and arp open slowly through the section (more in bright moods)
	const lpL = new Biquad('lowpass', 800, 0.9);
	const lpR = new Biquad('lowpass', 800, 0.9);
	const lpA = new Biquad('lowpass', 1200, 0.8);
	for (let i = 0; i < total; i += 256) {
		const u = Math.min(1, i / SR / Math.max(4, o.len));
		const cut = 500 + 2600 * st.bright * (0.55 + 0.45 * u) + 250 * Math.sin((2 * Math.PI * i) / SR / 7);
		lpL.set(cut, 0.9);
		lpR.set(cut, 0.9);
		lpA.set(cut * 1.6, 0.8);
		const end = Math.min(total, i + 256);
		for (let k = i; k < end; k++) {
			padL[k] = lpL.tick(padL[k]);
			padR[k] = lpR.tick(padR[k]);
			arp[k] = lpA.tick(arp[k]);
		}
	}
	new Biquad('lowpass', 400, 0.7).run(bass);
	new Biquad('lowpass', 7000, 0.7).run(drums);

	const out = stereo(total);
	// dotted-eighth echo on the arp, panned left/right
	const d = Math.round(beat * 0.75 * SR);
	const echoL = new Float32Array(total);
	const echoR = new Float32Array(total);
	for (let i = 0; i < total; i++) {
		echoL[i] = arp[i] + (i >= d ? echoR[i - d] * 0.42 : 0);
		echoR[i] = i >= d ? echoL[i - d] * 0.42 : 0;
	}
	for (let i = 0; i < total; i++) {
		out.L[i] = 0.55 * padL[i] + 0.5 * (arp[i] + echoL[i] * 0.7) + bass[i] * 0.7 + drums[i] * 0.45;
		out.R[i] = 0.55 * padR[i] + 0.5 * (arp[i] + echoR[i] * 0.9) + bass[i] * 0.7 + drums[i] * 0.45;
	}
	// a big, soft room
	const wetL = new Float32Array(total);
	const wetR = new Float32Array(total);
	new Reverb(0.88, 0.45).process(out.L, out.R, wetL, wetR, 1);
	let e = 0;
	for (let i = 0; i < total; i++) {
		out.L[i] += wetL[i] * 0.35;
		out.R[i] += wetR[i] * 0.35;
		e += out.L[i] * out.L[i];
	}
	// level every mood to the same loudness, plus its small offset
	const g = 10 ** ((TARGET_DB + MOOD_DB[o.mood]) / 20) / (Math.sqrt(e / total) || 1e-9);
	for (let i = 0; i < total; i++) {
		out.L[i] *= g;
		out.R[i] *= g;
	}
	return out;
};

/**
 * The whole score: one section per stretch (title, each scene, the ask) with
 * 1.5 s crossfades, ducked under `voice` (fast attack, slow release).
 * `chimes` is kept for compatibility; the synthwave score adds none.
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
	const X = 1.5;
	o.stretches.forEach((s, i) => {
		const sec = section({mood: s.mood, len: s.end - s.start + X, key: o.key, seed: o.seed + i * 101});
		const a = Math.round(s.start * SR);
		const b = Math.min(o.total, Math.round((s.end + X) * SR), a + sec.L.length);
		const fade = X * SR;
		for (let k = Math.max(0, a); k < b; k++) {
			const g = Math.min(1, i === 0 ? 1 : (k - a) / fade + 0.0001, (b - k) / fade);
			out.L[k] += sec.L[k - a] * Math.max(0, g);
			out.R[k] += sec.R[k - a] * Math.max(0, g);
		}
	});
	let env = 0;
	const att = 1 - Math.exp(-1 / (0.02 * SR));
	const rel = 1 - Math.exp(-1 / (0.35 * SR));
	for (let i = 0; i < o.total; i++) {
		const v = Math.abs(o.voice.L[i]);
		env += (v > env ? att : rel) * (v - env);
		const duck = 1 - 0.75 * Math.min(1, env / 0.08);
		out.L[i] *= duck * o.level;
		out.R[i] *= duck * o.level;
	}
	return out;
};
