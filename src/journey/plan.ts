/**
 * Turns a journey into exact timing and physics. Shared by the video engine,
 * the sound mixer, QA and the upload pack, so every readout, caption,
 * chapter and sound lines up.
 *
 * - Landmarks are spaced evenly in time (the pacing of the format).
 * - Your position is a smooth curve (monotone cubic in log space) through
 *   the real landmark positions, so the speed shown is exactly the speed
 *   that gets you there.
 * - Forward journeys use real special relativity: the video clock is YOUR
 *   clock (proper time). Proper velocity w = dx/dτ, speed v = w/√(1+w²/c²),
 *   and the clocks at home run γ = √(1+w²/c²) times faster.
 */
import type {Journey, World} from './schema';

export const C = 299_792_458;
export const LY = 9.4607304725808e15;
export const YEAR = 365.25 * 86400;

export const HOOK_SEC = 6;
/** The Quick Bet card after the hook */
export const BET_SEC = 8;
export const STING_SEC = 2.5;
export const OUTRO_SEC = 28;
/** With a bet, the outro ends on the answer reveal */
export const OUTRO_BET_SEC = 32;
/** A Reality Check interruption */
export const RC_SEC = 5.6;
/** THE BIG PICTURE: a zoom-out to a to-scale diagram, about every 3 min 40 s of the trip */
export const TWIST_SEC = 9.5;
export const TWIST_EVERY = 220;
/** When, after the last landmark, the bet's answer is revealed */
export const ANSWER_FROM = 22.5;
export const END_CARD_SEC = 12;
const SAMPLE_HZ = 60;

export type TimedCaption = {start: number; end: number; text: string; kind: 'hook' | 'line'};

export type JourneyState = {
	t: number;
	phase: 'hook' | 'bet' | 'sting' | 'story' | 'outro' | 'endCard';
	pos: number;
	/** d(ln pos)/dt: how fast things are escalating (per second of video) */
	logRate: number;
	/** Proper velocity (forward) or rate of change (up/down), metres per second */
	w: number;
	/** Speed in m/s (forward journeys) */
	v: number;
	gamma: number;
	/** Seconds by your clock since the start */
	yourTime: number;
	/** Seconds the clocks at home are ahead of yours */
	homeAhead: number;
	segment: number;
	world: World;
	prevWorld: World;
	/** 0..1: how far we have blended from prevWorld into world */
	worldMix: number;
	segmentProgress: number;
	next: number | null;
	distToNext: number;
	secondary: number | null;
	comparison: string | null;
	/** Metres of road travelled (capped real speed) */
	ground: number;
	/** Abstract distance for sky/space worlds */
	flow: number;
	groundSpeed: number;
	flowSpeed: number;
};

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** Monotone cubic (Fritsch–Carlson) interpolation with derivative. */
const pchip = (xs: number[], ys: number[]) => {
	const n = xs.length;
	const h = xs.slice(1).map((x, i) => x - xs[i]);
	const d = h.map((hi, i) => (ys[i + 1] - ys[i]) / hi);
	const m = new Array(n).fill(0);
	m[0] = d[0];
	m[n - 1] = d[n - 2];
	for (let k = 1; k < n - 1; k++) {
		if (d[k - 1] * d[k] <= 0) m[k] = 0;
		else {
			const w1 = 2 * h[k] + h[k - 1];
			const w2 = h[k] + 2 * h[k - 1];
			m[k] = (w1 + w2) / (w1 / d[k - 1] + w2 / d[k]);
		}
	}
	return (x: number): [number, number] => {
		if (x <= xs[0]) return [ys[0] + m[0] * (x - xs[0]), m[0]];
		if (x >= xs[n - 1]) return [ys[n - 1] + m[n - 1] * (x - xs[n - 1]), m[n - 1]];
		let k = 0;
		while (k < n - 2 && x > xs[k + 1]) k++;
		const hk = h[k];
		const s = (x - xs[k]) / hk;
		const s2 = s * s;
		const s3 = s2 * s;
		const y = (2 * s3 - 3 * s2 + 1) * ys[k] + (s3 - 2 * s2 + s) * hk * m[k] + (-2 * s3 + 3 * s2) * ys[k + 1] + (s3 - s2) * hk * m[k + 1];
		const dy = ((6 * s2 - 6 * s) * ys[k] + (3 * s2 - 4 * s + 1) * hk * m[k] + (-6 * s2 + 6 * s) * ys[k + 1] + (3 * s2 - 2 * s) * hk * m[k + 1]) / hk;
		return [y, dy];
	};
};

/** How long a caption needs on screen. */
const readSec = (text: string) => Math.min(4.6, Math.max(2.4, 0.9 + text.trim().split(/\s+/).length / 3));

