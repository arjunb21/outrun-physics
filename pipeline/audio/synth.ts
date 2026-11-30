/**
 * Procedural sound design, all generated in code and seeded per video so
 * every video sounds a little different: mood drones, ambience beds
 * (rain, wind, ocean, rumble, fire, space...), and cues (risers, hits,
 * booms, whooshes, ticks, glitches, swells, drops, the rewind and the
 * Outrun Physics sting).
 */
import type {Ambience, AudioCue, AudioMood} from '../../src/storyboard/schema';
import {loadConfig} from '../util/config';
import {Biquad, SR, brownNoise, envAR, midiToHz, pinkNoise, prng, stereo, whiteNoise, type Stereo} from './dsp';

// ---------------- drones ----------------

const CHORDS: Record<AudioMood, number[]> = {
	calm: [0, 7, 12, 16, 19],
	wonder: [0, 7, 11, 14, 18],
	eerie: [0, 6, 13, 15],
	tension: [0, 1, 7, 12],
	dread: [-12, 0, 3, 6],
	chaos: [0, 1, 6, 10, 13],
	awe: [-12, 0, 7, 12, 19],
	melancholy: [0, 3, 7, 10, 14],
	hope: [0, 4, 7, 14, 16],
	silence: [0, 7],
};

const BRIGHT: Record<AudioMood, number> = {calm: 0.5, wonder: 0.8, eerie: 0.45, tension: 0.6, dread: 0.3, chaos: 0.9, awe: 1, melancholy: 0.4, hope: 0.7, silence: 0.2};

/**
 * A slowly breathing chord pad. `intensity(tSec)` drives level and filter.
 * Detuned saws through a moving low-pass, a sub sine, and slow tremolo.
 */
export const drone = (o: {mood: AudioMood; root: number; seconds: number; seed: number; intensity: (t: number) => number}): Stereo => {
	const n = Math.round(o.seconds * SR);
	const out = stereo(n);
	if (!loadConfig().audio.music) return out; // music off: the chord bed is silent
	const rnd = prng(o.seed);
	const notes = CHORDS[o.mood];
	const bright = BRIGHT[o.mood];
	// intensity sampled once per 256 samples (cheap, still smooth)
	const ik = new Float32Array(Math.ceil(n / 256) + 1);
	for (let b = 0; b < ik.length; b++) ik[b] = o.intensity((b * 256) / SR);
	const I = (i: number) => ik[i >> 8];
	notes.forEach((semi, vi) => {
		const f = midiToHz(o.root + 12 + semi);
		const det = [1 - 0.004 * rnd(), 1 + 0.004 * rnd()];
		const phs = [rnd(), rnd()];
		const lp = new Biquad('lowpass', 600, 0.8);
		const lp2 = new Biquad('lowpass', 600, 0.8);
		const pan = (vi / Math.max(1, notes.length - 1)) * 1.4 - 0.7;
		const lfoRate = 0.05 + rnd() * 0.08;
		const lfoPh = rnd() * Math.PI * 2;
		const vgain = 0.12 / Math.sqrt(notes.length);
		for (let i = 0; i < n; i++) {
			if ((i & 255) === 0) {
				const k = I(i);
				const cut = 180 + (350 + bright * 1400) * (0.25 + 0.75 * k) * (1 + 0.3 * Math.sin(lfoRate * 2 * Math.PI * (i / SR) + lfoPh));
				lp.set(cut, 0.7);
				lp2.set(cut, 0.7);
			}
			let v = 0;
			for (let d = 0; d < 2; d++) {
				phs[d] += (f * det[d]) / SR;
				if (phs[d] >= 1) phs[d] -= 1;
				v += 2 * phs[d] - 1;
			}
			v = lp2.tick(lp.tick(v * 0.5));
			const trem = 0.8 + 0.2 * Math.sin(2 * Math.PI * lfoRate * 0.7 * (i / SR) + vi);
			const s = v * vgain * trem * (0.35 + 0.65 * I(i));
			out.L[i] += s * (1 - pan) * 0.7;
			out.R[i] += s * (1 + pan) * 0.7;
		}
	});
	// Sub bass sine for weight (stronger in dark moods)
	const subF = midiToHz(o.root);
	const subG = o.mood === 'dread' || o.mood === 'chaos' || o.mood === 'awe' ? 0.12 : 0.06;
	let ph = 0;
	for (let i = 0; i < n; i++) {
		ph += subF / SR;
		const s = Math.sin(2 * Math.PI * ph) * subG * (0.3 + 0.7 * I(i));
		out.L[i] += s;
		out.R[i] += s;
	}
	return out;
};

