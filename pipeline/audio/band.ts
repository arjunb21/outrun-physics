/**
 * Background music for the team's Shorts: a small "played" band, generated in
 * code (free and original). Since 2026-12-06: the owner found the synthwave
 * (lifeScore) sounded like "AI slop" and asked for something more human-played
 * with the same calm vibe.
 *
 *  - keys:   a Rhodes-style electric piano (FM tine and bar), chords rolled by
 *            hand, voice-led from one chord to the next, now and then a melody note
 *  - guitar: a fingerpicked nylon-string guitar (Karplus-Strong plucked string)
 *  - bass:   an upright bass, plucked (Karplus-Strong), with approach notes
 *  - drums:  brushes, only in the energetic moods: swishes, a soft kick, rim clicks
 *
 * What makes it sound played rather than programmed: every note's timing
 * drifts a few milliseconds, the eighths swing, velocities vary and change the
 * tone, chords are rolled, and the tempo breathes slightly.
 *
 * The moods, chords and levels follow the LIFE score, so it drops in where
 * lifeScore was (same arguments, same ducking under the voice).
 *
 * The BAD moods (tense, sneaky, sad, night) get a dark arrangement of their own
 * (2026-12-07: the owner said the music didn't match the story; "if something is
 * bad, make the music dark"): Phrygian chords (the ominous flat second and the
 * diminished fifth chord) low in the piano, no swing, no guitar, no brushes.
 *  - tense:  a driving straight bass ostinato, a heartbeat kick, a clock tick,
 *            dissonant high notes, and a build through the scene
 *  - sneaky: a creeping chromatic plucked bass, staccato low stabs, soft ticks
 *  - sad:    slow, low, soft piano, a lonely note on top
 *  - night:  a low held drone, nothing moving but the odd cold high note
 */
import type {Mood} from '../../src/life/schema';
import {Biquad, Reverb, SR, midiToHz, prng, stereo, type Stereo} from './dsp';

type Style = {
	bpm: number;
	minor: boolean;
	/** Chord roots as scale degrees (0-6), one per bar */
	prog: number[];
	/** 0 = whole-bar chords, 1 = two per bar, 2 = syncopated comping */
	keys: 0 | 1 | 2;
	/** Fingerpicking: 0 none, 1 quarters, 2 eighths */
	guitar: 0 | 1 | 2;
	bass: boolean;
	/** 0 none, 1 brush swish + soft kick, 2 plus rim clicks and ghost notes */
	drums: 0 | 1 | 2;
	/** Chance of a melody note on each beat */
	melody: number;
	/** Tone: how hard the keys are played (brighter) */
	bright: number;
};

const STYLES: Record<Mood, Style> = {
	cheerful: {bpm: 88, minor: false, prog: [0, 4, 5, 3], keys: 2, guitar: 2, bass: true, drums: 1, melody: 0.25, bright: 0.6},
	curious: {bpm: 84, minor: true, prog: [0, 6, 5, 6], keys: 1, guitar: 2, bass: true, drums: 0, melody: 0.3, bright: 0.45},
	sneaky: {bpm: 84, minor: true, prog: [0, 5, 0, 4], keys: 2, guitar: 1, bass: true, drums: 0, melody: 0.2, bright: 0.35},
	tense: {bpm: 90, minor: true, prog: [0, 5, 3, 4], keys: 2, guitar: 2, bass: true, drums: 2, melody: 0.1, bright: 0.55},
	sad: {bpm: 74, minor: true, prog: [0, 5, 2, 6], keys: 0, guitar: 1, bass: false, drums: 0, melody: 0.35, bright: 0.3},
	triumphant: {bpm: 92, minor: false, prog: [0, 4, 5, 3], keys: 2, guitar: 2, bass: true, drums: 2, melody: 0.3, bright: 0.8},
	calm: {bpm: 78, minor: false, prog: [0, 5, 3, 4], keys: 0, guitar: 1, bass: false, drums: 0, melody: 0.3, bright: 0.35},
	epic: {bpm: 92, minor: true, prog: [0, 5, 2, 6], keys: 2, guitar: 2, bass: true, drums: 2, melody: 0.2, bright: 0.85},
	silly: {bpm: 90, minor: false, prog: [0, 5, 1, 4], keys: 2, guitar: 2, bass: true, drums: 1, melody: 0.3, bright: 0.55},
	night: {bpm: 70, minor: true, prog: [0, 5, 3, 6], keys: 0, guitar: 0, bass: false, drums: 0, melody: 0.25, bright: 0.25},
};

