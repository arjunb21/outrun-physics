/**
 * Loudness to YouTube's target: integrated loudness per ITU-R BS.1770-4
 * (K-weighting, 400 ms blocks with 75% overlap, absolute -70 LUFS gate,
 * relative -10 LU gate), then a look-ahead peak limiter. The result is
 * double-checked with ffmpeg's loudnorm analysis in QA.
 */
import {SR, type Stereo} from './dsp';

/** K-weighting coefficients for 48 kHz from the standard. */
const kWeight = (x: Float32Array) => {
	const out = new Float32Array(x.length);
	// Stage 1: high-shelf pre-filter
	const b0 = 1.53512485958697, b1 = -2.69169618940638, b2 = 1.19839281085285;
	const a1 = -1.69065929318241, a2 = 0.73248077421585;
	// Stage 2: RLB high-pass
	const c0 = 1.0, c1 = -2.0, c2 = 1.0;
	const d1 = -1.99004745483398, d2 = 0.99007225036621;
	let x1 = 0, x2 = 0, y1 = 0, y2 = 0, u1 = 0, u2 = 0, v1 = 0, v2 = 0;
	for (let i = 0; i < x.length; i++) {
		const xi = x[i];
		const y = b0 * xi + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2;
		x2 = x1; x1 = xi; y2 = y1; y1 = y;
		const v = c0 * y + c1 * u1 + c2 * u2 - d1 * v1 - d2 * v2;
		u2 = u1; u1 = y; v2 = v1; v1 = v;
		out[i] = v;
	}
	return out;
};

export const integratedLufs = (s: Stereo) => {
	const kl = kWeight(s.L);
	const kr = kWeight(s.R);
	const block = Math.round(0.4 * SR);
	const step = Math.round(0.1 * SR);
	// prefix sums of squares for fast block energy
	const n = kl.length;
	const pre = new Float64Array(n + 1);
	for (let i = 0; i < n; i++) pre[i + 1] = pre[i] + kl[i] * kl[i] + kr[i] * kr[i];
	const zs: number[] = [];
	for (let start = 0; start + block <= n; start += step) zs.push((pre[start + block] - pre[start]) / block);
	const lufs = (z: number) => -0.691 + 10 * Math.log10(Math.max(1e-20, z));
	const abs = zs.filter((z) => lufs(z) > -70);
	if (abs.length === 0) return -Infinity;
	const meanAbs = abs.reduce((a, b) => a + b, 0) / abs.length;
	const rel = lufs(meanAbs) - 10;
	const gated = abs.filter((z) => lufs(z) > rel);
	return lufs(gated.reduce((a, b) => a + b, 0) / gated.length);
};

export const samplePeakDb = (s: Stereo) => {
	let m = 0;
	for (let i = 0; i < s.L.length; i++) m = Math.max(m, Math.abs(s.L[i]), Math.abs(s.R[i]));
	return 20 * Math.log10(Math.max(1e-12, m));
};

export const applyGain = (s: Stereo, g: number) => {
	for (let i = 0; i < s.L.length; i++) {
		s.L[i] *= g;
		s.R[i] *= g;
	}
};

/**
 * Transparent look-ahead limiter: gain reduction is found ahead of each
 * peak (sliding minimum), smoothed so it never clicks, and released slowly.
 */
export const limit = (s: Stereo, ceilingDb: number, lookMs = 5, releaseMs = 120) => {
	const n = s.L.length;
	const ceil = 10 ** (ceilingDb / 20);
	const look = Math.max(1, Math.round((lookMs / 1000) * SR));
	const g = new Float32Array(n);
	for (let i = 0; i < n; i++) {
		const a = Math.max(Math.abs(s.L[i]), Math.abs(s.R[i]));
		g[i] = a > ceil ? ceil / a : 1;
	}
	// sliding minimum over [i - look, i + look] (monotonic deque)
	const mn = new Float32Array(n);
	const dq = new Int32Array(n);
	let head = 0, tail = 0;
	let j = 0;
	for (let i = 0; i < n; i++) {
		const hi = Math.min(n - 1, i + look);
		while (j <= hi) {
			while (tail > head && g[dq[tail - 1]] >= g[j]) tail--;
			dq[tail++] = j++;
		}
		while (dq[head] < i - look) head++;
		mn[i] = g[dq[head]];
	}
	// Box-average the sliding minimum over the same ±look window: at every
	// peak the average equals the needed gain exactly, and in between the
	// gain moves in smooth ramps (no clicks). Then release slowly.
	const pre = new Float64Array(n + 1);
	for (let i = 0; i < n; i++) pre[i + 1] = pre[i] + mn[i];
	const rel = 1 - Math.exp(-1 / ((releaseMs / 1000) * SR));
	let y = 1;
	for (let i = 0; i < n; i++) {
		const a = Math.max(0, i - look);
		const b = Math.min(n, i + look + 1);
		const box = (pre[b] - pre[a]) / (b - a);
		y = box < y ? box : y + (box - y) * rel;
		s.L[i] *= y;
		s.R[i] *= y;
	}
};

/** Bring a mix to the target loudness with a safe peak ceiling. */
export const normalize = (s: Stereo, targetLufs: number, ceilingDb: number) => {
	for (let pass = 0; pass < 3; pass++) {
		const l = integratedLufs(s);
		const g = 10 ** ((targetLufs - l) / 20);
		applyGain(s, g);
		limit(s, ceilingDb);
		if (Math.abs(integratedLufs(s) - targetLufs) < 0.3) break;
	}
	return {lufs: integratedLufs(s), peakDb: samplePeakDb(s)};
};
