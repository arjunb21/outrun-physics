/**
 * Timing for the vertical race SHORT (1080x1920, under a minute).
 *
 * The Short replays the same simulated race as the long video, but on its
 * own clock: the race is squeezed into ~38 s, with every lead change given
 * room to breathe (no dead stretches, no pile-ups), then a photo finish and
 * an end card pointing to the full video.
 *
 *  - 'full':  question + bet -> whole race -> winner -> "full race on the channel"
 *  - 'tease': question + bet -> race up to the last lead change -> "who wins?"
 *
 * Everything is a pure function of time, so frames can render in parallel.
 */
import type {RaceStoryboard} from './schema';
import {planRace, type RacePlan, type RaceState} from './plan';
import {popEvents, type PopEvent} from './fx/compare';

/** full: whole race, points to the long video; tease: stops before the finish; solo: whole race, stands alone (daily Short with no long video) */
export type ShortVariant = 'full' | 'tease' | 'solo';

export const SHORT = {
	W: 1080,
	H: 1920,
	/** flash-forward hook: a freeze-frame of the race's biggest moment, then a rewind to the start */
	hookSec: 1.7,
	/** the last moments fade back into the hook frame, so the Short loops seamlessly */
	loopSec: 0.6,
	/** question + bet before the start */
	introSec: 3.6,
	raceSec: 38,
	finishSec: 5.4,
	outroSec: 4.2,
	teaseRaceSec: 30,
	teaseOutroSec: 4.6,
	leadBannerSec: 1.9,
};

const SAMPLE_HZ = 60;

const readSec = (text: string) => Math.min(3.8, Math.max(2.2, 0.8 + text.trim().split(/\s+/).length / 3.4));