/** Each mood's loudness relative to the others (dB), after levelling */
const MOOD_DB: Record<Mood, number> = {cheerful: 0, curious: -1, sneaky: -1.5, tense: 0, sad: -2, triumphant: 1, calm: -2, epic: 1, silly: -0.5, night: -3};
const TARGET_DB = -19;

const MAJOR = [0, 2, 4, 5, 7, 9, 11];
const MINOR = [0, 2, 3, 5, 7, 8, 10];
const PHRYGIAN = [0, 1, 3, 5, 7, 8, 10];

type Dark = 'tense' | 'sneaky' | 'sad' | 'night';
const DARK: Record<Dark, {bpm: number; scale: number[]; prog: number[]}> = {
	// i, bII, i, v-dim: the flat second and the diminished chord are what make it ominous
	tense: {bpm: 100, scale: PHRYGIAN, prog: [0, 1, 0, 4]},
	sneaky: {bpm: 90, scale: PHRYGIAN, prog: [0, 0, 1, 0]},
	sad: {bpm: 64, scale: MINOR, prog: [0, 5, 2, 6]},
	night: {bpm: 58, scale: PHRYGIAN, prog: [0, 1, 0, 6]},
};
const isDark = (m: Mood): m is Dark => m in DARK;

/** Chord tones (root, 3rd, 5th, 7th) as MIDI numbers around `root`. */
const chordTones = (root: number, deg: number, minor: boolean) => {
	const sc = minor ? MINOR : MAJOR;
	const at = (k: number) => root + sc[(deg + k) % 7] + 12 * Math.floor((deg + k) / 7);
	return [at(0), at(2), at(4), at(6)];
};

/** Pick an inversion of `tones` in [lo, hi] closest to the previous voicing (smooth voice leading). */
const voice = (tones: number[], prev: number[] | null, lo: number, hi: number) => {
	const pcs = tones.map((t) => ((t % 12) + 12) % 12);
	let best: number[] = [];
	let bestCost = Infinity;
	const target = prev ? prev.reduce((a, b) => a + b, 0) / prev.length : (lo + hi) / 2;
	for (let base = lo; base <= hi - 7; base++) {
		// stack the four tones upwards from `base`
		const v: number[] = [];
		let cur = base - 1;
		const order = [...pcs].sort((a, b) => ((a - base) % 12 + 12) % 12 - (((b - base) % 12) + 12) % 12);
		for (const pc of order) {
			let n = cur + 1;
			while (((n % 12) + 12) % 12 !== pc) n++;
			v.push(n);
			cur = n;
		}
		if (v[v.length - 1] > hi) continue;
		const mean = v.reduce((a, b) => a + b, 0) / v.length;
		const cost = Math.abs(mean - target) + (prev ? v.reduce((s, n, i) => s + Math.abs(n - (prev[i] ?? n)), 0) * 0.15 : 0);
		if (cost < bestCost) {
			bestCost = cost;
			best = v;
		}
	}
	return best.length ? best : tones;
};

/** A seeded normal-ish random number (sum of uniforms), mean 0, sd ~1. */
const gauss = (rnd: () => number) => (rnd() + rnd() + rnd() + rnd() - 2) * 1.7;

