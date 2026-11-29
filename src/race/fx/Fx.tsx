/**
 * The race's energy layer: yardstick pop-up cards, the tug-of-war gap meter,
 * the "OVERTAKE IN ..." countdown, the finish target growing in space at its
 * real angular size, and the camera punch on lead changes.
 */
import React from 'react';
import {AuditText} from '../../engine/core/Text';
import {EASE, ramp} from '../../engine/core/motion';
import {formatDuration} from '../../journey/format';
import {HX, JFONTS} from '../../journey/fonts';
import type {RacePlan, RaceState} from '../plan';
import type {PopEvent} from './compare';
import {YardIcon} from './Icons';

const SHADOW = '0 2px 4px rgba(0,0,0,0.9), 0 0 18px rgba(0,0,0,0.6)';
export const POP_SEC = 2.6;

/** A yardstick card popping up inside a racer's lane. */
export const PopCard: React.FC<{e: PopEvent; t: number; name: string; color: string; scale?: number; maxWidth?: number}> = ({e, t, name, color, scale = 1, maxWidth = 640}) => {
	const u = t - e.t;
	if (u < 0 || u > POP_SEC) return null;
	const inn = ramp(u, 0, 0.22, EASE.out);
	const out = ramp(u, POP_SEC - 0.3, POP_SEC, EASE.in);
	const pop = 0.6 + 0.4 * inn + 0.12 * Math.sin(Math.min(1, u / 0.35) * Math.PI);
	// Fit the label on one line inside the card
	const label = e.y.label.toUpperCase();
	const textW = maxWidth - 92 * scale - 60 * scale;
	const labelSize = Math.min(40 * scale, textW / Math.max(6, label.length * 0.6));
	const verb = e.kind === 'speed' ? 'Now faster than' : e.kind === 'distance' ? 'Just passed' : e.kind === 'progress' ? 'Milestone' : e.kind === 'double' ? 'Counting' : 'The gap';
	return (
		<div style={{display: 'flex', alignItems: 'center', gap: 16 * scale, opacity: inn * (1 - out), transform: `scale(${(pop * scale).toFixed(4)}) rotate(${(-3 + 3 * inn).toFixed(2)}deg)`, transformOrigin: 'center', background: 'rgba(6,8,14,0.9)', border: `${4 * scale}px solid ${color}`, borderRadius: 16 * scale, padding: `${8 * scale}px ${20 * scale}px ${8 * scale}px ${10 * scale}px`, boxShadow: `0 0 30px ${color}66`, maxWidth, boxSizing: 'border-box'}}>
			<div style={{transform: `scale(${(0.8 + 0.2 * inn).toFixed(3)})`}}>
				<YardIcon id={e.y.icon} size={92 * scale} />
			</div>
			<div>
				<AuditText kind="pop-verb" color={color} style={{fontFamily: JFONTS.brand, fontWeight: 700, fontSize: Math.min(20 * scale, textW / Math.max(10, (name.length + 18) * 0.75)), letterSpacing: '0.16em', color, textShadow: SHADOW, whiteSpace: 'nowrap'}}>
					{`${name} · ${verb}`}
				</AuditText>
				<AuditText kind="pop-label" color="#ffffff" style={{fontFamily: JFONTS.brand, fontWeight: 700, fontSize: labelSize, color: '#ffffff', lineHeight: 1.05, textShadow: SHADOW, whiteSpace: 'nowrap'}}>
					{label}
				</AuditText>
				<AuditText kind="pop-note" color={HX.goldLight} style={{fontFamily: JFONTS.mono, fontSize: 22 * scale, color: HX.goldLight, textShadow: SHADOW, whiteSpace: 'nowrap'}}>
					{e.y.note}
				</AuditText>
			</div>
		</div>
	);
};

