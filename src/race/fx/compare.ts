/**
 * Real-world yardsticks that racers "pass" as they go: sizes and distances
 * from an ant to the Sun, and speeds from walking to light. The race shows a
 * pop-up card each time a racer crosses one, so something new and concrete
 * happens on screen every few seconds. Every value is a real, rounded figure.
 */
import type {RacePlan} from '../plan';
import type {RaceStoryboard} from '../schema';

export type IconId =
	| 'ant' | 'coin' | 'phone' | 'cat' | 'person' | 'giraffe' | 'bus' | 'whale' | 'jet' | 'pitch'
	| 'tower' | 'skyscraper' | 'mountain' | 'cruise' | 'balloon' | 'edge' | 'station' | 'gps'
	| 'geo' | 'earth' | 'moon' | 'l1' | 'venus' | 'mars' | 'sun' | 'jupiter'
	| 'walker' | 'cheetah' | 'car' | 'train' | 'sound' | 'bullet' | 'rocket' | 'light'
	| 'flag' | 'double' | 'gap' | 'wall' | 'globe' | 'mercury';

export type Yardstick = {value: number; label: string; icon: IconId; note: string};

/** Lengths and distances in metres */
export const DISTANCES: Yardstick[] = ([
	{value: 0.005, label: 'An ant', icon: 'ant', note: '5 mm'},
	{value: 0.024, label: 'A coin', icon: 'coin', note: '2.4 cm'},
	{value: 0.15, label: 'A phone', icon: 'phone', note: '15 cm'},
	{value: 0.46, label: 'A cat', icon: 'cat', note: '46 cm'},
	{value: 1.75, label: 'A person', icon: 'person', note: '1.75 m'},
	{value: 5.5, label: 'A giraffe', icon: 'giraffe', note: '5.5 m'},
	{value: 12, label: 'A school bus', icon: 'bus', note: '12 m'},
	{value: 30, label: 'A blue whale', icon: 'whale', note: '30 m'},
	{value: 70, label: 'A jumbo jet', icon: 'jet', note: '70 m'},
	{value: 105, label: 'A football pitch', icon: 'pitch', note: '105 m'},
	{value: 330, label: 'The Eiffel Tower', icon: 'tower', note: '330 m'},
	{value: 828, label: 'The tallest building', icon: 'skyscraper', note: '828 m'},
	{value: 8849, label: 'Mount Everest', icon: 'mountain', note: '8,849 m'},
	{value: 11_000, label: 'Cruising airliners', icon: 'cruise', note: '11 km up'},
	{value: 39_000, label: 'The highest balloon jump', icon: 'balloon', note: '39 km'},
	{value: 100_000, label: 'The edge of space', icon: 'edge', note: '100 km'},
	{value: 408_000, label: 'The space station', icon: 'station', note: '408 km'},
	{value: 2_000_000, label: 'Low Earth orbit ends', icon: 'edge', note: '2,000 km'},
	{value: 5_570_000, label: 'London to New York', icon: 'jet', note: '5,570 km'},
	{value: 12_742_000, label: "Earth's whole width", icon: 'earth', note: '12,742 km'},
	{value: 20_200_000, label: 'GPS satellites', icon: 'gps', note: '20,200 km'},
	{value: 21_196_000, label: 'The Great Wall, end to end', icon: 'wall', note: '21,196 km'},
	{value: 35_786_000, label: 'Geostationary orbit', icon: 'geo', note: '35,786 km'},
	{value: 40_075_000, label: 'Once around the equator', icon: 'globe', note: '40,075 km'},
	{value: 100_000_000, label: 'A quarter of the way to the Moon', icon: 'moon', note: '100,000 km'},
	{value: 384_400_000, label: 'The Moon', icon: 'moon', note: '384,400 km'},
	{value: 1_500_000_000, label: 'The L1 point', icon: 'l1', note: '1.5 million km'},
	{value: 10_000_000_000, label: '26 trips to the Moon', icon: 'moon', note: '10 million km'},
	{value: 77_000_000_000, label: 'Mercury at its closest', icon: 'mercury', note: '77 million km'},
	{value: 38_000_000_000, label: 'Venus at its closest', icon: 'venus', note: '38 million km'},
	{value: 54_600_000_000, label: 'Mars at its closest', icon: 'mars', note: '54.6 million km'},
	{value: 149_600_000_000, label: 'The Sun', icon: 'sun', note: '150 million km'},
	{value: 628_000_000_000, label: 'Jupiter at its closest', icon: 'jupiter', note: '628 million km'},
] as Yardstick[]).sort((a, b) => a.value - b.value);

/** Speeds in m/s */
export const SPEEDS: Yardstick[] = [
	{value: 1.4, label: 'Walking', icon: 'walker', note: '5 km/h'},
	{value: 12.4, label: 'The fastest sprinter', icon: 'walker', note: '44.7 km/h'},
	{value: 31, label: 'A cheetah', icon: 'cheetah', note: '112 km/h'},
	{value: 103, label: 'A racing car', icon: 'car', note: '372 km/h'},
	{value: 167, label: 'The fastest train', icon: 'train', note: '603 km/h'},
	{value: 250, label: 'An airliner', icon: 'jet', note: '900 km/h'},
	{value: 343, label: 'The speed of sound', icon: 'sound', note: '1,235 km/h'},
	{value: 900, label: 'A rifle bullet', icon: 'bullet', note: '3,240 km/h'},
	{value: 7_660, label: 'The space station', icon: 'station', note: '27,600 km/h'},
	{value: 11_186, label: 'Escape velocity', icon: 'rocket', note: '40,270 km/h'},
	{value: 192_000, label: 'The fastest probe ever', icon: 'rocket', note: '692,000 km/h'},
	{value: 3_000_000, label: '1% of light speed', icon: 'light', note: '10.8 million km/h'},
];

