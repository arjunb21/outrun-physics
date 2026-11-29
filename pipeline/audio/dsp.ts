/**
 * Small DSP toolkit for offline sound design: seeded noise, oscillators,
 * RBJ biquad filters, envelopes and a Freeverb-style reverb. Everything
 * runs on Float32Arrays at 48 kHz.
 */
export const SR = 48000;

/** Deterministic PRNG (mulberry32). */
export const prng = (seed: number) => {
	let a = seed >>> 0;
	return () => {
		a = (a + 0x6d2b79f5) >>> 0;
		let t = a;
		t = Math.imul(t ^ (t >>> 15), t | 1);
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
};

export const hashSeed = (s: string) => {
	let h = 2166136261;
	for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
	return h >>> 0;
};

export const midiToHz = (m: number) => 440 * 2 ** ((m - 69) / 12);
export const dbToGain = (db: number) => 10 ** (db / 20);
export const gainToDb = (g: number) => 20 * Math.log10(Math.max(1e-12, g));

/** Pink noise (Paul Kellet's refined method). */
export const pinkNoise = (n: number, rnd: () => number) => {
	const out = new Float32Array(n);
	let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
	for (let i = 0; i < n; i++) {
		const w = rnd() * 2 - 1;
		b0 = 0.99886 * b0 + w * 0.0555179;
		b1 = 0.99332 * b1 + w * 0.0750759;
		b2 = 0.969 * b2 + w * 0.153852;
		b3 = 0.8665 * b3 + w * 0.3104856;
		b4 = 0.55 * b4 + w * 0.5329522;
		b5 = -0.7616 * b5 - w * 0.016898;
		out[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11;
		b6 = w * 0.115926;
	}
	return out;
};

export const whiteNoise = (n: number, rnd: () => number) => {
	const out = new Float32Array(n);
	for (let i = 0; i < n; i++) out[i] = rnd() * 2 - 1;
	return out;
};

export const brownNoise = (n: number, rnd: () => number) => {
	const out = new Float32Array(n);
	let last = 0;
	for (let i = 0; i < n; i++) {
		last = (last + 0.02 * (rnd() * 2 - 1)) / 1.02;
		out[i] = last * 3.5;
	}
	return out;
};

export type FilterType = 'lowpass' | 'highpass' | 'bandpass' | 'peak' | 'lowshelf' | 'highshelf';

/** RBJ cookbook biquad; coefficients can be changed while running (for sweeps). */
export class Biquad {
	b0 = 1; b1 = 0; b2 = 0; a1 = 0; a2 = 0;
	z1 = 0; z2 = 0;
	constructor(public type: FilterType, freq: number, q = 0.707, gainDb = 0) {
		this.set(freq, q, gainDb);
	}
	set(freq: number, q = 0.707, gainDb = 0) {
		const w0 = (2 * Math.PI * Math.min(freq, SR * 0.49)) / SR;
		const cos = Math.cos(w0);
		const sin = Math.sin(w0);
		const alpha = sin / (2 * q);
		const A = 10 ** (gainDb / 40);
		let b0: number, b1: number, b2: number, a0: number, a1: number, a2: number;
		switch (this.type) {
			case 'lowpass':
				b0 = (1 - cos) / 2; b1 = 1 - cos; b2 = (1 - cos) / 2; a0 = 1 + alpha; a1 = -2 * cos; a2 = 1 - alpha;
				break;
			case 'highpass':
				b0 = (1 + cos) / 2; b1 = -(1 + cos); b2 = (1 + cos) / 2; a0 = 1 + alpha; a1 = -2 * cos; a2 = 1 - alpha;
				break;
			case 'bandpass':
				b0 = alpha; b1 = 0; b2 = -alpha; a0 = 1 + alpha; a1 = -2 * cos; a2 = 1 - alpha;
				break;
			case 'peak':
				b0 = 1 + alpha * A; b1 = -2 * cos; b2 = 1 - alpha * A; a0 = 1 + alpha / A; a1 = -2 * cos; a2 = 1 - alpha / A;
				break;
			case 'lowshelf': {
				const s = 2 * Math.sqrt(A) * alpha;
				b0 = A * (A + 1 - (A - 1) * cos + s); b1 = 2 * A * (A - 1 - (A + 1) * cos); b2 = A * (A + 1 - (A - 1) * cos - s);
				a0 = A + 1 + (A - 1) * cos + s; a1 = -2 * (A - 1 + (A + 1) * cos); a2 = A + 1 + (A - 1) * cos - s;
				break;
			}
			default: {
				const s = 2 * Math.sqrt(A) * alpha;
				b0 = A * (A + 1 + (A - 1) * cos + s); b1 = -2 * A * (A - 1 + (A + 1) * cos); b2 = A * (A + 1 + (A - 1) * cos - s);
				a0 = A + 1 - (A - 1) * cos + s; a1 = 2 * (A - 1 - (A + 1) * cos); a2 = A + 1 - (A - 1) * cos - s;
			}
		}
		this.b0 = b0 / a0; this.b1 = b1 / a0; this.b2 = b2 / a0; this.a1 = a1 / a0; this.a2 = a2 / a0;
	}
	/** Transposed direct form II */
	tick(x: number) {
		const y = this.b0 * x + this.z1;
		this.z1 = this.b1 * x - this.a1 * y + this.z2;
		this.z2 = this.b2 * x - this.a2 * y;
		return y;
	}
	run(buf: Float32Array) {
		for (let i = 0; i < buf.length; i++) buf[i] = this.tick(buf[i]);
		return buf;
	}
}

/** Smooth 0..1..0 envelope with eased attack and release (seconds). */
export const envAR = (i: number, n: number, attack: number, release: number) => {
	const a = Math.max(1, attack * SR);
	const r = Math.max(1, release * SR);
	let g = 1;
	if (i < a) g = 0.5 - 0.5 * Math.cos((Math.PI * i) / a);
	if (i > n - r) g = Math.min(g, 0.5 - 0.5 * Math.cos((Math.PI * (n - i)) / r));
	return Math.max(0, g);
};

/** Freeverb-style stereo reverb (8 combs + 4 allpasses per channel). */
export class Reverb {
	private combs: {buf: Float32Array; idx: number; store: number}[][];
	private aps: {buf: Float32Array; idx: number}[][];
	constructor(public room = 0.84, public damp = 0.35) {
		const combT = [1116, 1188, 1277, 1356, 1422, 1491, 1557, 1617];
		const apT = [556, 441, 341, 225];
		const k = SR / 44100;
		this.combs = [0, 23].map((sp) => combT.map((c) => ({buf: new Float32Array(Math.round((c + sp) * k)), idx: 0, store: 0})));
		this.aps = [0, 23].map((sp) => apT.map((c) => ({buf: new Float32Array(Math.round((c + sp) * k)), idx: 0})));
	}
	process(inL: Float32Array, inR: Float32Array, outL: Float32Array, outR: Float32Array, wet: number) {
		const n = inL.length;
		for (let i = 0; i < n; i++) {
			const input = (inL[i] + inR[i]) * 0.015;
			for (let ch = 0; ch < 2; ch++) {
				let acc = 0;
				for (const c of this.combs[ch]) {
					const y = c.buf[c.idx];
					c.store = y * (1 - this.damp) + c.store * this.damp;
					c.buf[c.idx] = input + c.store * this.room;
					c.idx = (c.idx + 1) % c.buf.length;
					acc += y;
				}
				for (const a of this.aps[ch]) {
					const b = a.buf[a.idx];
					a.buf[a.idx] = acc + b * 0.5;
					a.idx = (a.idx + 1) % a.buf.length;
					acc = b - acc;
				}
				if (ch === 0) outL[i] += acc * wet;
				else outR[i] += acc * wet;
			}
		}
	}
}

/** A stereo buffer pair. */
export type Stereo = {L: Float32Array; R: Float32Array};
export const stereo = (n: number): Stereo => ({L: new Float32Array(n), R: new Float32Array(n)});

/** Add `src` into `dst` at sample offset with gain and equal-power pan (-1..1). */
export const addInto = (dst: Stereo, src: Float32Array | Stereo, offset: number, gain = 1, pan = 0) => {
	const isStereo = !(src instanceof Float32Array);
	const n = isStereo ? (src as Stereo).L.length : (src as Float32Array).length;
	const gl = gain * Math.cos(((pan + 1) * Math.PI) / 4) * Math.SQRT2;
	const gr = gain * Math.sin(((pan + 1) * Math.PI) / 4) * Math.SQRT2;
	for (let i = 0; i < n; i++) {
		const j = offset + i;
		if (j < 0 || j >= dst.L.length) continue;
		if (isStereo) {
			dst.L[j] += (src as Stereo).L[i] * gain;
			dst.R[j] += (src as Stereo).R[i] * gain;
		} else {
			const v = (src as Float32Array)[i];
			dst.L[j] += v * gl;
			dst.R[j] += v * gr;
		}
	}
};