/** Tug-of-war: how far ahead the leader is, on a log scale, swinging live. */
export const GapMeter: React.FC<{s: RaceState; names: string[]; colors: string[]; width: number; opacity: number}> = ({s, names, colors, width, opacity}) => {
	const order = s.racers.map((r, i) => ({i, x: r.x})).sort((a, b) => b.x - a.x);
	const a = order[0];
	const b = order[1];
	const ratio = a.x / Math.max(1e-12, b.x);
	// 1x = dead even (middle), 1000x+ = all the way to the leader's side
	const k = Math.min(1, Math.log10(Math.max(1, ratio)) / 3);
	const leftIsA = a.i < b.i;
	// the leader's colour fills the leader's share of the bar
	const pos = 0.5 + (leftIsA ? 1 : -1) * 0.5 * k;
	const [L, R] = leftIsA ? [a, b] : [b, a];
	const big = (v: number) => (v >= 1e9 ? `${(v / 1e9).toPrecision(2)} BILLION×` : v >= 1e6 ? `${(v / 1e6).toPrecision(2)} MILLION×` : v >= 1e3 ? `${Math.round(v / 1e3)} THOUSAND×` : `${v < 10 ? v.toFixed(v < 2 ? 2 : 1) : Math.round(v)}×`);
	const txt = ratio < 1.05 ? 'NECK AND NECK' : `${names[a.i]} ${big(ratio)} AHEAD`;
	return (
		<div style={{position: 'relative', width, height: 40, opacity}}>
			<div style={{position: 'absolute', left: 0, top: 14, width, height: 12, borderRadius: 6, overflow: 'hidden', display: 'flex'}}>
				<div style={{width: `${(pos * 100).toFixed(2)}%`, background: colors[L.i]}} />
				<div style={{flex: 1, background: colors[R.i]}} />
			</div>
			<div style={{position: 'absolute', left: width * pos - 13, top: 7, width: 26, height: 26, borderRadius: 13, background: '#ffffff', border: `4px solid ${HX.ink}`}} />
			<AuditText kind="gap-text" color="#ffffff" style={{position: 'absolute', right: width + 18, top: 6, textAlign: 'right', fontFamily: JFONTS.brand, fontWeight: 700, fontSize: 19, letterSpacing: '0.12em', color: '#ffffff', textShadow: SHADOW, whiteSpace: 'nowrap'}}>
				{txt}
			</AuditText>
		</div>
	);
};

/** Next overtake by racer i, if it comes within `lookahead` seconds of video time. */
export const nextOvertake = (plan: RacePlan, i: number, t: number, lookahead = 28) => {
	const e = plan.leadEvents.find((x) => x.racer === i && x.t > t);
	if (!e || e.t - t > lookahead) return null;
	return {t: e.t, realLeft: Math.max(0, plan.realTime(e.t) - plan.realTime(t))};
};

/** Pulsing countdown chip: "OVERTAKE IN 4 min 12 s" on the race clock. */
export const OvertakeChip: React.FC<{t: number; left: number; color: string; scale?: number}> = ({t, left, color, scale = 1}) => {
	const pulse = 0.5 + 0.5 * Math.sin(t * 9);
	return (
		<div style={{background: color, borderRadius: 10 * scale, padding: `${5 * scale}px ${14 * scale}px`, boxShadow: `0 0 ${(14 + 20 * pulse).toFixed(1)}px ${color}`, transform: `scale(${(1 + 0.04 * pulse).toFixed(4)})`}}>
			<AuditText kind="overtake-chip" color={HX.ink} style={{fontFamily: JFONTS.brand, fontWeight: 700, fontSize: 24 * scale, letterSpacing: '0.12em', color: HX.ink, whiteSpace: 'nowrap'}}>
				{left < 0.5 ? 'OVERTAKING!' : `Overtake in ${formatDuration(left)}`}
			</AuditText>
		</div>
	);
};

/** Bodies with a known radius (m), for drawing the target at its real angular size. */
const BODIES: {re: RegExp; r: number; light: string; dark: string; glow: string}[] = [
	{re: /sun/i, r: 696_000_000, light: '#fff3c4', dark: '#ff9a2e', glow: 'rgba(255,170,60,0.55)'},
	{re: /moon/i, r: 1_737_400, light: '#eeeae0', dark: '#77736b', glow: 'rgba(220,220,230,0.25)'},
	{re: /mars/i, r: 3_389_500, light: '#f0a070', dark: '#8a3a1a', glow: 'rgba(240,120,70,0.3)'},
	{re: /venus/i, r: 6_051_800, light: '#fff0c8', dark: '#c9984a', glow: 'rgba(255,230,160,0.3)'},
	{re: /jupiter/i, r: 69_911_000, light: '#f2dcc0', dark: '#9a6a40', glow: 'rgba(240,200,150,0.3)'},
];

/**
 * The finish target drawn at its true angular size from the racer's position
 * (a 50° wide view), growing as the racer closes in: real progress you can see.
 */
export const TargetBody: React.FC<{finishName: string; finishX: number; x: number; w: number; h: number; t: number}> = ({finishName, finishX, x, w, h, t}) => {
	const b = BODIES.find((q) => q.re.test(finishName));
	if (!b) return null;
	const d = Math.max(b.r * 1.05, finishX - x + b.r);
	const ang = 2 * Math.atan(b.r / d) * (180 / Math.PI);
	const pxPerDeg = w / 50;
	const dia = Math.max(6, ang * pxPerDeg);
	if (dia > w * 4) return null;
	const cx = w * 0.78;
	const cy = h * 0.42;
	const glow = dia * (b.r > 1e8 ? 2.6 : 1.5);
	return (
		<svg width={w} height={h} style={{position: 'absolute', inset: 0}}>
			<defs>
				<radialGradient id={`tb-${finishName.length}`} cx="38%" cy="36%" r="70%">
					<stop offset="0" stopColor={b.light} />
					<stop offset="1" stopColor={b.dark} />
				</radialGradient>
				<radialGradient id={`tg-${finishName.length}`}>
					<stop offset="0" stopColor={b.glow} />
					<stop offset="1" stopColor="rgba(0,0,0,0)" />
				</radialGradient>
			</defs>
			<circle cx={cx} cy={cy} r={glow / 2 + 6 * Math.sin(t * 2)} fill={`url(#tg-${finishName.length})`} />
			<circle cx={cx} cy={cy} r={dia / 2} fill={`url(#tb-${finishName.length})`} />
		</svg>
	);
};