const bigX = (v: number) => (v >= 1e9 ? `${v / 1e9} BILLION×` : v >= 1e6 ? `${v / 1e6} MILLION×` : v >= 1e3 ? `${v / 1e3} THOUSAND×` : `${v}×`);

export type PopEvent = {t: number; racer: number; kind: 'distance' | 'speed' | 'progress' | 'double' | 'gap'; y: Yardstick; priority?: number};

/**
 * Pop-up schedule for a race: whenever a racer crosses a yardstick (in
 * distance, or in speed for accelerating racers), on the video timeline.
 * Cards are spread out (at least `gap` seconds apart overall), avoid the
 * given busy windows, and favour the leader and lead changes.
 */
export const popEvents = (sb: RaceStoryboard, plan: RacePlan, o: {from: number; to: number; gap: number; busy: (a: number, b: number) => boolean; dur: number}) => {
	const r = sb.race;
	const all: PopEvent[] = [];
	r.racers.forEach((rc, i) => {
		const x0 = plan.state(plan.storyStart).racers[i].x;
		for (const y of DISTANCES) {
			if (y.value <= x0 * 1.05 || y.value >= plan.finishX * 0.98) continue;
			const T = binary((T) => plan.state(videoAt(plan, T)).racers[i].x >= y.value, plan.Tf);
			if (T === null) continue;
			all.push({t: videoAt(plan, T), racer: i, kind: 'distance', y});
		}
		if (rc.law.type === 'accel' || rc.law.type === 'double' || rc.law.type === 'power') {
			for (const y of SPEEDS) {
				const T = binary((T) => plan.state(videoAt(plan, T)).racers[i].v >= y.value, plan.Tf);
				if (T === null || T < plan.Tf * 1e-6) continue;
				all.push({t: videoAt(plan, T), racer: i, kind: 'speed', y});
			}
		}
	});
	// Progress flags: 10%, 25%, halfway, 75%, 90% of the way
	r.racers.forEach((rc, i) => {
		for (const [f, label] of [[0.1, '10% of the way'], [0.25, 'A quarter of the way'], [0.5, 'HALFWAY THERE'], [0.75, 'Three quarters there'], [0.9, '90% of the way']] as [number, string][]) {
			const T = binary((T) => plan.state(videoAt(plan, T)).racers[i].x >= f * plan.finishX, plan.Tf);
			if (T === null) continue;
			all.push({t: videoAt(plan, T), racer: i, kind: 'progress', y: {value: f, label, icon: 'flag', note: `${Math.round(f * 100)}% to ${r.finish.name}`}, priority: f === 0.5 ? 2 : 1});
		}
		// Doubling counters for doubling racers
		if (rc.law.type === 'double') {
			const p = typeof rc.law.param === 'number' ? rc.law.param : NaN;
			if (Number.isFinite(p) && p > 0) {
				for (let k = 10; k <= 60; k += 5) {
					const T = k * p;
					if (T >= plan.Tf) break;
					const t = videoAt(plan, T);
					const times = 2 ** k;
					all.push({t, racer: i, kind: 'double', y: {value: k, label: `Doubled ${k} times`, icon: 'double', note: `${times >= 1e9 ? `${(times / 1e9).toPrecision(3)} billion` : times >= 1e6 ? `${(times / 1e6).toPrecision(3)} million` : times.toLocaleString('en-US')}× its starting size`}});
				}
			}
		}
	});
	// Gap swings: the leader's lead crossing 10×, 100×, 1,000×... (up or down)
	{
		let prevK = NaN;
		for (let t = plan.storyStart + 1; t < plan.raceEnd; t += 0.5) {
			const st = plan.state(t);
			const xs = st.racers.map((q) => q.x).sort((a, b) => b - a);
			const k = Math.floor(Math.log10(Math.max(1, xs[0] / Math.max(1e-12, xs[1]))));
			if (Number.isFinite(prevK) && k !== prevK && k >= 1) {
				const up = k > prevK;
				all.push({t, racer: st.leader, kind: 'gap', y: {value: k, label: up ? `${bigX(10 ** k)} AHEAD` : `Lead cut to ${bigX(10 ** k)}`, icon: 'gap', note: up ? 'and pulling away' : 'the chaser is closing in'}, priority: up ? 1 : 2});
			}
			prevK = k;
		}
	}
	all.sort((a, b) => a.t - b.t);
	// Queue cards that land together (up to 5 s late, still true then), skipping busy moments
	const out: PopEvent[] = [];
	let cursor = o.from;
	for (const e of all) {
		let t = Math.max(e.t, cursor);
		for (let k = 0; k < 20 && o.busy(t, t + o.dur); k++) t += 0.5;
		if (t - e.t > 5 || t + o.dur > o.to || o.busy(t, t + o.dur)) continue;
		out.push({...e, t});
		cursor = t + o.gap;
	}
	return out;
};

/** Video time at which the race clock shows real time T (story section). */
const videoAt = (plan: RacePlan, T: number) => {
	let lo = plan.storyStart;
	let hi = plan.raceEnd;
	for (let k = 0; k < 50; k++) {
		const mid = (lo + hi) / 2;
		if (plan.realTime(mid) >= T) hi = mid;
		else lo = mid;
	}
	return hi;
};

/** Earliest real time in (0, Tmax] where pred becomes true (monotone), or null. */
const binary = (pred: (T: number) => boolean, Tmax: number): number | null => {
	if (!pred(Tmax)) return null;
	let lo = 0;
	let hi = Tmax;
	if (pred(lo)) return null;
	for (let k = 0; k < 60; k++) {
		const mid = (lo + hi) / 2;
		if (pred(mid)) hi = mid;
		else lo = mid;
	}
	return hi;
};