export const planRaceShort = (sb: RaceStoryboard, variant: ShortVariant = 'full') => {
	const plan: RacePlan = planRace(sb);
	const leadTs = plan.leadEvents.map((e) => e.t);
	const hookSec = SHORT.hookSec;
	const raceStart = hookSec + SHORT.introSec;
	const D = variant === 'tease' ? SHORT.teaseRaceSec : SHORT.raceSec;
	// The tease stops a few beats after the last lead change
	const mainEnd = variant === 'tease' && leadTs.length ? Math.min(plan.raceEnd, leadTs[leadTs.length - 1] + Math.min(25, (plan.raceEnd - leadTs[leadTs.length - 1]) * 0.45)) : plan.raceEnd;

	// Keypoints on the main timeline: start, each lead change, the end
	const keys = [plan.storyStart];
	for (const t of leadTs) if (t > keys[keys.length - 1] + 0.5 && t < mainEnd - 0.5) keys.push(t);
	keys.push(mainEnd);
	const gaps = keys.slice(1).map((k, i) => k - keys[i]);
	// Screen time per segment: compress long quiet stretches (square root), but
	// give every segment that ends in a lead change at least ~5 s and the run-in
	// to the finish at least ~8 s.
	const mins = gaps.map((_, i) => (i === gaps.length - 1 ? (variant === 'tease' ? 5 : 8) : 5));
	let dur = gaps.map((g) => Math.sqrt(Math.max(g, 0.01)));
	const scaleTo = (arr: number[]) => {
		const s = arr.reduce((a, b) => a + b, 0);
		return arr.map((x) => (x / s) * D);
	};
	dur = scaleTo(dur);
	for (let pass = 0; pass < 6; pass++) {
		const fixed = dur.map((d, i) => d < mins[i]);
		if (!fixed.some(Boolean)) break;
		const fixedSum = dur.reduce((a, d, i) => a + (fixed[i] ? mins[i] : 0), 0);
		const free = dur.reduce((a, d, i) => a + (fixed[i] ? 0 : d), 0);
		const room = Math.max(1, D - fixedSum);
		dur = dur.map((d, i) => (fixed[i] ? mins[i] : (d / Math.max(free, 1e-9)) * room));
	}
	dur = scaleTo(dur);
	const sKeys = [raceStart];
	dur.forEach((d) => sKeys.push(sKeys[sKeys.length - 1] + d));
	const raceEnd = sKeys[sKeys.length - 1];

	/** Short time -> main video time (piecewise linear between keypoints, eased at the ends of each segment) */
	const mainOf = (ts: number) => {
		if (ts <= raceStart) return plan.storyStart;
		if (ts >= raceEnd) return mainEnd;
		let i = 0;
		while (i < dur.length - 1 && ts > sKeys[i + 1]) i++;
		const u = (ts - sKeys[i]) / (sKeys[i + 1] - sKeys[i]);
		return keys[i] + u * (keys[i + 1] - keys[i]);
	};
	/** Main video time -> short time */
	const shortOf = (tm: number) => {
		if (tm <= keys[0]) return raceStart;
		if (tm >= keys[keys.length - 1]) return raceEnd;
		let i = 0;
		while (i < keys.length - 2 && tm > keys[i + 1]) i++;
		const u = (tm - keys[i]) / (keys[i + 1] - keys[i]);
		return sKeys[i] + u * (sKeys[i + 1] - sKeys[i]);
	};

	const finishStart = raceEnd;
	const outroStart = variant === 'tease' ? raceEnd : finishStart + SHORT.finishSec;
	const totalSec = outroStart + (variant === 'tease' ? SHORT.teaseOutroSec : SHORT.outroSec);

	// Scenery motion integrated on the SHORT clock, so the worlds move at a
	// watchable speed instead of strobing at the race's compressed rate.
	const steps = Math.ceil((raceEnd - raceStart + 1) * SAMPLE_HZ) + 2;
	const n = sb.race.racers.length;
	const flow = Array.from({length: n}, () => new Float64Array(steps));
	const ground = Array.from({length: n}, () => new Float64Array(steps));
	{
		let prev = plan.state(mainOf(raceStart));
		for (let k = 1; k < steps; k++) {
			const s = plan.state(mainOf(raceStart + k / SAMPLE_HZ));
			for (let i = 0; i < n; i++) {
				flow[i][k] = flow[i][k - 1] + Math.min(2.6, s.racers[i].flowSpeed) / SAMPLE_HZ;
				ground[i][k] = ground[i][k - 1] + Math.min(120, s.racers[i].groundSpeed) / SAMPLE_HZ;
			}
			prev = s;
		}
		void prev;
	}
	const tab = (arr: Float64Array, ts: number) => {
		const x = (ts - raceStart) * SAMPLE_HZ;
		if (x <= 0) return arr[0] + (x / SAMPLE_HZ) * 0.35;
		const i = Math.min(steps - 2, Math.floor(x));
		return arr[i] + (arr[i + 1] - arr[i]) * Math.min(1, x - i);
	};

	/** The race as it looks at short time ts (scenery on the short clock). */
	const state = (ts: number): RaceState => {
		const s = plan.state(Math.min(mainOf(ts), plan.raceEnd - 1e-6));
		const clamp = Math.min(ts, raceEnd);
		const atEnd = variant !== 'tease' && ts >= raceEnd ? plan.state(plan.raceEnd + 0.01) : null;
		const base = atEnd ?? s;
		return {...base, racers: base.racers.map((r, i) => ({...r, flow: tab(flow[i], clamp), ground: tab(ground[i], clamp), flowSpeed: Math.min(2.6, r.flowSpeed), groundSpeed: Math.min(120, r.groundSpeed)}))};
	};

	// Lead changes on the short clock
	const leads = plan.leadEvents.filter((e) => e.t <= mainEnd).map((e) => ({t: shortOf(e.t), racer: e.racer!}));

	// A handful of the long video's commentary lines, kept clear of the lead banners
	const captions: {start: number; end: number; text: string}[] = [];
	let cursor = raceStart + 0.8;
	// Each line is timed from the exact event it was written for (not the long video's
	// placement, which can push lines late); a line that cannot be shown within a
	// second of its moment is dropped, because a late line says the wrong thing.
	const intended = sb.race.captions
		.map((c) => {
			const t0 = c.event === 'start' ? plan.storyStart + 1 : plan.events.find((e) => e.id === c.event)?.t;
			return t0 === undefined ? null : {start: t0 + c.offsetSec, text: c.text};
		})
		.filter((c): c is {start: number; text: string} => c !== null && c.start >= plan.storyStart && c.start < mainEnd - 1)
		.sort((a, b) => a.start - b.start);
	for (const c of intended) {
		const want = shortOf(c.start);
		let start = Math.max(want, cursor);
		const len = readSec(c.text);
		for (const l of leads) if (start < l.t + SHORT.leadBannerSec + 0.2 && start + len > l.t - 0.2) start = l.t + SHORT.leadBannerSec + 0.2;
		if (start - want > 1.0) continue;
		// The race clock on screen must still match the line's moment (the Short's fast clock can run far past it)
		const realWant = plan.realTime(Math.max(plan.storyStart, c.start));
		const realShown = plan.realTime(mainOf(start));
		if (realShown > realWant * 1.35 + 30) continue;
		if (start + len > raceEnd - 0.4) continue;
		if (leads.some((l) => start < l.t + SHORT.leadBannerSec + 0.2 && start + len > l.t - 0.2)) continue;
		captions.push({start, end: start + len, text: c.text});
		cursor = start + len + 1.1;
	}

	// Checkpoint toasts: the leader passing a landmark, in the gaps between captions
	const busy = (a: number, b: number) => captions.some((c) => a < c.end + 0.3 && b > c.start - 0.3) || leads.some((l) => a < l.t + SHORT.leadBannerSec + 0.2 && b > l.t - 0.2);
	const toasts: {start: number; end: number; racer: number; name: string}[] = [];
	for (const e of plan.events.filter((x) => x.kind === 'pass' && x.t <= mainEnd)) {
		const ts = shortOf(e.t);
		if (ts < raceStart + 1 || ts > raceEnd - 1.6) continue;
		if (plan.state(e.t).leader !== e.racer) continue;
		const start = ts;
		const end = ts + 1.7;
		if (busy(start, end) || toasts.some((t) => start < t.end + 0.5)) continue;
		const name = sb.race.checkpoints.find((c) => e.text.endsWith(c.name))?.name ?? '';
		if (name) toasts.push({start, end, racer: e.racer!, name});
	}

	// Yardstick pop-ups on the Short's clock: every candidate from the race, re-spaced for a fast cut
	const candidates = popEvents(sb, plan, {from: plan.storyStart, to: mainEnd, gap: 0.01, busy: () => false, dur: 0});
	const pops: PopEvent[] = [];
	let pc = raceStart + 1.2;
	const popBusy = (a: number, b: number) => leads.some((l) => a < l.t + SHORT.leadBannerSec + 0.2 && b > l.t - 0.2);
	for (const e of candidates) {
		let t = Math.max(shortOf(e.t), pc);
		for (let k = 0; k < 8 && popBusy(t, t + 2.2); k++) t += 0.4;
		if (t - shortOf(e.t) > 2.5 || t + 2.2 > raceEnd - 0.3 || popBusy(t, t + 2.2)) continue;
		pops.push({...e, t});
		pc = t + 2.5;
	}

	// The hook shows the final lead change just after it happens (or late in the race if nobody overtakes)
	const hookAt = leads.length ? leads[leads.length - 1].t + 0.25 : raceStart + (raceEnd - raceStart) * 0.8;

	return {plan, variant, pops, hookSec, hookAt, raceStart, raceEnd, finishStart, outroStart, totalSec, mainOf, shortOf, state, leads, captions, toasts, mainEnd};
};

export type RaceShortPlan = ReturnType<typeof planRaceShort>;
