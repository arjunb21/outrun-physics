/**
 * A driving procedural beat for races: kick, snare/clap, closed hats and a
 * pulsing bass on the video's root note. All synthesised (no samples, free).
 *  - tempo glides from bpmStart to bpmEnd over the race;
 *  - energy(t) 0..1 thins or fills the pattern (hats double, kick gets busier);
 *  - drops: the beat cuts out for half a second before each drop, then slams
 *    back in with a big kick + bass hit (used on lead changes);
 *  - mute windows (Reality Checks, Big Pictures) duck it out smoothly.
 */
import {loadConfig} from '../util/config';
import {Biquad, SR, midiToHz, prng, stereo, type Stereo} from './dsp';

const kick = (gain: number, big = false) => {
	const n = Math.round(SR * (big ? 0.7 : 0.38));
	const out = new Float32Array(n);
	let ph = 0;
	for (let i = 0; i < n; i++) {
		const t = i / SR;
		const f = 45 + (big ? 140 : 110) * Math.exp(-t * 38);
		ph += (2 * Math.PI * f) / SR;
		// soft 2 ms attack: instant jumps make AAC overshoot (clipping after encoding)
		const att = Math.min(1, t / 0.002);
		const env = Math.exp(-t * (big ? 6 : 11)) * att;
		const click = t < 0.005 ? Math.sin((Math.PI * t) / 0.005) * 0.35 : 0;
		out[i] = (Math.sin(ph) * env + click) * gain;
	}
	return out;
};

const snare = (gain: number, rnd: () => number) => {
	const n = Math.round(SR * 0.24);
	const out = new Float32Array(n);
	const bp = new Biquad('bandpass', 1900, 0.8);
	const hp = new Biquad('highpass', 700);
	let ph = 0;
	for (let i = 0; i < n; i++) {
		const t = i / SR;
		ph += (2 * Math.PI * 190) / SR;
		const noise = hp.tick(bp.tick(rnd() * 2 - 1));
		out[i] = (noise * 2.2 * Math.exp(-t * 18) + Math.sin(ph) * 0.5 * Math.exp(-t * 30)) * gain * Math.min(1, t / 0.0015);
	}
	return out;
};

const hat = (gain: number, rnd: () => number, open = false) => {
	const n = Math.round(SR * (open ? 0.22 : 0.05));
	const out = new Float32Array(n);
	const hp = new Biquad('highpass', 7500, 0.9);
	for (let i = 0; i < n; i++) {
		const t = i / SR;
		out[i] = hp.tick(rnd() * 2 - 1) * Math.exp(-t * (open ? 14 : 70)) * gain * Math.min(1, t / 0.001);
	}
	return out;
};

const bassNote = (hz: number, seconds: number, gain: number) => {
	const n = Math.round(SR * seconds);
	const out = new Float32Array(n);
	const lp = new Biquad('lowpass', 520, 0.9);
	let ph = 0;
	for (let i = 0; i < n; i++) {
		const t = i / SR;
		ph += (2 * Math.PI * hz) / SR;
		const saw = ((ph / (2 * Math.PI)) % 1) * 2 - 1;
		const env = Math.min(1, t / 0.006) * Math.exp(-t * 4.5);
		out[i] = lp.tick(saw * 0.6 + Math.sin(ph) * 0.7) * env * gain;
	}
	return out;
};

const add = (dst: Stereo, src: Float32Array, at: number, gain: number, pan = 0) => {
	const gl = gain * (pan > 0 ? 1 - pan : 1);
	const gr = gain * (pan < 0 ? 1 + pan : 1);
	for (let i = 0; i < src.length; i++) {
		const j = at + i;
		if (j < 0 || j >= dst.L.length) continue;
		dst.L[j] += src[i] * gl;
		dst.R[j] += src[i] * gr;
	}
};

export const beat = (o: {
	seconds: number;
	start: number;
	end: number;
	bpmStart: number;
	bpmEnd: number;
	root: number;
	seed: number;
	energy: (t: number) => number;
	drops: number[];
	mutes: {start: number; end: number}[];
}): Stereo => {
	const total = Math.ceil(o.seconds * SR);
	const out = stereo(total);
	if (!loadConfig().audio.music) return out; // music off: no beat
	const rnd = prng(o.seed);
	// A minor-ish bass line around the root, one note per bar
	const line = [0, 0, -2, -4, 0, 3, -2, -5].map((d) => midiToHz(o.root + d));
	let t = o.start;
	let step = 0;
	while (t < o.end) {
		const u = (t - o.start) / Math.max(1, o.end - o.start);
		const bpm = o.bpmStart + (o.bpmEnd - o.bpmStart) * u * u;
		const sixteenth = 60 / bpm / 4;
		const e = Math.max(0, Math.min(1, o.energy(t)));
		const muted = o.mutes.some((w) => t > w.start - 0.15 && t < w.end + 0.1);
		const preDrop = o.drops.some((d) => t >= d - 0.5 && t < d);
		const at = Math.round(t * SR);
		const pos = step % 16;
		if (!muted && !preDrop && e > 0.05) {
			// kick: four on the floor, extra pushes when energy is high
			if (pos % 4 === 0 || (e > 0.75 && (pos === 7 || pos === 14))) add(out, kick(0.9), at, 0.9);
			// snare/clap on 2 and 4 once energy builds
			if ((pos === 4 || pos === 12) && e > 0.25) add(out, snare(0.55, rnd), at, 0.8, 0.05);
			// hats: 8ths, then 16ths at high energy, open hat on the offbeat
			if (pos % 2 === 1 || (e > 0.6 && pos % 1 === 0)) add(out, hat(0.18 + 0.12 * e, rnd), at, 1, pos % 4 === 1 ? -0.3 : 0.3);
			if (pos % 4 === 2 && e > 0.4) add(out, hat(0.14, rnd, true), at, 1, 0.25);
			// bass: driving eighths on the bar's note
			if (pos % 2 === 0 && e > 0.15) {
				const bar = Math.floor(step / 16);
				add(out, bassNote(line[bar % line.length] * (pos % 8 === 6 ? 2 : 1), sixteenth * 1.8, 0.45 + 0.2 * e), at, 1);
			}
		}
		step++;
		t += sixteenth;
	}
	// drops: big kick + low bass slam
	for (const d of o.drops) {
		if (d < o.start || d > o.end) continue;
		const at = Math.round(d * SR);
		add(out, kick(1.2, true), at, 1);
		add(out, bassNote(midiToHz(o.root), 1.2, 0.9), at, 1);
	}
	// smooth duck under mute windows
	for (const w of o.mutes) {
		const a = Math.round((w.start - 0.15) * SR);
		const b = Math.round((w.end + 0.25) * SR);
		for (let i = Math.max(0, a); i < Math.min(total, b); i++) {
			out.L[i] *= 0.15;
			out.R[i] *= 0.15;
		}
	}
	return out;
};