// ---------------- ambiences ----------------

const filtered = (src: Float32Array, type: 'lowpass' | 'highpass' | 'bandpass', f: number, q = 0.7) => new Biquad(type, f, q).run(src);

const decorrelate = (mono: Float32Array, rnd: () => number): Stereo => {
	// cheap stereo: small delay for the right channel
	const d = Math.round((8 + rnd() * 12) * (SR / 1000));
	const R = new Float32Array(mono.length);
	for (let i = 0; i < mono.length; i++) R[i] = mono[Math.max(0, i - d)];
	return {L: mono, R};
};

export const ambience = (kind: Ambience, seconds: number, seed: number, intensity: number): Stereo => {
	const n = Math.round(seconds * SR);
	const rnd = prng(seed);
	switch (kind) {
		case 'rain':
		case 'storm': {
			const hiss = filtered(filtered(pinkNoise(n, rnd), 'highpass', 900), 'lowpass', 7000);
			const out = decorrelate(hiss.map((x) => x * 0.35 * (0.6 + intensity * 0.6)), rnd);
			// droplets: tiny filtered clicks
			const drops = Math.round(seconds * (kind === 'storm' ? 60 : 35) * (0.5 + intensity));
			for (let k = 0; k < drops; k++) {
				const at = Math.floor(rnd() * (n - 2000));
				const bp = new Biquad('bandpass', 2000 + rnd() * 5000, 6);
				const pan = rnd() * 2 - 1;
				for (let i = 0; i < 600; i++) {
					const v = bp.tick(i < 3 ? rnd() * 2 - 1 : 0) * 0.5 * Math.exp(-i / 120);
					out.L[at + i] += v * (1 - pan) * 0.5;
					out.R[at + i] += v * (1 + pan) * 0.5;
				}
			}
			if (kind === 'storm') {
				const rum = ambience('rumble', seconds, seed + 7, intensity);
				for (let i = 0; i < n; i++) {
					out.L[i] += rum.L[i] * 0.8;
					out.R[i] += rum.R[i] * 0.8;
				}
				// distant thunder rolls
				const rolls = Math.max(1, Math.round(seconds / 7));
				for (let k = 0; k < rolls; k++) addThunder(out, Math.floor(rnd() * Math.max(1, n - SR * 4)), rnd, 0.5 + rnd() * 0.5);
			}
			return out;
		}
		case 'wind': {
			const src = pinkNoise(n, rnd);
			const bp = new Biquad('bandpass', 400, 1.2);
			const outL = new Float32Array(n);
			const ph = rnd() * 10;
			for (let i = 0; i < n; i++) {
				if ((i & 127) === 0) {
					const t = i / SR;
					const gust = 0.5 + 0.5 * Math.sin(t * 0.31 + ph) * Math.sin(t * 0.13 + ph * 2);
					bp.set(250 + 900 * gust * (0.5 + intensity * 0.5), 1.4);
				}
				const t = i / SR;
				const amp = 0.4 + 0.6 * (0.5 + 0.5 * Math.sin(t * 0.27 + ph));
				outL[i] = bp.tick(src[i]) * 1.6 * amp;
			}
			return decorrelate(outL, rnd);
		}
		case 'ocean': {
			const src = filtered(pinkNoise(n, rnd), 'lowpass', 1400);
			const ph = rnd() * 10;
			for (let i = 0; i < n; i++) {
				const t = i / SR;
				const w = Math.max(0, Math.sin((t / 9) * 2 * Math.PI + ph));
				src[i] *= 0.15 + 0.85 * w ** 2;
			}
			return decorrelate(src.map((x) => x * 0.9), rnd);
		}
		case 'rumble': {
			const src = filtered(filtered(brownNoise(n, rnd), 'lowpass', 90, 0.9), 'highpass', 25);
			const ph = rnd() * 10;
			for (let i = 0; i < n; i++) src[i] *= (0.6 + 0.4 * Math.sin((i / SR) * 0.4 + ph)) * (0.7 + intensity * 0.8);
			return {L: src, R: Float32Array.from(src)};
		}
		case 'fire': {
			const base = filtered(brownNoise(n, rnd), 'lowpass', 600).map((x) => x * 0.5);
			const out = decorrelate(base, rnd);
			const cr = Math.round(seconds * 40);
			for (let k = 0; k < cr; k++) {
				const at = Math.floor(rnd() * (n - 400));
				const amp = (0.2 + rnd() * 0.6) * (rnd() < 0.1 ? 2 : 1);
				const hp = new Biquad('highpass', 1500 + rnd() * 3000, 0.7);
				for (let i = 0; i < 300; i++) {
					const v = hp.tick(rnd() * 2 - 1) * amp * Math.exp(-i / 40);
					out.L[at + i] += v;
					out.R[at + i] += v * 0.8;
				}
			}
			return out;
		}
		case 'space': {
			const hiss = filtered(filtered(pinkNoise(n, rnd), 'highpass', 200), 'lowpass', 2500).map((x) => x * 0.12);
			const out = decorrelate(hiss, rnd);
			// glassy shimmering partials
			const partials = [midiToHz(76 + Math.floor(rnd() * 5)), midiToHz(83), midiToHz(88)];
			partials.forEach((f, k) => {
				let ph = rnd();
				for (let i = 0; i < n; i++) {
					ph += f / SR;
					const t = i / SR;
					const a = 0.012 * (0.5 + 0.5 * Math.sin(t * (0.2 + k * 0.07) + k));
					const v = Math.sin(2 * Math.PI * ph) * a;
					out.L[i] += v * (k % 2 ? 0.4 : 1);
					out.R[i] += v * (k % 2 ? 1 : 0.4);
				}
			});
			return out;
		}
		case 'city': {
			const hum = filtered(filtered(pinkNoise(n, rnd), 'lowpass', 500), 'highpass', 60).map((x) => x * 0.5);
			const out = decorrelate(hum, rnd);
			return out;
		}
		case 'underwater': {
			const src = filtered(brownNoise(n, rnd), 'lowpass', 350).map((x) => x * 0.8);
			const out = decorrelate(src, rnd);
			const bubbles = Math.round(seconds * 6);
			for (let k = 0; k < bubbles; k++) {
				const at = Math.floor(rnd() * (n - 3000));
				const f0 = 400 + rnd() * 900;
				let ph = 0;
				for (let i = 0; i < 2400; i++) {
					const f = f0 * (1 + i / 2400);
					ph += f / SR;
					const v = Math.sin(2 * Math.PI * ph) * 0.06 * Math.exp(-i / 500);
					out.L[at + i] += v;
					out.R[at + i] += v;
				}
			}
			return out;
		}
		case 'heartbeat': {
			const out = stereo(n);
			const bpm = 56 + intensity * 30;
			const period = 60 / bpm;
			for (let t = 0.3; t < seconds - 0.5; t += period) {
				for (const [off, amp] of [[0, 1], [0.24, 0.7]] as [number, number][]) {
					const at = Math.floor((t + off) * SR);
					let ph = 0;
					for (let i = 0; i < SR * 0.18 && at + i < n; i++) {
						const f = 60 - (i / SR) * 120;
						ph += Math.max(20, f) / SR;
						const v = Math.sin(2 * Math.PI * ph) * amp * 0.5 * Math.exp(-i / (SR * 0.05));
						out.L[at + i] += v;
						out.R[at + i] += v;
					}
				}
			}
			return out;
		}
		case 'ice': {
			const out = decorrelate(filtered(pinkNoise(n, rnd), 'highpass', 3000).map((x) => x * 0.05), rnd);
			const creaks = Math.round(seconds / 2.5);
			for (let k = 0; k < creaks; k++) {
				const at = Math.floor(rnd() * Math.max(1, n - SR));
				const bp = new Biquad('bandpass', 300 + rnd() * 900, 20);
				for (let i = 0; i < SR * 0.6 && at + i < n; i++) {
					const v = bp.tick((rnd() * 2 - 1) * (rnd() < 0.08 ? 1 : 0)) * 1.2 * envAR(i, SR * 0.6, 0.05, 0.4);
					out.L[at + i] += v;
					out.R[at + i] += v * 0.7;
				}
			}
			return out;
		}
		case 'birds': {
			const out = stereo(n);
			const chirps = Math.round(seconds * 1.5);
			for (let k = 0; k < chirps; k++) {
				const at = Math.floor(rnd() * Math.max(1, n - SR * 0.3));
				const f0 = 2500 + rnd() * 2500;
				const pan = rnd() * 2 - 1;
				let ph = 0;
				const len = Math.floor(SR * (0.06 + rnd() * 0.1));
				for (let i = 0; i < len; i++) {
					const f = f0 * (1 + 0.3 * Math.sin((i / len) * Math.PI * (2 + rnd())));
					ph += f / SR;
					const v = Math.sin(2 * Math.PI * ph) * 0.05 * envAR(i, len, 0.01, 0.03);
					out.L[at + i] += v * (1 - pan) * 0.5;
					out.R[at + i] += v * (1 + pan) * 0.5;
				}
			}
			return out;
		}
	}
};