/** Rhodes-style electric piano note: FM bar + tine, velocity-sensitive. */
export const epiano = (buf: Float32Array, at: number, midi: number, vel: number, dur: number, bright: number) => {
	const f = midiToHz(midi);
	const n = Math.round((dur + 1.2) * SR);
	const relAt = dur;
	const idx0 = (0.8 + 2.2 * bright) * (0.5 + vel * 0.7); // harder = more bark
	const tineAmp = 0.12 + 0.18 * vel;
	const decay = 0.7 + (midi - 48) * 0.035; // higher notes die faster
	for (let i = 0; i < n; i++) {
		const j = at + i;
		if (j < 0) continue;
		if (j >= buf.length) break;
		const t = i / SR;
		const att = Math.min(1, t / 0.003);
		const rel = t < relAt ? 1 : Math.exp(-(t - relAt) * 9);
		const amp = att * rel * Math.exp(-t * decay) * vel;
		const I = idx0 * Math.exp(-t * 2.4);
		const bar = Math.sin(2 * Math.PI * f * t + I * Math.sin(2 * Math.PI * f * t));
		const tine = tineAmp * Math.exp(-t * 18) * Math.sin(2 * Math.PI * f * 7.02 * t);
		buf[j] += amp * (bar + tine);
	}
};

/** Karplus-Strong plucked string (extended: pluck brightness, fractional tuning, decay). */
export const pluck = (
	buf: Float32Array,
	at: number,
	midi: number,
	vel: number,
	o: {dur: number; bright: number; sustain: number; rnd: () => number},
) => {
	const f = midiToHz(midi);
	// loop delay = L samples - 0.5 (averaging with the next, older sample) + frac (the allpass) = one period
	const period = SR / f;
	const L = Math.floor(period + 0.4);
	const frac = period + 0.5 - L; // 0.1..1.1, the allpass's delay
	const ap = (1 - frac) / (1 + frac);
	const line = new Float32Array(L);
	// the pluck: noise, softened by velocity (soft = darker), with a pluck-position comb
	const lp = 0.25 + 0.6 * o.bright * (0.5 + vel * 0.5);
	let prev = 0;
	for (let i = 0; i < line.length; i++) {
		const x = o.rnd() * 2 - 1;
		prev = prev + lp * (x - prev);
		line[i] = prev;
	}
	const pos = Math.max(1, Math.round(L * 0.18));
	for (let i = line.length - 1; i >= pos; i--) line[i] -= line[i - pos] * 0.6;
	const n = Math.round((o.dur + 0.4) * SR);
	let idx = 0;
	let last = 0;
	let apState = 0;
	const loss = o.sustain; // 0.990..0.999
	for (let i = 0; i < n; i++) {
		const j = at + i;
		if (j >= buf.length) break;
		const cur = line[idx];
		const nxt = line[(idx + 1) % line.length];
		let y = loss * 0.5 * (cur + nxt);
		// fractional delay
		const out = ap * y + apState;
		apState = y - ap * out;
		y = out;
		line[idx] = y;
		idx = (idx + 1) % L;
		const t = i / SR;
		const damp = t < o.dur ? 1 : Math.exp(-(t - o.dur) * 14); // the finger mutes it
		if (j >= 0) buf[j] += vel * damp * (cur * 0.9 + last * 0.1);
		last = cur;
	}
};