export type JourneyPlan = ReturnType<typeof buildJourneyPlan>;

export const buildJourneyPlan = (j: Journey, opts: {targetSec?: number} = {}) => {
	const target = opts.targetSec ?? 540;
	const n = j.landmarks.length;
	const values = j.landmarks.map((l) => (typeof l.value === 'number' ? l.value : NaN));
	const hasBet = Boolean(j.bet);
	const stingStart = HOOK_SEC + (hasBet ? BET_SEC : 0);
	const storyStart = stingStart + STING_SEC;
	const outroSec = hasBet ? OUTRO_BET_SEC : OUTRO_SEC;
	const spacing = Math.min(48, Math.max(20, (target - storyStart - outroSec - END_CARD_SEC) / n));
	const passTimes = values.map((_, i) => storyStart + (i + 1) * spacing);
	const lastPass = passTimes[n - 1];
	const endCardStart = lastPass + outroSec;
	const answerStart = lastPass + ANSWER_FROM;
	// The hook is a flash-forward to a big moment late in the trip (not the very end: that is the bet's answer)
	const hookLandmark = (() => {
		const cands = j.landmarks.map((l, i) => ({l, i})).filter(({l, i}) => l.dramatic && i <= Math.floor(n * 0.55) && i >= Math.floor(n * 0.25) && l.look !== 'none');
		return cands.length ? cands[cands.length - 1].i : Math.min(n - 1, Math.round(n * 0.45));
	})();
	/** Journey time shown at video time t (the hook replays a later moment) */
	const journeyTime = (t: number) => (t < HOOK_SEC ? passTimes[hookLandmark] - 4.6 + t * 0.9 : Math.max(storyStart, t));
	const totalSec = endCardStart + END_CARD_SEC;

	// Position curve in log space through (start, landmarks)
	const xs = [storyStart, ...passTimes];
	const ys = [Math.log(j.startValue), ...values.map((v) => Math.log(v))];
	const curve = pchip(xs, ys);

	// Integrate (γ - 1) over your time: how far the home clocks run ahead (forward journeys)
	const steps = Math.ceil((totalSec - storyStart) * SAMPLE_HZ) + 2;
	const homeCum = new Float64Array(steps);
	// γ - 1 computed without cancellation: x / (√(1+x) + 1), x = (w/c)²
	const gammaAt = (t: number) => {
		const [lp, dlp] = curve(t);
		const w = Math.exp(lp) * dlp;
		if (j.kind !== 'forward') return 0;
		const x = (w / C) ** 2;
		return x / (Math.sqrt(1 + x) + 1);
	};
	for (let i = 1; i < steps; i++) {
		const t0 = storyStart + (i - 1) / SAMPLE_HZ;
		const t1 = storyStart + i / SAMPLE_HZ;
		homeCum[i] = homeCum[i - 1] + ((gammaAt(t0) + gammaAt(t1)) / 2) * (t1 - t0);
	}
	// Visual motion tables. Frames are rendered independently, so the
	// scrolling of the world must be a pure function of time:
	//  ground: metres travelled for road worlds (real speed, capped so it stays watchable)
	//  flow:   abstract "rush" for sky/space worlds, rising with the escalation rate
	const groundCum = new Float64Array(steps);
	const flowCum = new Float64Array(steps);
	const groundSpeed = (t: number) => {
		const [lp, dlp] = curve(t);
		const w = Math.exp(lp) * dlp;
		const v = j.kind === 'forward' ? w / Math.sqrt(1 + (w / C) ** 2) : w;
		return Math.min(Math.max(v, 0), 230);
	};
	const flowSpeed = (t: number) => 0.35 + 3.2 * Math.min(1, Math.max(0, curve(t)[1]) / 0.35);
	for (let i = 1; i < steps; i++) {
		const t0 = storyStart + (i - 1) / SAMPLE_HZ;
		const t1 = storyStart + i / SAMPLE_HZ;
		groundCum[i] = groundCum[i - 1] + ((groundSpeed(t0) + groundSpeed(t1)) / 2) * (t1 - t0);
		flowCum[i] = flowCum[i - 1] + ((flowSpeed(t0) + flowSpeed(t1)) / 2) * (t1 - t0);
	}
	const tableAt = (tab: Float64Array, t: number) => {
		const x = (t - storyStart) * SAMPLE_HZ;
		if (x <= 0) return x / SAMPLE_HZ;
		const i = Math.min(steps - 2, Math.floor(x));
		return lerp(tab[i], tab[i + 1], Math.min(1, x - i));
	};
	const homeAt = (t: number) => {
		const x = (t - storyStart) * SAMPLE_HZ;
		if (x <= 0) return 0;
		const i = Math.min(steps - 2, Math.floor(x));
		return lerp(homeCum[i], homeCum[i + 1], Math.min(1, x - i));
	};

	// Secondary custom readout: values per landmark, interpolated (log if wide range)
	const secVals = j.landmarks.map((l) => (typeof l.secondary === 'number' ? l.secondary : null));
	const secondaryAt = (t: number): number | null => {
		if (j.secondary.mode !== 'custom') return null;
		const known = passTimes.map((pt, i) => [pt, secVals[i]] as const).filter((p) => p[1] !== null) as [number, number][];
		if (known.length === 0) return null;
		if (t <= known[0][0]) return known[0][1];
		for (let i = 0; i < known.length - 1; i++) {
			const [ta, va] = known[i];
			const [tb, vb] = known[i + 1];
			if (t <= tb) {
				const u = (t - ta) / (tb - ta);
				return va > 0 && vb > 0 && Math.max(va, vb) / Math.min(va, vb) > 50 ? Math.exp(lerp(Math.log(va), Math.log(vb), u)) : lerp(va, vb, u);
			}
		}
		return known[known.length - 1][1];
	};

	const worldOf = (seg: number): World => (seg <= 0 ? j.landmarks[0]?.world ?? j.startWorld : j.landmarks[Math.min(n, seg) - 1].world);

	const state = (t: number): JourneyState => {
		const phase: JourneyState['phase'] = t < HOOK_SEC ? 'hook' : t < stingStart ? 'bet' : t < storyStart ? 'sting' : t < lastPass ? 'story' : t < endCardStart ? 'outro' : 'endCard';
		const tt = journeyTime(t);
		const [lp, dlp] = curve(tt);
		const pos = Math.exp(lp);
		const w = pos * dlp;
		const gamma = j.kind === 'forward' ? Math.sqrt(1 + (w / C) ** 2) : 1;
		const v = j.kind === 'forward' ? w / gamma : w;
		const yourTime = tt - storyStart;
		const homeAhead = homeAt(tt);
		let seg = 0;
		while (seg < n && tt > passTimes[seg]) seg++;
		// seg = index of the next landmark (0-based); segment number for worlds is seg+1
		const segNum = Math.min(n, seg + 1);
		const world = j.landmarks[Math.min(n - 1, seg)].world;
		const prevWorld = seg === 0 ? j.startWorld : j.landmarks[seg - 1].world;
		const segStart = seg === 0 ? storyStart : passTimes[seg - 1];
		const segEnd = seg < n ? passTimes[seg] : endCardStart;
		const worldMix = prevWorld === world ? 1 : Math.min(1, Math.max(0, (tt - segStart) / 2.6));
		const next = seg < n ? seg : null;
		const distToNext = next !== null ? Math.max(0, (values[next] ?? 0) - pos) : 0;
		// The latest real comparison that is true right now
		const primaryNow = j.primary.format === 'speed' ? v : pos;
		let comparison: string | null = null;
		let best = -Infinity;
		for (const c of j.comparisons) {
			const at = typeof c.atValue === 'number' ? c.atValue : Infinity;
			if (primaryNow >= at && at > best) {
				best = at;
				comparison = c.text;
			}
		}
		return {
			t,
			phase,
			pos,
			logRate: dlp,
			w,
			v,
			gamma,
			yourTime,
			homeAhead,
			segment: segNum,
			world,
			prevWorld,
			worldMix,
			segmentProgress: Math.min(1, Math.max(0, (tt - segStart) / (segEnd - segStart))),
			next,
			distToNext,
			secondary: secondaryAt(tt),
			comparison,
			ground: tableAt(groundCum, tt),
			flow: tableAt(flowCum, tt),
			groundSpeed: groundSpeed(tt),
			flowSpeed: flowSpeed(tt),
		};
	};

	// The Big Picture: placed by the engine every ~3 min 40 s, between two landmark passes
	const twistCount = Math.max(0, Math.floor((lastPass - storyStart - 20) / TWIST_EVERY));
	const twists: {start: number; end: number; text: string; index: number}[] = [];
	for (let k = 1; k <= twistCount; k++) {
		const want = storyStart + k * TWIST_EVERY;
		const i = Math.max(0, passTimes.findIndex((p) => p > want) - 1);
		const start = Math.min(lastPass - TWIST_SEC - 2, passTimes[i] + Math.max(4.6, spacing * 0.3));
		twists.push({start, end: start + TWIST_SEC, text: j.twists[k - 1] ?? '', index: k});
	}
	const inTwist = (a: number, b: number) => twists.find((w) => a < w.end + 0.5 && b > w.start - 0.5);

	// Reality Checks: fixed windows, at least 30 s apart, inside the story, never during a Big Picture
	const realityChecks: {start: number; end: number; text: string; tag: string; landmark: number}[] = [];
	[...j.realityChecks]
		.map((r) => ({...r, at: (passTimes[r.landmark - 1] ?? lastPass) + r.offsetSec}))
		.sort((a, b) => a.at - b.at)
		.forEach((r) => {
			const prev = realityChecks[realityChecks.length - 1];
			let start = Math.max(r.at, storyStart + 4, prev ? prev.end + 25 : 0);
			for (let w = inTwist(start, start + RC_SEC); w; w = inTwist(start, start + RC_SEC)) start = w.end + 3;
			if (start + RC_SEC > lastPass + 8) return;
			realityChecks.push({start, end: start + RC_SEC, text: r.text, tag: r.tag && /^hypothetically,/i.test(r.tag.trim()) ? r.tag.trim() : "Hypothetically, you're fine.", landmark: r.landmark});
		});
	const inRc = (a: number, b: number) => realityChecks.find((r) => a < r.end + 0.4 && b > r.start - 0.4) ?? inTwist(a, b);

	// Captions with no overlaps (and never during a Reality Check)
	const raw: TimedCaption[] = [];
	raw.push({start: 0.8, end: HOOK_SEC - 0.4, text: j.hookLine, kind: 'hook'});
	j.startCaptions.forEach((c) => raw.push({start: storyStart + 1 + c.atSec, end: 0, text: c.text, kind: 'line'}));
	j.landmarks.forEach((l, i) => l.captions.forEach((c) => raw.push({start: passTimes[i] + c.offsetSec, end: 0, text: c.text, kind: 'line'})));
	j.endingCaptions.forEach((text, k) => raw.push({start: lastPass + (hasBet ? 3 : 4) + k * (hasBet ? 4.8 : 5.5), end: 0, text, kind: 'line'}));
	const lines = raw.filter((c) => c.kind === 'line').sort((a, b) => a.start - b.start);
	const placed: TimedCaption[] = [raw[0]];
	let cursor = storyStart + 0.5;
	const captionLimit = hasBet ? answerStart - 0.6 : endCardStart - 0.5;
	for (const c of lines) {
		let start = Math.max(c.start, cursor);
		for (let rc = inRc(start, start + readSec(c.text)); rc; rc = inRc(start, start + readSec(c.text))) start = rc.end + 0.5;
		const end = start + readSec(c.text);
		if (end > captionLimit) continue;
		placed.push({...c, start, end});
		cursor = end + 0.45;
	}

	// YouTube chapters: the hook, the start, then the stretch leading to each landmark
	const chapters = [
		{t: 0, title: j.landmarks[0] ? 'It begins' : 'Start'},
		...j.landmarks.map((l, i) => ({t: i === 0 ? storyStart + 2 : passTimes[i - 1] + 1, title: l.chapter})),
		{t: lastPass + 1, title: 'The end'},
	];

	return {
		fps: 60,
		totalSec,
		storyStart,
		stingStart,
		hasBet,
		answerStart,
		hookLandmark,
		journeyTime,
		realityChecks,
		twists,
		twistCount,
		spacing,
		passTimes,
		lastPass,
		endCardStart,
		captions: placed,
		chapters,
		state,
		worldOf,
		values,
	};
};