const addThunder = (out: Stereo, at: number, rnd: () => number, amp: number) => {
	const len = Math.floor(SR * (2.5 + rnd() * 2));
	const src = filtered(brownNoise(len, rnd), 'lowpass', 300);
	for (let i = 0; i < len && at + i < out.L.length; i++) {
		const t = i / len;
		const env = Math.min(1, t * 20) * Math.exp(-t * 3) * (0.7 + 0.3 * Math.sin(t * 40 * rnd()));
		const v = src[i] * env * amp * 1.4;
		out.L[at + i] += v;
		out.R[at + i] += v * 0.9;
	}
};

// ---------------- cues ----------------

/** Each cue returns a stereo buffer plus where its "moment" is (sample index). */
export const cue = (kind: Exclude<AudioCue, 'none'> | 'sting' | 'rewind' | 'thud', seed: number, opts: {seconds?: number; intensity?: number} = {}): {buf: Stereo; hit: number} => {
	const rnd = prng(seed);
	const k = opts.intensity ?? 0.7;
	switch (kind) {
		case 'riser': {
			const sec = opts.seconds ?? 3;
			const n = Math.round(sec * SR);
			const src = whiteNoise(n, rnd);
			const bp = new Biquad('bandpass', 300, 2);
			const out = stereo(n);
			let ph = 0;
			for (let i = 0; i < n; i++) {
				const p = i / n;
				if ((i & 63) === 0) bp.set(300 + 7000 * p ** 2, 2.5);
				const f = 110 * 2 ** (p * 2.5);
				ph += f / SR;
				const env = p ** 2.2;
				const v = (bp.tick(src[i]) * 0.9 + Math.sin(2 * Math.PI * ph) * 0.25) * env * (0.6 + k * 0.6);
				out.L[i] = v;
				out.R[i] = v * (0.9 + 0.1 * Math.sin(p * 30));
			}
			return {buf: out, hit: n};
		}
		case 'hit':
		case 'boom':
		case 'thud': {
			const big = kind === 'boom';
			const sec = big ? 5 : kind === 'thud' ? 1.4 : 3;
			const n = Math.round(sec * SR);
			const out = stereo(n);
			let ph = 0;
			const noise = filtered(whiteNoise(n, rnd), 'lowpass', big ? 900 : 2500);
			for (let i = 0; i < n; i++) {
				const t = i / SR;
				const f = (big ? 42 : 55) + (big ? 90 : 110) * Math.exp(-t * 18);
				ph += f / SR;
				const sub = Math.sin(2 * Math.PI * ph) * Math.exp(-t * (big ? 1.2 : 3)) * (kind === 'thud' ? 0.6 : 0.9);
				const burst = noise[i] * Math.exp(-t * (big ? 5 : 14)) * (kind === 'thud' ? 0.1 : 0.45);
				const v = (sub + burst) * (0.6 + 0.5 * k);
				out.L[i] = v;
				out.R[i] = v;
			}
			return {buf: out, hit: 0};
		}
		case 'whoosh': {
			const sec = opts.seconds ?? 1.1;
			const n = Math.round(sec * SR);
			const src = pinkNoise(n, rnd);
			const bp = new Biquad('bandpass', 300, 1.5);
			const out = stereo(n);
			for (let i = 0; i < n; i++) {
				const p = i / n;
				if ((i & 63) === 0) bp.set(250 + 3500 * Math.sin(Math.PI * p) ** 2, 1.4);
				const env = Math.sin(Math.PI * p) ** 2;
				const v = bp.tick(src[i]) * env * 2.2 * (0.5 + 0.5 * k);
				out.L[i] = v * (1 - p * 0.6);
				out.R[i] = v * (0.4 + p * 0.6);
			}
			return {buf: out, hit: Math.round(n / 2)};
		}
		case 'tick': {
			const n = Math.round(0.03 * SR);
			const out = stereo(n);
			const bp = new Biquad('bandpass', 3200 + rnd() * 400, 8);
			for (let i = 0; i < n; i++) {
				const v = bp.tick(i < 2 ? 1 : 0) * 0.6 * Math.exp(-i / 200);
				out.L[i] = v;
				out.R[i] = v;
			}
			return {buf: out, hit: 0};
		}
		case 'glitch': {
			const n = Math.round(0.45 * SR);
			const out = stereo(n);
			let hold = 0;
			let held = 0;
			let ph = 0;
			for (let i = 0; i < n; i++) {
				if (hold-- <= 0) {
					hold = Math.floor(20 + rnd() * 400);
					held = (rnd() * 2 - 1) * (rnd() < 0.3 ? 0 : 1);
				}
				ph += (200 + 1800 * rnd()) / SR;
				const v = (Math.round(held * 4) / 4) * 0.3 + Math.sign(Math.sin(2 * Math.PI * ph)) * 0.05;
				out.L[i] = v * envAR(i, n, 0.005, 0.05);
				out.R[i] = -v * envAR(i, n, 0.005, 0.05);
			}
			return {buf: out, hit: 0};
		}
		case 'swell': {
			const sec = opts.seconds ?? 3;
			const n = Math.round(sec * SR);
			const out = stereo(n);
			const notes = [0, 7, 12, 16].map((m) => midiToHz(57 + m));
			notes.forEach((f, vi) => {
				let ph = rnd();
				for (let i = 0; i < n; i++) {
					ph += f / SR;
					const p = i / n;
					const env = Math.sin(Math.PI * Math.min(1, p * 1.25)) ** 2;
					const v = Math.sin(2 * Math.PI * ph) * 0.05 * env;
					out.L[i] += v * (vi % 2 ? 0.6 : 1);
					out.R[i] += v * (vi % 2 ? 1 : 0.6);
				}
			});
			return {buf: out, hit: 0};
		}
		case 'drop': {
			const n = Math.round(2.5 * SR);
			const out = stereo(n);
			let ph = 0;
			for (let i = 0; i < n; i++) {
				const t = i / SR;
				const f = 160 * Math.exp(-t * 1.6) + 30;
				ph += f / SR;
				const v = Math.sin(2 * Math.PI * ph) * 0.7 * Math.exp(-t * 0.9);
				out.L[i] = v;
				out.R[i] = v;
			}
			return {buf: out, hit: 0};
		}
		case 'rewind': {
			const sec = opts.seconds ?? 1.4;
			const n = Math.round(sec * SR);
			const out = stereo(n);
			const src = whiteNoise(n, rnd);
			const bp = new Biquad('bandpass', 400, 3);
			let ph = 0;
			for (let i = 0; i < n; i++) {
				const p = i / n;
				if ((i & 63) === 0) bp.set(400 + 4000 * p, 3);
				const f = 300 + 2500 * p ** 1.5 + 60 * Math.sin(p * 90);
				ph += f / SR;
				const env = Math.min(1, p * 6) * (1 - Math.max(0, (p - 0.85) / 0.15));
				const v = (bp.tick(src[i]) * 0.5 + Math.sin(2 * Math.PI * ph) * 0.12) * env;
				out.L[i] = v;
				out.R[i] = v * 0.85;
			}
			return {buf: out, hit: 0};
		}
		case 'sting': {
			// Outrun Physics sting: reverse-swell into a soft low hit and a shimmering open-fifth chord
			const n = Math.round(4.5 * SR);
			const out = stereo(n);
			const hitAt = Math.round(0.9 * SR);
			const sw = cue('riser', seed + 1, {seconds: 0.9, intensity: 0.4}).buf;
			for (let i = 0; i < sw.L.length; i++) {
				out.L[i] += sw.L[i] * 0.5;
				out.R[i] += sw.R[i] * 0.5;
			}
			const th = cue('thud', seed + 2, {intensity: 0.6}).buf;
			for (let i = 0; i < th.L.length && hitAt + i < n; i++) {
				out.L[hitAt + i] += th.L[i] * 0.8;
				out.R[hitAt + i] += th.R[i] * 0.8;
			}
			[50, 57, 62, 69, 74].forEach((m, vi) => {
				const f = midiToHz(m);
				let ph = 0;
				for (let i = hitAt; i < n; i++) {
					ph += f / SR;
					const t = (i - hitAt) / SR;
					const env = Math.min(1, t * 8) * Math.exp(-t * 0.9);
					const shimmer = 1 + 0.25 * Math.sin(t * (5 + vi));
					const v = Math.sin(2 * Math.PI * ph) * 0.07 * env * shimmer;
					out.L[i] += v * (vi % 2 ? 0.5 : 1);
					out.R[i] += v * (vi % 2 ? 1 : 0.5);
				}
			});
			return {buf: out, hit: hitAt};
		}
	}
};
