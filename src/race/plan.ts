/**
 * Simulates a race exactly. Every racer's distance comes from its real
 * physics law in REAL time; the video maps real time onto screen time on a
 * tuned exponential scale, so early action and late action both get screen
 * time. Lead changes, checkpoint passes and the winner are all computed here.
 */
import type {Race, RaceStoryboard} from './schema';
import type {World} from '../journey/schema';
import {BET_SEC, END_CARD_SEC, HOOK_SEC, OUTRO_BET_SEC, RC_SEC, STING_SEC, TWIST_EVERY, TWIST_SEC, ANSWER_FROM, C, type TimedCaption} from '../journey/plan';

const SAMPLE_HZ = 60;
type Law = Race['racers'][number]['law'];
const num = (v: number | string | undefined, d: number) => (typeof v === 'number' && Number.isFinite(v) ? v : d);

/** Distance (m) after real time T (s) under a law. */
export const lawPos = (law: Law, T: number): number => {
	const p = num(law.param, 1);
	const start = num(law.start, 1);
	const t = Math.max(0, T);
	switch (law.type) {
		case 'accel': {
			// Constant proper acceleration, coordinate time: x = c²/a (√(1+(at/c)²) − 1)
			const q = (p * t) / C;
			const x = q < 1e-4 ? 0.5 * p * t * t : ((C * C) / p) * (Math.sqrt(1 + q * q) - 1);
			return start + x;
		}
		case 'double':
			return start * Math.pow(2, t / p);
		case 'speed':
			return start + p * t;
		case 'power':
			return start * Math.pow(1 + t / p, law.exponent ?? 2);
	}
};

/** Real time at which a law reaches distance X. */
export const lawTimeTo = (law: Law, X: number): number => {
	if (lawPos(law, 0) >= X) return 0;
	let hi = 1;
	while (lawPos(law, hi) < X && hi < 1e30) hi *= 2;
	let lo = 0;
	for (let i = 0; i < 200; i++) {
		const mid = (lo + hi) / 2;
		if (lawPos(law, mid) >= X) hi = mid;
		else lo = mid;
	}
	return hi;
};

export type RaceEvent = {id: string; t: number; kind: 'start' | 'lead' | 'pass' | 'finish'; text: string; racer?: number};

export type RacerState = {
	x: number;
	v: number;
	world: World;
	prevWorld: World;
	worldMix: number;
	flow: number;
	flowSpeed: number;
	ground: number;
	groundSpeed: number;
	rank: number;
	/** position on the route ladder: 0 = start, k = checkpoint k, n+1 = finish */
	ladder: number;
	finished: boolean;
	segment: number;
};

export type RaceState = {
	t: number;
	phase: 'hook' | 'bet' | 'sting' | 'story' | 'outro' | 'endCard';
	/** Real elapsed race time (s) */
	T: number;
	racers: RacerState[];
	leader: number;
};

const readSec = (text: string) => Math.min(4.6, Math.max(2.4, 0.9 + text.trim().split(/\s+/).length / 3));