/** One stretch of music in one mood, `len` seconds long (from 0). */
const section = (o: {mood: Mood; len: number; key: number; seed: number}): Stereo => {
	if (isDark(o.mood)) return darkSection({...o, mood: o.mood});
	const st = STYLES[o.mood];
	const total = Math.ceil((o.len + 2.5) * SR);
	const keys = new Float32Array(total);
	const gtr = new Float32Array(total);
	const bass = new Float32Array(total);
	const drums = new Float32Array(total);
	const rnd = prng(o.seed);
	const beat0 = 60 / st.bpm;
	const SWING = 0.58; // share of the beat taken by the first eighth
	// the tempo breathes a little (a player, not a clock)
	const beatAt = (b: number) => beat0 * (1 + 0.012 * Math.sin(b * 0.37 + o.seed));
	const S = (t: number) => Math.round(t * SR);
	const human = (sd = 0.008) => gauss(rnd) * sd;
	const vel = (base: number, spread = 0.12) => Math.max(0.25, Math.min(1, base + gauss(rnd) * spread));

	let prevV: number[] | null = null;
	let t = 0;
	let b = 0;
	while (t < o.len + 1) {
		const beat = beatAt(b);
		const bar = beat * 4;
		const tones = chordTones(o.key, st.prog[b % st.prog.length], st.minor);
		const nextTones = chordTones(o.key, st.prog[(b + 1) % st.prog.length], st.minor);
		const v = voice(tones, prevV, 53, 74);
		prevV = v;
		const eighth = (k: number) => t + Math.floor(k / 2) * beat + (k % 2 ? beat * SWING : 0);

		// keys: rolled chords
		const hits: {at: number; dur: number; v: number}[] =
			st.keys === 0
				? [{at: t, dur: bar * 0.95, v: 0.62}]
				: st.keys === 1
					? [{at: t, dur: beat * 1.9, v: 0.62}, {at: t + 2 * beat, dur: beat * 1.9, v: 0.52}]
					: [{at: t, dur: beat * 1.3, v: 0.6}, {at: eighth(3), dur: beat * 0.9, v: 0.48}, {at: t + 2.5 * beat + beat * (SWING - 0.5), dur: beat * 1.4, v: 0.52}];
		for (const h of hits) {
			if (h.at > o.len) continue;
			const roll = 0.012 + rnd() * 0.03;
			const up = rnd() < 0.8;
			const notes = st.keys === 0 ? v : v.slice(rnd() < 0.5 ? 1 : 0); // sometimes leave the root to the bass
			notes.forEach((m, i) => {
				const k = up ? i : notes.length - 1 - i;
				epiano(keys, S(h.at + k * roll + human()), m, vel(h.v * (i === notes.length - 1 ? 1.08 : 0.92)), h.dur, st.bright);
			});
		}
		// a melody note now and then, from the chord or the scale, above the voicing
		const sc = st.minor ? MINOR : MAJOR;
		for (let k = 0; k < 4; k++) {
			if (rnd() > st.melody) continue;
			const at = t + k * beat + (rnd() < 0.4 ? beat * SWING : 0);
			if (at > o.len) continue;
			const pool = rnd() < 0.7 ? tones.map((x) => x + 12) : sc.map((s) => o.key + s + 12);
			let m = pool[Math.floor(rnd() * pool.length)];
			while (m < v[v.length - 1] + 2) m += 12;
			while (m > 84) m -= 12;
			epiano(keys, S(at + human()), m, vel(0.55), beat * (0.8 + rnd()), st.bright);
		}

		// guitar: fingerpicking (thumb on the bass string, fingers on the top)
		if (st.guitar) {
			const g = voice(tones, null, 52, 71);
			const low = tones[0] - 12 >= 40 ? tones[0] - 12 : tones[0];
			const pattern = st.guitar === 2 ? [low, g[1], g[2], g[3], low + 7, g[2], g[3], g[1]] : [low, g[2], low + 7, g[3]];
			pattern.forEach((m, k) => {
				const at = st.guitar === 2 ? eighth(k) : t + k * beat;
				if (at > o.len) return;
				const accent = k === 0 ? 0.75 : k % 2 ? 0.45 : 0.55;
				pluck(gtr, S(at + human(0.01)), m, vel(accent, 0.1), {dur: beat * (st.guitar === 2 ? 1.6 : 2.2), bright: 0.45 + st.bright * 0.3, sustain: 0.996, rnd});
			});
		}

		// bass: roots on 1 and 3, an approach note into the next chord
		if (st.bass) {
			let r = tones[0];
			while (r > 47) r -= 12;
			while (r < 33) r += 12;
			let nr = nextTones[0];
			while (nr > 47) nr -= 12;
			while (nr < 33) nr += 12;
			const fifth = r + 7 > 50 ? r - 5 : r + 7;
			const plan: [number, number, number][] = [
				[0, r, 0.8],
				[2, rnd() < 0.5 ? fifth : r, 0.62],
				[3.5, nr + (nr > r ? -1 : 1), 0.45], // chromatic approach on the "and" of 4
			];
			for (const [pos, m, vv] of plan) {
				const at = t + Math.floor(pos) * beat + (pos % 1 ? beat * SWING : 0);
				if (at > o.len) continue;
				pluck(bass, S(at + human(0.006)), m, vel(vv, 0.08), {dur: pos === 3.5 ? beat * 0.4 : beat * 1.7, bright: 0.18, sustain: 0.9985, rnd});
			}
		}

		// drums: brushes
		if (st.drums) {
			for (let k = 0; k < 8; k++) {
				const at = eighth(k);
				if (at > o.len) break;
				const onBeat = k % 2 === 0;
				const backbeat = k === 2 || k === 6;
				// brush on the snare: a swish (slow attack noise), louder on 2 and 4
				const amp = backbeat ? 0.5 : onBeat ? 0.18 : st.drums === 2 ? 0.12 : 0;
				if (amp > 0) {
					const s0 = S(at + human(0.006));
					const len = S(backbeat ? 0.32 : 0.16);
					const bp = new Biquad('bandpass', 3200 + rnd() * 1500, 0.6);
					for (let i = 0; i < len && s0 + i < total; i++) {
						const tt = i / SR;
						const env = Math.min(1, tt / (backbeat ? 0.012 : 0.03)) * Math.exp(-tt * (backbeat ? 11 : 18));
						drums[s0 + i] += vel(amp, 0.05) * env * bp.tick(rnd() * 2 - 1) * 2.2;
					}
				}
				// soft kick on 1 (and sometimes the "and" of 3)
				if (k === 0 || (k === 5 && rnd() < 0.5)) {
					const s0 = S(at + human(0.005));
					const kv = vel(k === 0 ? 0.8 : 0.5, 0.08);
					for (let i = 0; i < S(0.35) && s0 + i < total; i++) {
						const tt = i / SR;
						const f = 52 + 45 * Math.exp(-tt * 28);
						drums[s0 + i] += kv * 0.9 * Math.exp(-tt * 10) * Math.sin(2 * Math.PI * f * tt);
					}
				}
				// rim click on 4 in the busier moods
				if (st.drums === 2 && k === 6 && rnd() < 0.6) {
					const s0 = S(at + 0.004 + human(0.004));
					for (let i = 0; i < S(0.05) && s0 + i < total; i++) {
						const tt = i / SR;
						drums[s0 + i] += 0.22 * Math.exp(-tt * 90) * (Math.sin(2 * Math.PI * 1750 * tt) + 0.6 * Math.sin(2 * Math.PI * 2650 * tt));
					}
				}
			}
		}
		t += bar;
		b++;
	}

	// tone: the keys a little warm, the guitar's body, the bass round
	new Biquad('lowpass', 2600 + 3000 * st.bright, 0.7).run(keys);
	new Biquad('peak', 220, 1.1, 3).run(gtr);
	new Biquad('lowpass', 5200, 0.7).run(gtr);
	new Biquad('lowpass', 900, 0.7).run(bass);
	new Biquad('highpass', 60, 0.7).run(drums);

	const out = stereo(total);
	// a little stereo: keys centre-left with a slow tremolo, guitar right, bass and drums centre
	for (let i = 0; i < total; i++) {
		const trem = 1 + 0.08 * Math.sin((2 * Math.PI * 4.2 * i) / SR);
		const kL = keys[i] * trem;
		const kR = keys[i] * (2 - trem);
		out.L[i] = 0.62 * kL + 0.32 * gtr[i] + 0.8 * bass[i] + 0.5 * drums[i];
		out.R[i] = 0.5 * kR + 0.6 * gtr[i] + 0.8 * bass[i] + 0.5 * drums[i];
	}
	// a small, warm room (not a big synth hall)
	const wetL = new Float32Array(total);
	const wetR = new Float32Array(total);
	new Reverb(0.78, 0.55).process(out.L, out.R, wetL, wetR, 1);
	let e = 0;
	for (let i = 0; i < total; i++) {
		out.L[i] += wetL[i] * 0.22;
		out.R[i] += wetR[i] * 0.22;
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

/** One stretch of a BAD mood: dark, low, straight (see the header). */
const darkSection = (o: {mood: Dark; len: number; key: number; seed: number}): Stereo => {
	const d = DARK[o.mood];
	const total = Math.ceil((o.len + 3) * SR);
	const keys = new Float32Array(total);
	const high = new Float32Array(total);
	const bass = new Float32Array(total);
	const perc = new Float32Array(total);
	const rnd = prng(o.seed);
	const beat = 60 / d.bpm;
	const bar = beat * 4;
	const S = (t: number) => Math.round(t * SR);
	const human = (sd = 0.006) => gauss(rnd) * sd;
	// the key sits low: the root an octave or so under middle C
	let root = o.key;
	while (root > 50) root -= 12;
	while (root < 38) root += 12;
	const deg = (k: number) => root + d.scale[((k % 7) + 7) % 7] + 12 * Math.floor(k / 7);
	// a build: everything grows from 70% to 100% through the stretch (tense and sneaky)
	const build = (t: number) => (o.mood === 'tense' || o.mood === 'sneaky' ? 0.7 + 0.3 * Math.min(1, t / Math.max(4, o.len)) : 1);

	const bars = Math.ceil((o.len + 1) / bar);
	for (let b = 0; b < bars; b++) {
		const t0 = b * bar;
		const k = d.prog[b % d.prog.length];
		const r = deg(k);
		const third = deg(k + 2);
		const fifth = deg(k + 4);
		const g = build(t0);
		if (o.mood === 'tense') {
			// a low stab on 1, held: root, fifth, the third above, the root an octave up
			[r, fifth, third + 12, r + 12].forEach((m, i) => epiano(keys, S(t0 + i * 0.008 + human()), m, 0.55 * g + 0.05 * rnd(), bar * 0.9, 0.15));
			// straight eighths in the bass, accents on 1 and the "and" of 2
			for (let e = 0; e < 8; e++) {
				const at = t0 + (e * beat) / 2;
				const acc = e === 0 || e === 3 ? 0.85 : 0.5;
				pluck(bass, S(at + human(0.004)), r - 12 >= 28 ? r - 12 : r, (acc + gauss(rnd) * 0.05) * g, {dur: beat * 0.42, bright: 0.12, sustain: 0.997, rnd});
			}
			// heartbeat: lub-dub on beat 1, again on 3
			for (const [pos, v] of [[0, 1], [0.32, 0.6], [2, 0.85], [2.32, 0.5]] as const) {
				const s0 = S(t0 + pos * beat + human(0.004));
				for (let i = 0; i < S(0.3) && s0 + i < total; i++) {
					const tt = i / SR;
					const f = 44 + 30 * Math.exp(-tt * 25);
					perc[s0 + i] += v * g * 0.95 * Math.exp(-tt * 12) * Math.sin(2 * Math.PI * f * tt);
				}
			}
			// a clock: a dry tick on every beat
			for (let q = 0; q < 4; q++) tick(perc, S(t0 + q * beat + human(0.002)), 0.16 * g, 2400);
			// a cold dissonant note now and then (the flat ninth over the root)
			if (b % 2 === 1 && rnd() < 0.7) epiano(high, S(t0 + 2.5 * beat + human()), r + 25, 0.4 * g, beat * 2, 0.6);
		} else if (o.mood === 'sneaky') {
			// a creeping chromatic bass in quarters: root, flat 2, root, down a semitone
			const walk = [r, r + 1, r, r - 1];
			walk.forEach((m, q) => pluck(bass, S(t0 + q * beat + human(0.006)), m - 12 >= 28 ? m - 12 : m, (q === 0 ? 0.8 : 0.6) * g, {dur: beat * 0.35, bright: 0.14, sustain: 0.996, rnd}));
			// staccato low dyads on the off-beats of 2 and 4
			for (const pos of [1.5, 3.5]) [r, third].forEach((m, i) => epiano(keys, S(t0 + pos * beat + i * 0.01 + human()), m + 12, 0.45 * g, beat * 0.25, 0.2));
			for (let q = 0; q < 4; q++) tick(perc, S(t0 + q * beat + beat / 2 + human(0.003)), 0.08 * g, 3000);
			if (b % 4 === 3) epiano(high, S(t0 + 3 * beat + human()), r + 25, 0.3, beat * 1.5, 0.5);
		} else if (o.mood === 'sad') {
			// slow, low, soft chords, rolled; a lonely note on top
			[r, fifth, third + 12].forEach((m, i) => epiano(keys, S(t0 + i * 0.03 + human()), m + 12, 0.42 + 0.05 * rnd(), bar * 0.95, 0.12));
			if (rnd() < 0.6) epiano(high, S(t0 + (1 + Math.floor(rnd() * 3)) * beat + human(0.01)), third + 24, 0.35, beat * 2, 0.3);
			pluck(bass, S(t0 + human(0.006)), r - 12 >= 28 ? r - 12 : r, 0.5, {dur: bar * 0.9, bright: 0.1, sustain: 0.9985, rnd});
		} else {
			// night: a low held drone (root and fifth), the odd cold high note
			[r, fifth].forEach((m, i) => epiano(keys, S(t0 + i * 0.05 + human()), m, 0.4, bar * 0.98, 0.08));
			if (rnd() < 0.4) epiano(high, S(t0 + 2 * beat + human(0.02)), r + 25 + (rnd() < 0.5 ? 0 : 6), 0.28, beat * 3, 0.4);
		}
	}

	new Biquad('lowpass', o.mood === 'tense' ? 1800 : 1200, 0.8).run(keys);
	new Biquad('lowpass', 3500, 0.7).run(high);
	new Biquad('lowpass', 700, 0.7).run(bass);
	new Biquad('highpass', 35, 0.7).run(perc);

	const out = stereo(total);
	for (let i = 0; i < total; i++) {
		out.L[i] = 0.7 * keys[i] + 0.35 * high[i] + 0.85 * bass[i] + 0.55 * perc[i];
		out.R[i] = 0.62 * keys[i] + 0.55 * high[i] + 0.85 * bass[i] + 0.55 * perc[i];
	}
	// a darker, longer room than the band's
	const wetL = new Float32Array(total);
	const wetR = new Float32Array(total);
	new Reverb(0.86, 0.7).process(out.L, out.R, wetL, wetR, 1);
	let e = 0;
	for (let i = 0; i < total; i++) {
		out.L[i] += wetL[i] * 0.3;
		out.R[i] += wetR[i] * 0.3;
		e += out.L[i] * out.L[i];
	}
	const g = 10 ** ((TARGET_DB + MOOD_DB[o.mood]) / 20) / (Math.sqrt(e / total) || 1e-9);
	for (let i = 0; i < total; i++) {
		out.L[i] *= g;
		out.R[i] *= g;
	}
	return out;
};

/** A short, dry click (a clock tick or a rim). */
const tick = (buf: Float32Array, at: number, amp: number, hz: number) => {
	for (let i = 0; i < Math.round(0.03 * SR) && at + i < buf.length; i++) {
		if (at + i < 0) continue;
		const t = i / SR;
		buf[at + i] += amp * Math.exp(-t * 160) * (Math.sin(2 * Math.PI * hz * t) + 0.5 * Math.sin(2 * Math.PI * hz * 1.53 * t));
	}
};

/**
 * The whole score: one section per stretch with 1.5 s crossfades, ducked
 * under `voice` (fast attack, slow release). Same arguments as lifeScore.
 */
export const bandScore = (o: {
	total: number;
	key: number;
	seed: number;
	stretches: {mood: Mood; start: number; end: number}[];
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