/** Problems Claude must fix before the journey can be built. */
export const checkJourney = (j: Journey): string[] => {
	const out: string[] = [];
	let prev = j.startValue;
	j.landmarks.forEach((l, i) => {
		if (typeof l.value !== 'number' || !Number.isFinite(l.value)) out.push(`Landmark ${i + 1} "${l.name}": value is not a number.`);
		else if (l.value <= prev) out.push(`Landmark ${i + 1} "${l.name}" (${l.value} m) must be further than the previous one (${prev} m). Landmarks go in order of increasing value.`);
		else if (l.value / prev > 1e6) out.push(`Landmark ${i + 1} "${l.name}" jumps ${(l.value / prev).toExponential(1)} times further than the previous; add a landmark in between (max x1,000,000 per step).`);
		if (typeof l.value === 'number') prev = l.value;
	});
	if (j.kind !== 'forward' && j.secondary.mode === 'homeClock') out.push('homeClock only works for forward journeys.');
	if (j.secondary.mode === 'custom' && !j.landmarks.some((l) => typeof l.secondary === 'number')) out.push('secondary.mode is "custom" but no landmark has a secondary value.');
	return out;
};

/** The plan for a whole journey storyboard (uses its own target length). */
export const planOf = (sb: {journey: Journey; targetSec?: number}) => buildJourneyPlan(sb.journey, {targetSec: sb.targetSec});