export const planRace = (sb: RaceStoryboard) => {
	const r = sb.race;
	const n = r.racers.length;
	const finishX = num(r.finish.value, 1);
	const cps = r.checkpoints.map((c) => ({...c, x: num(c.value, NaN)}));
	const target = sb.targetSec ?? 540;
	const stingStart = HOOK_SEC + BET_SEC;
	const storyStart = stingStart + STING_SEC;
	const raceSec = Math.max(180, target - storyStart - OUTRO_BET_SEC - END_CARD_SEC);
	const raceEnd = storyStart + raceSec;
	const endCardStart = raceEnd + OUTRO_BET_SEC;
	const totalSec = endCardStart + END_CARD_SEC;
	const answerStart = raceEnd + ANSWER_FROM;

	// Who wins, in real time
	const finishTimes = r.racers.map((rc) => lawTimeTo(rc.law, finishX));
	const winner = finishTimes.indexOf(Math.min(...finishTimes));
	const Tf = finishTimes[winner];
	const pos = (i: number, T: number) => Math.min(lawPos(r.racers[i].law, T), i === winner ? finishX : Infinity);

	// Real-time events: lead changes and checkpoint passes
	const leaderAt = (T: number) => {
		let best = 0;
		for (let i = 1; i < n; i++) if (pos(i, T) > pos(best, T)) best = i;
		return best;
	};
	const realEvents: {T: number; kind: RaceEvent['kind']; racer?: number; from?: number; cp?: number}[] = [];
	{
		// scan in log time for lead changes
		const steps = 4000;
		const T0 = Tf * 1e-9;
		let prev = leaderAt(T0);
		for (let k = 1; k <= steps; k++) {
			const T = T0 * Math.pow(Tf / T0, k / steps);
			const l = leaderAt(T);
			if (l !== prev) {
				let lo = T0 * Math.pow(Tf / T0, (k - 1) / steps);
				let hi = T;
				for (let i = 0; i < 80; i++) {
					const mid = (lo + hi) / 2;
					if (leaderAt(mid) === l) hi = mid;
					else lo = mid;
				}
				realEvents.push({T: hi, kind: 'lead', racer: l, from: prev});
				prev = l;
			}
		}
		r.racers.forEach((rc, i) => {
			cps.forEach((c, ci) => {
				const T = lawTimeTo(rc.law, c.x);
				if (T > 0 && T < Tf) realEvents.push({T, kind: 'pass', racer: i, cp: ci});
			});
		});
	}

	// Map real time to screen time: T(u) = Tf (e^{αu} − 1)/(e^α − 1); choose α so events spread out
	const Tof = (u: number, a: number) => (a < 0.02 ? Tf * u : (Tf * (Math.exp(a * u) - 1)) / (Math.exp(a) - 1));
	const uOf = (T: number, a: number) => (a < 0.02 ? T / Tf : Math.log(1 + (T / Tf) * (Math.exp(a) - 1)) / a);
	let alpha = 0.01;
	let bestScore = -Infinity;
	for (let k = 0; k <= 60; k++) {
		const a = 0.01 + k * 0.5;
		const us = [0, ...realEvents.filter((e) => e.kind === 'lead' || (e.kind === 'pass' && e.racer === leaderAt(e.T))).map((e) => uOf(e.T, a)), 1].sort((x, y) => x - y);
		let minGap = Infinity;
		for (let i = 1; i < us.length; i++) minGap = Math.min(minGap, us[i] - us[i - 1]);
		// prefer spread-out events, then lead changes away from the very end
		const leads = realEvents.filter((e) => e.kind === 'lead').map((e) => uOf(e.T, a));
		const leadBonus = leads.length ? -Math.abs(leads[leads.length - 1] - 0.55) * 0.05 : 0;
		const score = minGap + leadBonus;
		if (score > bestScore) {
			bestScore = score;
			alpha = a;
		}
	}
	const realTime = (t: number) => {
		const u = Math.min(1, Math.max(0, (t - storyStart) / raceSec));
		return Tof(u, alpha);
	};
	const videoTime = (T: number) => storyStart + uOf(Math.min(T, Tf), alpha) * raceSec;

	// Events on the video timeline, with ids for the writer
	const evs: RaceEvent[] = [{id: 'start', t: storyStart, kind: 'start', text: 'The race starts'}];
	realEvents
		.sort((a, b) => a.T - b.T)
		.forEach((e) => {
			const t = videoTime(e.T);
			if (e.kind === 'lead') evs.push({id: '', t, kind: 'lead', racer: e.racer, text: `${r.racers[e.racer!].name} overtakes ${r.racers[e.from!].name} and takes the lead`});
			else evs.push({id: '', t, kind: 'pass', racer: e.racer, text: `${r.racers[e.racer!].name} passes ${cps[e.cp!].name}`});
		});
	evs.push({id: '', t: raceEnd, kind: 'finish', racer: winner, text: `${r.racers[winner].name} reaches ${r.finish.name} and wins`});
	evs.forEach((e, i) => {
		if (e.kind !== 'start') e.id = `E${i}`;
	});
	const eventTime = (id: string) => evs.find((e) => e.id === id)?.t;

	// Per-racer motion tables (pure functions of time for parallel rendering)
	const steps = Math.ceil((totalSec - storyStart) * SAMPLE_HZ) + 2;
	const tables = r.racers.map((_, i) => {
		const ground = new Float64Array(steps);
		const flow = new Float64Array(steps);
		const gs = new Float64Array(steps);
		const fs = new Float64Array(steps);
		let prevX = pos(i, realTime(storyStart));
		for (let k = 0; k < steps; k++) {
			const t = storyStart + k / SAMPLE_HZ;
			const x = pos(i, realTime(t));
			const xn = pos(i, realTime(t + 1 / SAMPLE_HZ));
			const T1 = realTime(t);
			const T2 = realTime(t + 1 / SAMPLE_HZ);
			const vReal = T2 > T1 ? (xn - x) / (T2 - T1) : 0;
			const logRate = x > 0 && xn > 0 ? Math.log(xn / x) * SAMPLE_HZ : 0;
			gs[k] = Math.min(Math.max(vReal, 0), 230);
			fs[k] = 0.35 + 3.2 * Math.min(1, Math.max(0, logRate) / 0.35);
			if (k > 0) {
				ground[k] = ground[k - 1] + gs[k] / SAMPLE_HZ;
				flow[k] = flow[k - 1] + fs[k] / SAMPLE_HZ;
			}
			prevX = x;
		}
		void prevX;
		return {ground, flow, gs, fs};
	});
	const tab = (arr: Float64Array, t: number) => {
		const x = (t - storyStart) * SAMPLE_HZ;
		if (x <= 0) return arr[0] + x / SAMPLE_HZ;
		const i = Math.min(steps - 2, Math.floor(x));
		return arr[i] + (arr[i + 1] - arr[i]) * Math.min(1, x - i);
	};
	// When each racer crosses each checkpoint (video time), for world changes
	const crossT = r.racers.map((rc, i) => cps.map((c) => (lawTimeTo(rc.law, c.x) < Tf || i === winner ? videoTime(lawTimeTo(rc.law, c.x)) : Infinity)));

	// The hook flash-forwards to the last lead change (or 70% of the race)
	const leadEvents = evs.filter((e) => e.kind === 'lead');
	const hookAt = leadEvents.length ? leadEvents[leadEvents.length - 1].t : storyStart + raceSec * 0.7;
	const storyTime = (t: number) => (t < HOOK_SEC ? Math.max(storyStart, hookAt - 4.6 + t * 0.9) : Math.max(storyStart, Math.min(t, raceEnd)));

	const state = (t: number): RaceState => {
		const phase: RaceState['phase'] = t < HOOK_SEC ? 'hook' : t < stingStart ? 'bet' : t < storyStart ? 'sting' : t < raceEnd ? 'story' : t < endCardStart ? 'outro' : 'endCard';
		const tt = storyTime(t);
		const T = realTime(tt);
		const racers: RacerState[] = r.racers.map((_, i) => {
			const x = pos(i, T);
			const seg = cps.findIndex((c) => c.x > x);
			const segment = seg < 0 ? cps.length : seg;
			const world = (cps[Math.min(cps.length - 1, segment)]?.world ?? r.startWorld) as World;
			const prevWorld = (segment === 0 ? r.startWorld : cps[segment - 1].world) as World;
			const since = segment === 0 ? tt - storyStart : tt - crossT[i][segment - 1];
			const worldMix = prevWorld === world ? 1 : Math.min(1, Math.max(0, since / 2.6));
			const lo = segment === 0 ? num(r.racers[i].law.start, 1) : cps[segment - 1].x;
			const hi = segment < cps.length ? cps[segment].x : finishX;
			const frac = Math.min(1, Math.max(0, Math.log(Math.max(x, 1e-9) / Math.max(lo, 1e-9)) / Math.log(Math.max(hi, 1e-9) / Math.max(lo, 1e-9))));
			const T2 = realTime(tt + 0.05);
			const v = T2 > T ? (pos(i, T2) - x) / (T2 - T) : 0;
			return {
				x,
				v,
				world,
				prevWorld,
				worldMix,
				flow: tab(tables[i].flow, tt),
				flowSpeed: tab(tables[i].fs, tt),
				ground: tab(tables[i].ground, tt),
				groundSpeed: tab(tables[i].gs, tt),
				rank: 0,
				ladder: segment + (Number.isFinite(frac) ? frac : 0),
				finished: i === winner && x >= finishX,
				segment,
			};
		});
		const order = racers.map((rs, i) => ({x: rs.x, i})).sort((a, b) => b.x - a.x);
		order.forEach((o, k) => (racers[o.i].rank = k + 1));
		return {t, phase, T, racers, leader: order[0].i};
	};

	// Reality Checks and Big Pictures, then captions around them
	const twistCount = Math.max(0, Math.floor((raceSec - 20) / TWIST_EVERY));
	const twists: {start: number; end: number; text: string; index: number}[] = [];
	for (let k = 1; k <= twistCount; k++) {
		let start = storyStart + k * TWIST_EVERY;
		// keep clear of lead changes
		for (const e of leadEvents) if (Math.abs(e.t - start) < 8) start = e.t + 8;
		start = Math.min(raceEnd - TWIST_SEC - 3, start);
		twists.push({start, end: start + TWIST_SEC, text: r.twists[k - 1] ?? '', index: k});
	}
	const inTwist = (a: number, b: number) => twists.find((w) => a < w.end + 0.5 && b > w.start - 0.5);
	const realityChecks: {start: number; end: number; text: string; tag: string}[] = [];
	r.realityChecks
		.map((rc) => ({...rc, at: (eventTime(rc.event) ?? storyStart) + rc.offsetSec}))
		.sort((a, b) => a.at - b.at)
		.forEach((rc) => {
			const prev = realityChecks[realityChecks.length - 1];
			let start = Math.max(rc.at, storyStart + 4, prev ? prev.end + 25 : 0);
			for (let w = inTwist(start, start + RC_SEC); w; w = inTwist(start, start + RC_SEC)) start = w.end + 3;
			if (start + RC_SEC > raceEnd) return;
			realityChecks.push({start, end: start + RC_SEC, text: rc.text, tag: rc.tag && /^hypothetically,/i.test(rc.tag.trim()) ? rc.tag.trim() : "Hypothetically, you're fine."});
		});
	const blocked = (a: number, b: number) => realityChecks.find((w) => a < w.end + 0.4 && b > w.start - 0.4) ?? inTwist(a, b) ?? leadEvents.find((e) => a < e.t + 3.2 && b > e.t - 0.2);

	const raw: TimedCaption[] = [{start: 0.8, end: HOOK_SEC - 0.4, text: r.hookLine, kind: 'hook'}];
	r.captions.forEach((c) => {
		const t0 = c.event === 'start' ? storyStart + 1 : eventTime(c.event);
		if (t0 !== undefined) raw.push({start: t0 + c.offsetSec, end: 0, text: c.text, kind: 'line'});
	});
	r.endingCaptions.forEach((text, k) => raw.push({start: raceEnd + 3 + k * 4.8, end: 0, text, kind: 'line'}));
	const placed: TimedCaption[] = [raw[0]];
	let cursor = storyStart + 0.5;
	for (const c of raw.filter((x) => x.kind === 'line').sort((a, b) => a.start - b.start)) {
		let start = Math.max(c.start, cursor);
		for (let w = blocked(start, start + readSec(c.text)); w; w = blocked(start, start + readSec(c.text))) start = ('end' in w ? w.end : w.t + 3.2) + 0.5;
		const end = start + readSec(c.text);
		if (end > answerStart - 0.6) continue;
		// A line written for a moment must not appear long after it: drop it if it would
		// show more than 6 s late, or once the race clock has run well past its moment
		if (c.start >= storyStart && (start - c.start > 6 || realTime(start) > realTime(c.start) * 1.35 + 30)) continue;
		placed.push({...c, start, end});
		cursor = end + 0.45;
	}

	const chapters = [
		{t: 0, title: 'Place your bet'},
		...evs.filter((e) => e.kind === 'lead' || (e.kind === 'pass' && e.racer === winner)).map((e) => ({t: e.t, title: e.kind === 'lead' ? `${r.racers[e.racer!].name} takes the lead` : `${r.racers[e.racer!].name}: ${cps.find((c) => e.text.endsWith(c.name))?.name ?? ''}`})),
		{t: raceEnd, title: 'The finish'},
	];

	return {
		totalSec,
		storyStart,
		stingStart,
		raceEnd,
		raceSec,
		endCardStart,
		answerStart,
		winner,
		finishTimes,
		Tf,
		alpha,
		events: evs,
		leadEvents,
		realityChecks,
		twists,
		captions: placed,
		chapters,
		state,
		realTime,
		storyTime,
		hasBet: true,
		crossT,
		cps,
		finishX,
	};
};

export type RacePlan = ReturnType<typeof planRace>;