/** Camera punch-in and shake around each lead change. */
export const punch = (plan: RacePlan, t: number) => {
	const e = plan.leadEvents.find((x) => t >= x.t - 0.05 && t < x.t + 0.9);
	if (!e) return {scale: 1, dx: 0, dy: 0, flash: 0, racer: -1};
	const u = t - e.t;
	const a = Math.max(0, 1 - u / 0.9);
	return {scale: 1 + 0.05 * Math.sin(Math.min(1, u / 0.25) * Math.PI * 0.5) * a + 0.02 * a, dx: Math.sin(u * 70) * 9 * a, dy: Math.cos(u * 57) * 7 * a, flash: Math.exp(-((u / 0.12) ** 2)), racer: e.racer ?? -1};
};

/**
 * Deep-space mood for a lane: a colour wash that travels from Earth-blue to
 * violet to solar gold with the racer's distance (log scale), real sunlight
 * glare for Sun-bound racers (brightness grows with 1/d², like real light), and
 * rocks streaking past at the racer's pace. Pure functions of time.
 */
export const SpaceMood: React.FC<{x: number; finishX: number; finishName: string; flow: number; w: number; h: number; seed: string}> = ({x, finishX, finishName, flow, w, h, seed}) => {
	const f = Math.min(1, Math.max(0, Math.log10(Math.max(x, 1e5) / 1e5) / Math.log10(Math.max(finishX, 1e6) / 1e5)));
	const stops = [
		[0, [40, 110, 220]],
		[0.45, [120, 70, 210]],
		[0.75, [220, 90, 120]],
		[1, [255, 170, 60]],
	] as [number, number[]][];
	let c = stops[0][1];
	for (let k = 1; k < stops.length; k++) {
		if (f <= stops[k][0]) {
			const u = (f - stops[k - 1][0]) / (stops[k][0] - stops[k - 1][0]);
			c = stops[k - 1][1].map((v, j) => v + (stops[k][1][j] - v) * u);
			break;
		}
		c = stops[k][1];
	}
	const sun = /sun/i.test(finishName);
	// Sunlight relative to Earth's (1 AU): 1/d²; shown as a glare that ramps from 1x to ~50x
	const AU = 1.496e11;
	const d = Math.max(7e8, (sun ? finishX : AU) - x + (sun ? 7e8 : AU));
	const light = sun ? (AU / d) ** 2 : 0;
	const glare = sun ? Math.min(0.8, Math.max(0, Math.log10(Math.max(1, light)) / 2.2) * 0.8) : 0;
	const rgb = `${Math.round(c[0])},${Math.round(c[1])},${Math.round(c[2])}`;
	const rocks = Array.from({length: 7}, (_, k) => {
		const hsh = (Math.sin((k + 1) * 91.7 + seed.length * 13.1) * 43758.5) % 1;
		const r0 = Math.abs(hsh);
		const speed = 0.25 + r0 * 0.6;
		const px = w + 60 - ((flow * 260 * speed + r0 * 2000 + k * 377) % (w + 160));
		const py = h * (0.12 + ((r0 * 7.3 + k * 0.137) % 0.76));
		const sz = 6 + r0 * 18;
		return {px, py, sz, k};
	});
	return (
		<div style={{position: 'absolute', inset: 0, pointerEvents: 'none'}}>
			<div style={{position: 'absolute', inset: 0, background: `radial-gradient(ellipse at 75% 45%, rgba(${rgb},0.38) 0%, rgba(${rgb},0.12) 45%, rgba(0,0,0,0) 75%)`}} />
			<svg width={w} height={h} style={{position: 'absolute', inset: 0}}>
				{rocks.map((q) => (
					<g key={q.k} transform={`translate(${q.px.toFixed(1)}, ${q.py.toFixed(1)})`}>
						<path d={`M0 0 L${(q.sz * 5).toFixed(1)} 0`} stroke={`rgba(${rgb},0.5)`} strokeWidth={q.sz * 0.5} strokeLinecap="round" />
						<circle cx={0} cy={0} r={q.sz * 0.6} fill="#8a8579" stroke="#3a3833" strokeWidth={2} />
					</g>
				))}
			</svg>
			{glare > 0.01 ? <div style={{position: 'absolute', inset: 0, background: `radial-gradient(ellipse at 88% 45%, rgba(255,240,200,${glare.toFixed(3)}) 0%, rgba(255,190,90,${(glare * 0.5).toFixed(3)}) 35%, rgba(0,0,0,0) 80%)`}} /> : null}
		</div>
	);
};
