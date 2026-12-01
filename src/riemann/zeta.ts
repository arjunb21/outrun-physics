/**
 * The Riemann zeta function on the critical line, computed for real (no
 * faked curves), for the Riemann hypothesis Short:
 *  - zeta(s) by Euler-Maclaurin summation (accurate to ~1e-10 for |t| <= 300)
 *  - the Riemann-Siegel theta function and Hardy's Z(t) = e^{i theta(t)} zeta(1/2 + it), which is real
 *  - the non-trivial zeros, found as sign changes of Z(t) and refined by bisection
 *  - Chebyshev's psi(x), exactly, and Riemann's explicit formula built from the zeros
 */

export type C = [number, number];
const add = (a: C, b: C): C => [a[0] + b[0], a[1] + b[1]];
const mul = (a: C, b: C): C => [a[0] * b[0] - a[1] * b[1], a[0] * b[1] + a[1] * b[0]];
const div = (a: C, b: C): C => {
	const d = b[0] * b[0] + b[1] * b[1];
	return [(a[0] * b[0] + a[1] * b[1]) / d, (a[1] * b[0] - a[0] * b[1]) / d];
};
/** n^(-s) for real n > 0 and complex s */
const npow = (n: number, s: C): C => {
	const r = Math.exp(-s[0] * Math.log(n));
	const a = -s[1] * Math.log(n);
	return [r * Math.cos(a), r * Math.sin(a)];
};

// Bernoulli numbers B_2 .. B_20
const B2K = [1 / 6, -1 / 30, 1 / 42, -1 / 30, 5 / 66, -691 / 2730, 7 / 6, -3617 / 510, 43867 / 798, -174611 / 330];

/** zeta(s) for complex s (s != 1), Euler-Maclaurin with N terms and 10 correction terms. */
export const zeta = (s: C, N = Math.max(30, Math.ceil(Math.abs(s[1]) / 4) + 20)): C => {
	let sum: C = [0, 0];
	for (let n = 1; n < N; n++) sum = add(sum, npow(n, s));
	const Ns = npow(N, s); // N^-s
	// N^(1-s)/(s-1)
	sum = add(sum, div(mul([N, 0], Ns), [s[0] - 1, s[1]]));
	sum = add(sum, [Ns[0] / 2, Ns[1] / 2]);
	// sum_k B_2k/(2k)! * s(s+1)...(s+2k-2) * N^(-s-2k+1)
	let term: C = mul(s, Ns); // s * N^-s, divided by N below
	term = [term[0] / N, term[1] / N];
	let fact = 2; // (2k)!
	for (let k = 1; k <= B2K.length; k++) {
		sum = add(sum, [(B2K[k - 1] / fact) * term[0], (B2K[k - 1] / fact) * term[1]]);
		// next: multiply by (s+2k-1)(s+2k) / N^2
		term = mul(term, [s[0] + 2 * k - 1, s[1]]);
		term = mul(term, [s[0] + 2 * k, s[1]]);
		term = [term[0] / (N * N), term[1] / (N * N)];
		fact *= (2 * k + 1) * (2 * k + 2);
	}
	return sum;
};

/** The Riemann-Siegel theta function (asymptotic series; accurate for t > 6). */
export const theta = (t: number) => (t / 2) * Math.log(t / (2 * Math.PI)) - t / 2 - Math.PI / 8 + 1 / (48 * t) + 7 / (5760 * t ** 3) + 31 / (80640 * t ** 5);

/** Hardy's Z(t): real, and its sign changes are exactly the zeros on the critical line. */
export const hardyZ = (t: number) => {
	const z = zeta([0.5, t]);
	const th = theta(t);
	return z[0] * Math.cos(th) - z[1] * Math.sin(th);
};

/** The imaginary parts of the first non-trivial zeros, up to tMax. */
export const findZeros = (tMax = 240, step = 0.05): number[] => {
	const out: number[] = [];
	let t0 = 10;
	let z0 = hardyZ(t0);
	for (let t = t0 + step; t <= tMax; t += step) {
		const z = hardyZ(t);
		if (Math.sign(z) !== Math.sign(z0)) {
			let a = t - step;
			let b = t;
			let za = z0;
			for (let i = 0; i < 50; i++) {
				const m = (a + b) / 2;
				const zm = hardyZ(m);
				if (Math.sign(zm) === Math.sign(za)) {
					a = m;
					za = zm;
				} else b = m;
			}
			out.push((a + b) / 2);
		}
		t0 = t;
		z0 = z;
	}
	return out;
};

/** The path of zeta(1/2 + it) for t from 0 to tMax (the "zeta spiral"). */
export const zetaPath = (tMax: number, samples: number): {t: number; re: number; im: number}[] =>
	Array.from({length: samples + 1}, (_, i) => {
		const t = (i / samples) * tMax;
		const z = zeta([0.5, t]);
		return {t, re: z[0], im: z[1]};
	});

const isPrime = (n: number) => {
	if (n < 2) return false;
	for (let d = 2; d * d <= n; d++) if (n % d === 0) return false;
	return true;
};
export const primesUpTo = (n: number) => Array.from({length: n + 1}, (_, i) => i).filter(isPrime);

/** Chebyshev's psi(x): the sum of log p over prime powers p^k <= x (a staircase). */
export const psiExact = (x: number) => {
	let s = 0;
	for (const p of primesUpTo(Math.floor(x))) for (let q = p; q <= x; q *= p) s += Math.log(p);
	return s;
};

/** Riemann's explicit formula using the first K zeros (assuming they are on the critical line, as the hypothesis says). */
export const psiFromZeros = (x: number, zeros: number[], K: number) => {
	let s = x - Math.log(2 * Math.PI) - 0.5 * Math.log(1 - x ** -2);
	const sx = Math.sqrt(x);
	const lx = Math.log(x);
	const kk = Math.floor(K);
	const frac = K - kk;
	for (let k = 0; k < Math.min(Math.ceil(K), zeros.length); k++) {
		const g = zeros[k];
		const w = k < kk ? 1 : frac; // the newest zero fades in
		s -= w * 2 * sx * ((0.5 * Math.cos(g * lx) + g * Math.sin(g * lx)) / (0.25 + g * g));
	}
	return s;
};
