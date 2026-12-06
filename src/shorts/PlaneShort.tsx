/**
 * The generic "Explained on One Plane" Short (1080x1920, 60 fps), built from a
 * PlaneSpec (src/shorts/spec.ts) with no per-video code. Same design as the
 * hand-made Riemann and P vs NP Shorts (src/riemann/MinimalShort.tsx,
 * src/pvnp/PvnpShort.tsx): dark background, thin grid, serif maths line at the
 * top, plain captions below, smooth camera.
 *
 * Every number comes from a mathjs expression. Curves are sampled densely in
 * screen space (refined where steep), so 2^x under a log axis, log(0), NaN and
 * Infinity are all safe. Each narration line says which elements are visible
 * (new ones are written in, ones that leave fade out), which pulse, and where
 * the camera is; views glide with geometric span interpolation, and the y-axis
 * blends between linear and log screen positions when the scale changes.
 * Labels are placed per line by a small search that avoids other labels,
 * curves, dots and the plane's edges.
 */
import React, {useMemo} from 'react';
import {AbsoluteFill, useCurrentFrame, useVideoConfig} from 'remotion';
import {loadCrimsonPro, loadInter} from './localFonts';
import {compile} from 'mathjs';
import {EASE, ramp} from '../engine/core/motion';
import BRAND from '../brand.json';
import type {PlaneElement, PlaneSpec} from './spec';

// fonts from public/fonts/ (no internet needed to render)
const crimson = loadCrimsonPro();
const inter = loadInter();
const SERIF = crimson.fontFamily;
const SANS = inter.fontFamily;

/** start/dur: seconds, from the recorded voice */
export type PlaneTimedLine = PlaneSpec['lines'][number] & {start: number; dur: number};
export type PlaneShortProps = {spec: Omit<PlaneSpec, 'lines'>; lines: PlaneTimedLine[]; total: number};

const BG = '#0e0f13';
const INKC = '#e8e6e3';
const BLUE = '#58c4dd';
const YELLOW = '#f7d046';
const RED = '#fc6255';
const GRID = 'rgba(88,196,221,0.18)';
const COLOR: Record<string, string> = {blue: BLUE, yellow: YELLOW, red: RED, ink: INKC, grid: 'rgba(88,196,221,0.55)'};

const W = 1080;
const PLANE = {x: 0, y: 380, w: 1080, h: 1080};
const PB = PLANE.y + PLANE.h; // plane bottom
const PR = PLANE.x + PLANE.w; // plane right
const CAM = 1.2; // seconds for a camera move

// ---------- maths ----------
type Fn = (x: number) => number;
const toNum = (r: unknown): number => {
	if (typeof r === 'number') return r;
	if (r && typeof r === 'object') {
		const o = r as {re?: number; im?: number; toNumber?: () => number};
		if (typeof o.re === 'number' && typeof o.im === 'number') return Math.abs(o.im) <= 1e-12 * Math.max(1, Math.abs(o.re)) ? o.re : NaN;
		if (typeof o.toNumber === 'function') return o.toNumber();
	}
	return NaN;
};
/** Compile a mathjs expression in x (also bound as n, t and the x-axis name). Never throws: bad input gives NaN. */
const makeFn = (src: string, xName?: string): Fn => {
	try {
		const c = compile(src);
		const scope: Record<string, unknown> = {ln: Math.log, x: 0, n: 0, t: 0};
		const extra = xName && /^[A-Za-z]\w*$/.test(xName) && !['e', 'pi', 'i'].includes(xName) ? xName : null;
		return (x: number) => {
			scope.x = x;
			scope.n = x;
			scope.t = x;
			if (extra) scope[extra] = x;
			try {
				return toNum(c.evaluate(scope));
			} catch {
				return NaN;
			}
		};
	} catch {
		return () => NaN;
	}
};
const num = (src: string | undefined, fallback = NaN) => (src === undefined ? fallback : makeFn(src)(0));

const niceStep = (span: number, target = 8) => {
	const raw = span / target;
	const p = 10 ** Math.floor(Math.log10(raw));
	return [1, 2, 5, 10].map((m) => m * p).find((s) => s >= raw * 0.999)!;
};
const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const mix = (a: number, b: number, k: number) => a + (b - a) * k;

// ---------- views and camera ----------
/** A resolved view: y0/y1 are log10 values when log. */
type RV = {x0: number; x1: number; y0: number; y1: number; log: boolean};
const resolveView = (v: PlaneSpec['view']): RV => {
	let x0 = num(v.xMin, 0);
	let x1 = num(v.xMax, 10);
	if (!(x1 > x0)) [x0, x1] = [0, 10];
	const log = v.yScale === 'log';
	let a = num(v.yMin, 0);
	let b = num(v.yMax, log ? 1e6 : 10);
	if (log) {
		if (!(b > 0)) b = 1e6;
		if (!(a > 0) || a >= b) a = b / 1e6;
		a = Math.log10(a);
		b = Math.log10(b);
	} else if (!(b > a)) [a, b] = [0, 10];
	return {x0, x1, y0: a, y1: b, log};
};
/** Glide [a0,a1] -> [b0,b1]: geometric span, zooming about the point that sits at the same screen place in both. */
const glide = (a0: number, a1: number, b0: number, b1: number, k: number): [number, number] => {
	const sa = a1 - a0;
	const sb = b1 - b0;
	if (k <= 0) return [a0, a1];
	if (k >= 1) return [b0, b1];
	if (Math.abs(sa - sb) < 1e-3 * Math.max(sa, sb)) return [mix(a0, b0, k), mix(a1, b1, k)];
	const s = sa * (sb / sa) ** k;
	const xs = (b0 * sa - a0 * sb) / (sa - sb);
	const phi = (xs - a0) / sa;
	return [xs - phi * s, xs - phi * s + s];
};
const yScreen = (v: RV) => (val: number) => {
	let c = val;
	if (v.log) c = val > 0 ? Math.log10(val) : -Infinity;
	return PB - ((c - v.y0) / (v.y1 - v.y0)) * PLANE.h;
};
const axisValue = (v: RV) => (v.log ? 10 ** clamp(0, v.y0, v.y1) : clamp(0, v.y0, v.y1));

type Mapping = {
	X: Fn;
	Y: Fn;
	x0: number;
	x1: number;
	axisY: number;
	axisX: number;
	/** 0 = linear, 1 = log */
	logness: number;
	/** the linear and log views to draw the grid from (null if not part of this move) */
	lin: RV | null;
	lg: RV | null;
	/** curves may not dip below the x-axis (when the axis sits near the bottom, as in the P vs NP Short) */
	floor: boolean;
};
const makeMapping = (A: RV, B: RV, k: number): Mapping => {
	const [x0, x1] = glide(A.x0, A.x1, B.x0, B.x1, k);
	const X = (x: number) => PLANE.x + ((x - x0) / (x1 - x0)) * PLANE.w;
	let Y: Fn;
	let axisY: number;
	let logness: number;
	let lin: RV | null;
	let lg: RV | null;
	if (A.log === B.log) {
		const [y0, y1] = glide(A.y0, A.y1, B.y0, B.y1, k);
		const v: RV = {x0, x1, y0, y1, log: A.log};
		Y = yScreen(v);
		axisY = Y(axisValue(v));
		logness = A.log ? 1 : 0;
		lin = A.log ? null : v;
		lg = A.log ? v : null;
	} else {
		const ya = yScreen(A);
		const yb = yScreen(B);
		// Linear <-> log: a Box-Cox morph y -> (y^λ - 1)/λ with λ going 1 -> 0, pinned at the x-axis and the
		// top of the plane, so curves straighten gradually (2^x bends down into a line) instead of snapping.
		const L = A.log ? B : A;
		const G = A.log ? A : B;
		const kk = B.log ? k : 1 - k;
		const lam = 1 - kk;
		const topL = L.y1;
		const hi = topL > 0 ? topL * (10 ** G.y1 / topL) ** (kk * kk) : NaN; // the top lags, so curves lean over rather than flatten
		const a = mix(axisValue(L), axisValue(G), kk);
		const ax = mix(ya(axisValue(A)), yb(axisValue(B)), k);
		const g = (u: number) => (Math.sign(u) * Math.abs(u) ** lam - 1) / lam;
		const ga = g(a);
		const span = g(hi) - ga;
		const hold = (y: number) => (Number.isNaN(y) ? y : clamp(y, PLANE.y - 300, PB + 300));
		Y = (val: number) => {
			if (k <= 0) return ya(val);
			if (k >= 1) return yb(val);
			if (lam > 1e-6 && span > 0 && Number.isFinite(span)) return ax - ((g(val) - ga) / span) * (ax - PLANE.y);
			// fallback (no positive top in the linear view): blend screen positions held near the plane
			return hold(ya(val)) * (1 - k) + hold(yb(val)) * k;
		};
		axisY = mix(ya(axisValue(A)), yb(axisValue(B)), k);
		logness = B.log ? k : 1 - k;
		lin = A.log ? B : A;
		lg = A.log ? A : B;
	}
	const axisX = X(clamp(0, x0, x1));
	return {X, Y, x0, x1, axisY, axisX, logness, lin, lg, floor: (PB - axisY) / PLANE.h <= 0.2};
};

// ---------- curve sampling (screen space) ----------
type Pt = {x: number; y: number};
const BAND_TOP = PLANE.y - 300;
const BAND_BOT = PB + 300;
const sy = (m: Mapping, v: number) => {
	if (Number.isNaN(v)) return NaN;
	let y = m.Y(v);
	if (Number.isNaN(y)) y = v > 0 ? -Infinity : Infinity;
	return y;
};
/** Visible pieces of y = f(x), sampled every ~3 px and refined where steep; NaN breaks the line. */
const sampleCurve = (f: Fn, m: Mapping, from = -Infinity, to = Infinity): {segs: Pt[][]; lo: number; hi: number} => {
	const lo = Math.max(m.x0, from);
	const hi = Math.min(m.x1, to);
	if (!(hi > lo)) return {segs: [], lo, hi};
	const px = m.X(hi) - m.X(lo);
	const N = Math.max(8, Math.ceil(px / 3));
	const raw: {x: number; y: number}[] = [];
	const at = (x: number) => ({x, y: sy(m, f(x))});
	let prev = at(lo);
	raw.push(prev);
	for (let i = 1; i <= N; i++) {
		const cur = at(lo + ((hi - lo) * i) / N);
		// refine steep steps (only where it can be seen)
		const refine = (a: {x: number; y: number}, b: {x: number; y: number}, depth: number) => {
			if (depth > 5 || !Number.isFinite(a.y) || !Number.isFinite(b.y)) return;
			if (Math.abs(a.y - b.y) <= 18) return;
			const inA = a.y > PLANE.y - 40 && a.y < PB + 40;
			const inB = b.y > PLANE.y - 40 && b.y < PB + 40;
			const crosses = (a.y < PLANE.y) !== (b.y < PLANE.y) || (a.y > PB) !== (b.y > PB);
			if (!inA && !inB && !crosses) return;
			const mid = at((a.x + b.x) / 2);
			refine(a, mid, depth + 1);
			raw.push(mid);
			refine(mid, b, depth + 1);
		};
		refine(prev, cur, 0);
		raw.push(cur);
		prev = cur;
	}
	// to screen and clamp; break at NaN and at asymptotes (a jump from below the plane to above it)
	const off = (y: number) => y < PLANE.y - 8 || y > PB + 8;
	const side = (y: number) => (y < PLANE.y ? -1 : 1);
	const pieces: Pt[][] = [];
	let piece: Pt[] = [];
	for (const r of raw) {
		if (Number.isNaN(r.y)) {
			if (piece.length) pieces.push(piece);
			piece = [];
			continue;
		}
		let y = clamp(r.y, BAND_TOP, BAND_BOT);
		if (m.floor && y > m.axisY) y = m.axisY;
		const p = {x: m.X(r.x), y};
		const last = piece[piece.length - 1];
		if (last && off(last.y) && off(p.y) && side(last.y) !== side(p.y)) {
			pieces.push(piece);
			piece = [];
		}
		piece.push(p);
	}
	if (piece.length) pieces.push(piece);
	// drop runs that stay off-screen on one side (keep the points next to the edge)
	const segs: Pt[][] = [];
	for (const q of pieces) {
		const same = (i: number, j: number) => off(q[i].y) && off(q[j].y) && side(q[i].y) === side(q[j].y);
		let s: Pt[] = [];
		for (let i = 0; i < q.length; i++) {
			const keep = !off(q[i].y) || (i > 0 && !same(i - 1, i)) || (i < q.length - 1 && !same(i, i + 1));
			if (keep) s.push(q[i]);
			else {
				if (s.length > 1) segs.push(s);
				s = [];
			}
		}
		if (s.length > 1) segs.push(s);
	}
	return {segs: segs.filter((s) => s.some((p) => !off(p.y))), lo, hi};
};
const segLen = (s: Pt[]) => s.reduce((a, p, i) => (i ? a + Math.hypot(p.x - s[i - 1].x, p.y - s[i - 1].y) : 0), 0);
const pathOf = (s: Pt[]) => s.map((p, i) => `${i ? 'L' : 'M'} ${p.x.toFixed(1)} ${p.y.toFixed(1)}`).join(' ');
/** The last point that sits well inside the plane, and whether the curve leaves through the top. */
const exitPoint = (segs: Pt[][]) => {
	let last: Pt | null = null;
	let exitTop = false;
	for (const s of segs)
		for (let i = 0; i < s.length; i++) {
			const p = s[i];
			if (p.y >= PLANE.y + 60 && p.y <= PB - 30 && p.x <= PR - 60 && p.x >= PLANE.x + 30) {
				last = p;
				const nx = s[Math.min(s.length - 1, i + 6)];
				exitTop = nx.y < p.y - 10;
			}
		}
	return last ? {...last, exitTop} : null;
};

// ---------- text ----------
const SUP: Record<string, string> = {'⁰': '0', '¹': '1', '²': '2', '³': '3', '⁴': '4', '⁵': '5', '⁶': '6', '⁷': '7', '⁸': '8', '⁹': '9', 'ⁿ': 'n', 'ⁱ': 'i', 'ᵏ': 'k', 'ˣ': 'x', 'ʸ': 'y', 'ᵐ': 'm', 'ᵗ': 't', 'ᵃ': 'a', 'ᵇ': 'b', 'ᶜ': 'c', 'ᵈ': 'd', 'ᵉ': 'e', 'ᵖ': 'p', 'ʳ': 'r', 'ˢ': 's', '⁺': '+', '⁻': '−', '⁼': '=', '⁽': '(', '⁾': ')'};
const SUB: Record<string, string> = {'₀': '0', '₁': '1', '₂': '2', '₃': '3', '₄': '4', '₅': '5', '₆': '6', '₇': '7', '₈': '8', '₉': '9', 'ₙ': 'n', 'ᵢ': 'i', 'ₖ': 'k', 'ₓ': 'x', '₊': '+', '₋': '−', 'ₐ': 'a', 'ₑ': 'e', 'ₘ': 'm', 'ₚ': 'p', 'ₜ': 't'};
type Seg = {text: string; pos: 'base' | 'sup' | 'sub'; italic: boolean};
/** Split plain text with Unicode maths into runs: raised/lowered characters, and single-letter variables in italics. */
const richSegs = (s: string): Seg[] => {
	const out: Seg[] = [];
	const push = (text: string, pos: Seg['pos'], italic: boolean) => {
		const l = out[out.length - 1];
		if (l && l.pos === pos && l.italic === italic) l.text += text;
		else out.push({text, pos, italic});
	};
	const chars = [...s];
	const isLetter = (c?: string) => !!c && /[A-Za-zα-ωΑ-Ω]/.test(c);
	for (let i = 0; i < chars.length; i++) {
		const c = chars[i];
		if (SUP[c]) push(SUP[c], 'sup', /[a-z]/.test(SUP[c]));
		else if (SUB[c]) push(SUB[c], 'sub', /[a-z]/.test(SUB[c]));
		else if (isLetter(c) && !isLetter(chars[i - 1]) && !isLetter(chars[i + 1]) && /[b-zα-ω]/.test(c) && c !== 'π') push(c, 'base', true);
		else push(c, 'base', false);
	}
	return out;
};
const charW = (c: string) => {
	if (c === ' ') return 0.25;
	if (/[iljtfr.,:;'!|]/.test(c)) return 0.29;
	if (/[mw]/.test(c)) return 0.72;
	if (/[a-z]/.test(c)) return 0.46;
	if (/[MW]/.test(c)) return 0.86;
	if (/[I]/.test(c)) return 0.32;
	if (/[A-Z]/.test(c)) return 0.64;
	if (/[0-9]/.test(c)) return 0.5;
	if (/[=+−×÷≈≠<>≤≥±→]/.test(c)) return 0.62;
	if (/[()[\]{}]/.test(c)) return 0.32;
	return 0.56;
};
/** Estimated width of rich text in px (Crimson Pro). */
const estW = (s: string, size: number) => richSegs(s).reduce((a, g) => a + [...g.text].reduce((b, c) => b + charW(c), 0) * (g.pos === 'base' ? 1 : 0.62), 0) * size * 1.08;

/** Rich text as SVG tspans (for labels inside the plane). */
const SvgRich: React.FC<{text: string; size: number}> = ({text, size}) => {
	let off = 0;
	return (
		<>
			{richSegs(text).map((g, i) => {
				const want = g.pos === 'sup' ? -0.38 * size : g.pos === 'sub' ? 0.2 * size : 0;
				const dy = want - off;
				off = want;
				return (
					<tspan key={i} dy={dy || undefined} fontSize={g.pos === 'base' ? undefined : size * 0.62} fontStyle={g.italic ? 'italic' : undefined}>
						{g.text}
					</tspan>
				);
			})}
		</>
	);
};
/** Rich text as HTML (for the formula line and cards). */
const HtmlRich: React.FC<{text: string}> = ({text}) => (
	<>
		{richSegs(text).map((g, i) =>
			g.pos === 'sup' ? (
				<sup key={i} style={{fontSize: '0.6em', verticalAlign: '0.8em', lineHeight: 0, fontStyle: g.italic ? 'italic' : undefined}}>
					{g.text}
				</sup>
			) : g.pos === 'sub' ? (
				<sub key={i} style={{fontSize: '0.6em', verticalAlign: '-0.3em', lineHeight: 0, fontStyle: g.italic ? 'italic' : undefined}}>
					{g.text}
				</sub>
			) : g.italic ? (
				<span key={i} style={{fontStyle: 'italic'}}>
					{g.text}
				</span>
			) : (
				<React.Fragment key={i}>{g.text}</React.Fragment>
			),
		)}
	</>
);

/** Reveal from left to right (like writing). */
const Write: React.FC<{k: number; children: React.ReactNode; style?: React.CSSProperties}> = ({k, children, style}) => (
	<div style={{clipPath: `inset(-20% ${((1 - Math.max(0, Math.min(1, k))) * 100).toFixed(2)}% -20% -5%)`, opacity: Math.min(1, k * 4), ...style}}>{children}</div>
);

/** The formula line: one line if it fits, else two (split at a break near the middle). */
const fitFormula = (s: string): {rows: string[]; size: number} => {
	const MAXW = 960;
	if (s.includes('\n')) {
		const rows = s.split('\n').map((r) => r.trim()).filter(Boolean).slice(0, 2);
		return {rows, size: Math.min(60, MAXW / Math.max(...rows.map((r) => estW(r, 1))))};
	}
	const one = MAXW / Math.max(1, estW(s, 1));
	if (one >= 54) return {rows: [s], size: Math.min(68, one)};
	const words = s.split(' ');
	let best = {rows: [s], size: one};
	for (let i = 1; i < words.length; i++) {
		const a = words.slice(0, i).join(' ');
		const b = words.slice(i).join(' ');
		const size = Math.min(58, MAXW / Math.max(estW(a, 1), estW(b, 1)));
		const bonus = /[:,;]$/.test(a) ? 4 : 0;
		if (size + bonus > best.size + (best.rows.length > 1 && /[:,;]$/.test(best.rows[0]) ? 4 : 0)) best = {rows: [a, b], size};
	}
	return best;
};

// ---------- numbers on the axes ----------
const supDigits = (n: number) => String(n).replace('-', '−');
const TickText: React.FC<{v: number; step: number; size: number}> = ({v, step, size}) => {
	const a = Math.abs(v);
	const sign = v < 0 ? '−' : '';
	if (a >= 1e12) {
		const e = Math.floor(Math.log10(a) + 1e-9);
		const m = +(a / 10 ** e).toFixed(1);
		return (
			<>
				{sign}
				{m === 1 ? '' : `${m}×`}10<tspan dy={-0.42 * size} fontSize={size * 0.68}>{supDigits(e)}</tspan>
			</>
		);
	}
	if (a >= 1e9) return <>{`${sign}${+(a / 1e9).toFixed(1)}B`}</>;
	if (a >= 1e6) return <>{`${sign}${+(a / 1e6).toFixed(1)}M`}</>;
	if (a >= 1e4) return <>{`${sign}${+(a / 1e3).toFixed(1)}k`}</>;
	const d = step < 1 ? Math.min(6, Math.ceil(-Math.log10(step) - 1e-9)) : 0;
	return <>{sign + a.toLocaleString('en-US', {minimumFractionDigits: d, maximumFractionDigits: d})}</>;
};
const DecadeText: React.FC<{p: number; size: number}> = ({p, size}) =>
	p >= 0 && p <= 3 ? (
		<>{(10 ** p).toLocaleString('en-US')}</>
	) : (
		<>
			10<tspan dy={-0.42 * size} fontSize={size * 0.7}>{supDigits(p)}</tspan>
		</>
	);

// ---------- labels ----------
type Box = {x: number; y: number; w: number; h: number};

/** Where the x axis's tick numbers and name go (shared by the drawing and the label layout). */
const xAxisText = (m: Mapping, xName: string) => {
	const xTickY = m.axisY + 38 <= PB - 8 ? m.axisY + 38 : m.axisY - 16;
	const xNameY = xTickY < m.axisY ? m.axisY - 58 : m.axisY > PLANE.y + 60 ? m.axisY - 18 : m.axisY + 40;
	const nameW = estW(xName, 36);
	const nameBox: Box = {x: PR - 24 - nameW, y: xNameY - 30, w: nameW, h: 40};
	const stepX = niceStep(m.x1 - m.x0, 6);
	const ticks: {v: number; box: Box}[] = [];
	for (let v = Math.ceil(m.x0 / stepX) * stepX; v <= m.x1; v += stepX) {
		const vv = +v.toFixed(9);
		if (Math.abs(vv) <= stepX * 1e-6) continue;
		const x = m.X(vv);
		if (Math.abs(x - m.axisX) <= 30 || x <= PLANE.x + 24 || x >= PR - 24) continue;
		const w = estW(tickStr(vv, stepX), 30);
		const box: Box = {x: x - w / 2, y: xTickY - 26, w, h: 32};
		// a number that would run into the axis name or off the plane is left out
		if (box.x + box.w > PR - 6 || overlap(box, nameBox, 6)) continue;
		ticks.push({v: vv, box});
	}
	return {xTickY, xNameY, nameBox, stepX, ticks};
};
/** The plain text of a tick number (for measuring; TickText draws it). */
const tickStr = (v: number, step: number) => {
	const a = Math.abs(v);
	const sign = v < 0 ? '-' : '';
	if (a >= 1e12) return `${sign}1.0x10^${Math.floor(Math.log10(a))}`;
	if (a >= 1e9) return `${sign}${+(a / 1e9).toFixed(1)}B`;
	if (a >= 1e6) return `${sign}${+(a / 1e6).toFixed(1)}M`;
	if (a >= 1e4) return `${sign}${+(a / 1e3).toFixed(1)}k`;
	const d = step < 1 ? Math.min(6, Math.ceil(-Math.log10(step) - 1e-9)) : 0;
	return sign + a.toLocaleString('en-US', {minimumFractionDigits: d, maximumFractionDigits: d});
};
type LabelRow = {text: string; size: number; op: number};
type LabelDef = {key: string; rows: LabelRow[]; anchor: Pt; cands: Pt[]};
type Placed = {dx: number; dy: number; hidden?: boolean};
const rowsBox = (rows: LabelRow[], x: number, y: number): Box => {
	const w = Math.max(...rows.map((r) => estW(r.text, r.size)));
	const h = rows.reduce((a, r, i) => a + (i ? r.size * 1.15 : r.size * 0.8), 0) + rows[rows.length - 1].size * 0.25;
	return {x, y: y - rows[0].size * 0.8, w, h};
};
const overlap = (a: Box, b: Box, pad = 6) => {
	const w = Math.min(a.x + a.w, b.x + b.w) + pad - Math.max(a.x, b.x);
	const h = Math.min(a.y + a.h, b.y + b.h) + pad - Math.max(a.y, b.y);
	return w > 0 && h > 0 ? w * h : 0;
};
/** Choose an offset for each label: avoid other labels, curves, dots, tick labels and the plane's edges. */
const placeLabels = (defs: LabelDef[], curvePts: Pt[], obstacles: Box[]): Map<string, Placed> => {
	const placed: Box[] = [];
	const res = new Map<string, Placed>();
	for (const d of defs) {
		let best = {score: Infinity, c: d.cands[0]};
		d.cands.forEach((c, ci) => {
			const b = rowsBox(d.rows, d.anchor.x + c.x, d.anchor.y + c.y);
			let s = ci * 6;
			const outX = Math.max(0, PLANE.x + 10 - b.x) + Math.max(0, b.x + b.w - (PR - 10));
			const outY = Math.max(0, PLANE.y + 10 - b.y) + Math.max(0, b.y + b.h - (PB - 10));
			s += outX || outY ? 400 + 4 * (outX + outY) : 0;
			for (const p of placed) {
				const o = overlap(b, p, 10);
				if (o) s += 300 + o / 20;
			}
			for (const o of obstacles) {
				const v = overlap(b, o, 6);
				if (v) s += 300 + v / 20;
			}
			let hits = 0;
			for (const p of curvePts) if (p.x > b.x - 4 && p.x < b.x + b.w + 4 && p.y > b.y - 4 && p.y < b.y + b.h + 4) hits++;
			s += Math.min(400, hits * 12);
			if (s < best.score) best = {score: s, c};
		});
		res.set(d.key, {dx: best.c.x, dy: best.c.y});
		placed.push(rowsBox(d.rows, d.anchor.x + best.c.x, d.anchor.y + best.c.y));
	}
	return res;
};
const pointCands = (rows: LabelRow[]): Pt[] => {
	const b = rowsBox(rows, 0, 0);
	const w = b.w;
	const extra = b.h - rows[0].size * 1.05; // rows below the first
	return [
		{x: 24, y: 50},
		{x: -24 - w, y: -22 - extra},
		{x: 24, y: -22 - extra},
		{x: -24 - w, y: 50},
		{x: 26, y: 12 - extra / 2},
		{x: -26 - w, y: 12 - extra / 2},
		{x: -w / 2, y: -34 - extra},
		{x: -w / 2, y: 62},
		{x: 24, y: 96},
		{x: -24 - w, y: -66 - extra},
	];
};

// ---------- the composition ----------
type Compiled = {el: PlaneElement; f?: Fn; from?: number; to?: number; labelAt?: number; px?: number; py?: number; at?: number};

export const PlaneShort: React.FC<PlaneShortProps> = ({spec, lines, total}) => {
	const frame = useCurrentFrame();
	const {fps} = useVideoConfig();
	const t = frame / fps;

	// compile every expression once
	const els = useMemo(() => {
		const m = new Map<string, Compiled>();
		for (const el of spec.elements) {
			const c: Compiled = {el};
			if (el.type === 'curve') {
				c.f = makeFn(el.expr, spec.axes.x);
				c.from = num(el.from, -Infinity);
				c.to = num(el.to, Infinity);
				c.labelAt = el.labelAt ? num(el.labelAt) : undefined;
			} else if (el.type === 'point' || el.type === 'note') {
				c.px = num(el.x);
				c.py = num(el.y);
			} else if (el.type === 'region') {
				c.from = num(el.from, -Infinity);
				c.to = num(el.to, Infinity);
			} else if (el.type === 'vline' || el.type === 'hline') c.at = num(el.at);
			m.set(el.id, c);
		}
		return m;
	}, [spec]);

	// per line: the view in effect, the visible set, when each element is written in
	const plan = useMemo(() => {
		const views: RV[] = [];
		let cur = resolveView(spec.view);
		const shown: Set<string>[] = [];
		const appear: Map<string, number>[] = [];
		lines.forEach((l, i) => {
			if (l.view) cur = resolveView(l.view);
			views.push(cur);
			const s = new Set(l.show.filter((id) => els.has(id)));
			shown.push(s);
			const prev = i ? shown[i - 1] : new Set<string>();
			const fresh = l.show.filter((id) => s.has(id) && !prev.has(id));
			const stagger = Math.min(0.5, (l.dur * 0.5) / Math.max(1, fresh.length));
			const m = new Map<string, number>();
			for (const id of s) m.set(id, prev.has(id) ? appear[i - 1].get(id)! : (i === 0 ? Math.max(l.start, 1.4) : l.start) + 0.3 + fresh.indexOf(id) * stagger);
			appear.push(m);
		});
		return {views, shown, appear};
	}, [spec, lines, els]);

	// label layout per line, at the line's final view
	const layouts = useMemo(() => lines.map((_, i) => layoutFor(plan.views[i], plan.shown[i], els, spec.axes.x)), [lines, plan, els, spec.axes.x]);

	const idx = lines.reduce((acc, l, i) => (t >= l.start - 0.1 ? i : acc), 0);
	const line = lines[idx];
	const A = plan.views[Math.max(0, idx - 1)];
	const B = plan.views[idx];
	const moving = A !== B;
	const camK = moving ? ramp(t, line.start - 0.1, line.start - 0.1 + CAM, EASE.inOut) : 1;
	const m = makeMapping(A, B, camK);
	const layK = moving ? camK : ramp(t, line.start - 0.1, line.start + 0.7, EASE.inOut);
	const shown = plan.shown[idx];
	const prevShown = idx ? plan.shown[idx - 1] : new Set<string>();
	const hl = new Set(line.highlight ?? []);
	const pulse = 0.75 + 0.25 * Math.sin(t * 4);
	const planeIn = ramp(t, 0.2, 1.6, EASE.inOut);

	/** draw: 0..1 written in; op: opacity (fades out after the element leaves) */
	const state = (id: string, dur = 0.9) => {
		if (shown.has(id)) {
			const t0 = plan.appear[idx].get(id)!;
			return {draw: ramp(t, t0, t0 + dur, EASE.inOut), op: 1, t0};
		}
		if (idx && prevShown.has(id)) {
			const t0 = plan.appear[idx - 1].get(id)!;
			return {draw: ramp(t, t0, t0 + dur, EASE.inOut), op: 1 - ramp(t, line.start - 0.1, line.start + 0.5, EASE.in), t0};
		}
		return {draw: 0, op: 0, t0: 0};
	};
	const live = [...els.keys()].filter((id) => shown.has(id) || (idx > 0 && prevShown.has(id) && t < line.start + 0.5));

	// grid and ticks
	const gx: number[] = [];
	const stepX = niceStep(m.x1 - m.x0, 6);
	for (let v = Math.ceil(m.x0 / stepX) * stepX; v <= m.x1; v += stepX) {
		const vv = +v.toFixed(9);
		if (Math.abs(vv) > stepX * 1e-6) gx.push(vv);
	}
	const linTicks: {v: number; step: number}[] = [];
	if (m.lin) {
		const step = niceStep(m.lin.y1 - m.lin.y0, 7);
		for (let v = Math.ceil(m.lin.y0 / step) * step; v <= m.lin.y1; v += step) {
			const vv = +v.toPrecision(12);
			if (Math.abs(vv) > step * 1e-6) linTicks.push({v: vv, step});
		}
	}
	// log ticks: powers of ten (every 1, 2, 5, 10... decades); short ranges also get 2× and 5×
	const logTicks: {v: number; p: number | null}[] = [];
	const yLogPure = m.lg ? yScreen(m.lg) : null;
	if (m.lg) {
		const span = m.lg.y1 - m.lg.y0;
		const step = Math.max(1, niceStep(span, 8));
		for (let p = Math.ceil(m.lg.y0 / step - 1e-9) * step; p <= m.lg.y1 + 1e-9; p += step) logTicks.push({v: 10 ** Math.round(p), p: span < 3.2 && p >= 0 ? null : Math.round(p)});
		if (span < 3.2)
			for (let d = Math.floor(m.lg.y0); d <= Math.ceil(m.lg.y1); d++)
				for (const k of [2, 5]) {
					const l = d + Math.log10(k);
					if (l >= m.lg.y0 && l <= m.lg.y1) logTicks.push({v: k * 10 ** d, p: null});
				}
	}
	// x tick numbers go under the axis; if the axis sits on the plane's bottom edge they go above it, and the name higher
	const {xTickY, xNameY, ticks: xTickList} = xAxisText(m, spec.axes.x);
	const yLabelOk = (y: number) => y > PLANE.y + 80 && y < PB - 20 && Math.abs(y - m.axisY) > 30;
	const tickLeft = m.axisX - 14 > 70;

	// curves (sampled now), and their exit points for labels
	const curveDraw: React.ReactNode[] = [];
	const exits = new Map<string, (Pt & {exitTop: boolean}) | null>();
	const samples = new Map<string, Pt[][]>();
	for (const id of live) {
		const c = els.get(id)!;
		if (c.el.type !== 'curve') continue;
		const {segs, lo, hi} = sampleCurve(c.f!, m, c.from, c.to);
		samples.set(id, segs);
		exits.set(id, exitPoint(segs));
		const st = state(id, 2.0);
		if (st.draw <= 0 || st.op <= 0) continue;
		const el = c.el;
		const color = COLOR[el.color];
		const width = hl.has(id) ? 5 + 2.5 * (0.5 + 0.5 * Math.sin(t * 4)) : 5;
		if (el.dashed) {
			const xr = m.X(lo) + (m.X(hi) - m.X(lo)) * st.draw;
			curveDraw.push(
				<g key={id} opacity={st.op}>
					<clipPath id={`cd-${id}`}>
						<rect x={PLANE.x} y={PLANE.y - 10} width={Math.max(0, xr - PLANE.x)} height={PLANE.h + 20} />
					</clipPath>
					<path d={segs.map(pathOf).join(' ')} fill="none" stroke={color} strokeWidth={width - 1} strokeDasharray="14 12" clipPath={st.draw < 1 ? `url(#cd-${id})` : undefined} />
				</g>,
			);
		} else {
			const lens = segs.map(segLen);
			const L = lens.reduce((a, b) => a + b, 0) || 1;
			let acc = 0;
			curveDraw.push(
				<g key={id} opacity={st.op}>
					{segs.map((s, i) => {
						const k = clamp((st.draw * L - acc) / Math.max(1e-6, lens[i]), 0, 1);
						acc += lens[i];
						if (k <= 0) return null;
						return <path key={i} d={pathOf(s)} fill="none" stroke={color} strokeWidth={width} strokeLinejoin="round" strokeLinecap="round" pathLength={1} strokeDasharray={k < 1 ? 1 : undefined} strokeDashoffset={k < 1 ? 1 - k : undefined} />;
					})}
				</g>,
			);
		}
	}

	// regions
	const regionDraw: React.ReactNode[] = [];
	for (const id of live) {
		const c = els.get(id)!;
		if (c.el.type !== 'region') continue;
		const under = els.get(c.el.under);
		if (!under?.f) continue;
		const st = state(id, 1.2);
		const a = st.draw * st.op;
		if (a <= 0.01) continue;
		const lo = Math.max(m.x0, c.from!);
		const hi = Math.min(m.x1, c.to!);
		if (!(hi > lo)) continue;
		const N = 220;
		let d = `M ${m.X(lo).toFixed(1)} ${m.axisY.toFixed(1)}`;
		for (let i = 0; i <= N; i++) {
			const x = lo + ((hi - lo) * i) / N;
			let y = sy(m, under.f(x));
			if (Number.isNaN(y)) y = m.axisY;
			y = clamp(y, PLANE.y - 20, PB + 20);
			if (m.floor) y = Math.min(y, m.axisY);
			d += ` L ${m.X(x).toFixed(1)} ${y.toFixed(1)}`;
		}
		d += ` L ${m.X(hi).toFixed(1)} ${m.axisY.toFixed(1)} Z`;
		const op = a * (hl.has(id) ? 0.7 + 0.6 * pulse : 1);
		regionDraw.push(<path key={id} d={d} fill={COLOR[c.el.color]} opacity={0.14 * op} />);
		if (c.el.label) {
			const pos = regionLabelPos(under.f, m, lo, hi, c.el.label);
			regionDraw.push(
				<text key={`${id}-l`} x={pos.x} y={pos.y} fill={COLOR[c.el.color]} opacity={a * (hl.has(id) ? pulse : 1)} fontFamily={SERIF} fontWeight={600} fontSize={pos.size} stroke={BG} strokeWidth={10} paintOrder="stroke" strokeLinejoin="round">
					<SvgRich text={c.el.label} size={pos.size} />
				</text>,
			);
		}
	}

	// points (screen), for vline spans
	const pointsNow = (filterShown: Set<string>) =>
		[...filterShown].map((id) => els.get(id)!).filter((c) => c.el.type === 'point' && Number.isFinite(c.px) && Number.isFinite(c.py));

	// vertical and horizontal lines
	const lineDraw: React.ReactNode[] = [];
	for (const id of live) {
		const c = els.get(id)!;
		const el = c.el;
		if ((el.type !== 'vline' && el.type !== 'hline') || !Number.isFinite(c.at)) continue;
		const st = state(id, 1.0);
		if (st.draw <= 0 || st.op <= 0) continue;
		const color = el.color === 'ink' ? 'rgba(232,230,227,0.6)' : COLOR[el.color];
		const op = st.op * (hl.has(id) ? pulse : 1);
		const dash = el.dashed === false ? undefined : el.type === 'vline' ? '8 10' : '10 12';
		if (el.type === 'vline') {
			const span = vlineSpan(c.at!, pointsNow(shown.has(id) ? shown : prevShown), m);
			const y1 = span.bottom;
			const y2 = mix(span.bottom, span.top, st.draw);
			lineDraw.push(<line key={id} x1={m.X(c.at!)} x2={m.X(c.at!)} y1={y1} y2={y2} stroke={color} strokeWidth={el.color === 'ink' ? 2 : 3} strokeDasharray={dash} opacity={op} />);
		} else {
			const y = m.Y(c.at!);
			lineDraw.push(<line key={id} x1={PLANE.x} x2={mix(PLANE.x, PR, st.draw)} y1={y} y2={y} stroke={color} strokeWidth={el.color === 'ink' ? 2 : 3} strokeDasharray={dash} opacity={op} />);
		}
	}

	// dots
	const dotDraw: React.ReactNode[] = [];
	for (const id of live) {
		const c = els.get(id)!;
		if (c.el.type !== 'point' || !Number.isFinite(c.px) || !Number.isFinite(c.py)) continue;
		const st = state(id, 0.7);
		const a = Math.min(1, st.draw * 1.6) * st.op;
		if (a <= 0.01) continue;
		const x = m.X(c.px!);
		const y = clamp(sy(m, c.py!), BAND_TOP, BAND_BOT);
		const r = 13 * (0.55 + 0.45 * Math.min(1, st.draw * 1.6));
		const color = COLOR[c.el.color];
		const ph = (t * 0.9) % 1;
		dotDraw.push(
			<g key={id} opacity={a}>
				{hl.has(id) ? <circle cx={x} cy={y} r={15 + 28 * ph} fill="none" stroke={color} strokeWidth={3} opacity={(1 - ph) * 0.8} /> : null}
				<circle cx={x} cy={y} r={r} fill={color} />
			</g>,
		);
	}

	// labels (curves, points, notes, lines): placed per line, offsets glide between lines
	const labelDraw: React.ReactNode[] = [];
	const cur = layouts[idx];
	const prv = idx ? layouts[idx - 1] : cur;
	for (const id of live) {
		const c = els.get(id)!;
		const el = c.el;
		const rows = labelRows(el);
		if (!rows) continue;
		const L1 = cur.get(id) ?? prv.get(id);
		const L0 = prv.get(id) ?? L1;
		if (!L1 || !L0) continue;
		const anchor = anchorNow(c, m, exits.get(id), shown.has(id) ? shown : prevShown, els);
		if (!anchor) continue;
		const st = state(id, el.type === 'curve' ? 2.0 : 0.7);
		// curve labels arrive as the curve finishes; point labels just after the dot
		const t0 = st.t0 + (el.type === 'curve' ? 1.6 : el.type === 'point' ? 0.25 : 0);
		const w = ramp(t, t0, t0 + 0.8, EASE.inOut);
		// no name for a curve that is (for now) squashed flat on the axis
		const flat = el.type === 'curve' && m.floor ? clamp((Math.abs(anchor.y - m.axisY) - 3) / 12, 0, 1) : 1;
		const vis = mix(L0.hidden ? 0 : 1, L1.hidden ? 0 : 1, layK) * flat;
		const a = st.op * w * vis;
		if (a <= 0.01) continue;
		let x = anchor.x + mix(L0.dx, L1.dx, layK);
		let y = anchor.y + mix(L0.dy, L1.dy, layK);
		const box = rowsBox(rows, x, y);
		if (el.type === 'curve' || el.type === 'hline' || el.type === 'vline') {
			x = clamp(x, PLANE.x + 10, PR - 10 - box.w);
			y = clamp(y, PLANE.y + 10 + rows[0].size * 0.8, PB - 10 - (box.h - rows[0].size * 0.8));
		}
		const color = 'color' in el ? COLOR[el.color] : INKC;
		const op = hl.has(id) ? pulse : 1;
		const clipW = (box.w + 40) * w;
		labelDraw.push(
			<g key={`lbl-${id}`} opacity={a} clipPath={w < 1 ? `url(#lc-${id})` : undefined}>
				{w < 1 ? (
					<clipPath id={`lc-${id}`}>
						<rect x={x - 16} y={y - rows[0].size * 1.4} width={clipW} height={box.h + rows[0].size * 1.2} />
					</clipPath>
				) : null}
				{rows.map((r, ri) => {
					const ry = y + rows.slice(1, ri + 1).reduce((s, q) => s + q.size * 1.15, 0);
					return (
						<text key={ri} x={x} y={ry} fill={color} opacity={r.op * op} fontFamily={SERIF} fontSize={r.size} stroke={BG} strokeWidth={10} paintOrder="stroke" strokeLinejoin="round">
							<SvgRich text={r.text} size={r.size} />
						</text>
					);
				})}
			</g>,
		);
	}

	// cards (inset boxes) dim the plane
	const cards = live.map((id) => els.get(id)!).filter((c) => c.el.type === 'card');
	let cardAmt = 0;
	const cardDraw = cards.map((c) => {
		const el = c.el as Extract<PlaneElement, {type: 'card'}>;
		const st = state(el.id, 0.8);
		const a = st.draw * st.op;
		cardAmt = Math.max(cardAmt, a);
		return <Card key={el.id} el={el} amt={a} draw={st.draw} glow={hl.has(el.id) ? pulse : 1} />;
	});
	const dimPlane = 1 - 0.55 * cardAmt;

	// the formula line: rewritten only when it changes
	let fStart = idx;
	while (fStart > 0 && lines[fStart - 1].formula === line.formula && (lines[fStart - 1].formulaColor ?? 'ink') === (line.formulaColor ?? 'ink')) fStart--;
	const fT0 = fStart === 0 ? 1.2 : lines[fStart].start + 0.2;
	const formulaK = ramp(t, fT0, fT0 + 1.5, EASE.inOut);
	const fit = useMemo(() => lines.map((l) => fitFormula(l.formula)), [lines]);
	const ff = fit[idx];

	// captions: whole short phrases (as in the Riemann Short), gold words in yellow
	const capChunks = useMemo(
		() =>
			lines.flatMap((l) => {
				const parts = l.text.match(/[^.,:!?]+[.,:!?]*/g)?.map((s) => s.trim()).filter(Boolean) ?? [l.text];
				const merged: string[] = [];
				for (const p of parts)
					if (merged.length && (merged[merged.length - 1] + ' ' + p).length < 46) merged[merged.length - 1] += ' ' + p;
					else merged.push(p);
				const tot = merged.reduce((s, p) => s + p.length, 0);
				let c = l.start;
				return merged.map((p) => {
					const d = (l.dur * p.length) / tot;
					const o = {start: c, end: c + d, text: p, gold: l.gold ?? []};
					c += d;
					return o;
				});
			}),
		[lines],
	);
	const cap = capChunks.find((c) => t >= c.start && t < c.end + 0.25);

	const yName = `${spec.axes.y}${m.logness > 0.5 ? ' (log scale)' : ''}`;

	return (
		<AbsoluteFill style={{background: BG}}>
			<div style={{position: 'absolute', left: 0, right: 0, top: 150, height: 200, display: 'flex', alignItems: 'center', justifyContent: 'center'}}>
				{line.formula.trim() ? (
					<Write k={formulaK}>
						<div style={{fontFamily: SERIF, fontSize: ff.size, color: COLOR[line.formulaColor ?? 'ink'], lineHeight: 1.2, whiteSpace: 'nowrap', textAlign: 'center'}}>
							{ff.rows.map((r, i) => (
								<div key={i}>
									<HtmlRich text={r} />
								</div>
							))}
						</div>
					</Write>
				) : null}
			</div>

			<svg width={W} height={1920} style={{position: 'absolute', inset: 0, opacity: dimPlane}}>
				<defs>
					<clipPath id="plane">
						<rect x={PLANE.x} y={PLANE.y} width={PLANE.w} height={PLANE.h} />
					</clipPath>
				</defs>
				<g clipPath="url(#plane)" opacity={planeIn}>
					{/* grid */}
					{gx.map((v) => (
						<line key={`gx${v}`} x1={m.X(v)} x2={m.X(v)} y1={PLANE.y} y2={PB} stroke={GRID} strokeWidth={2} />
					))}
					{m.lin
						? linTicks.map(({v}) => (
								<line key={`gy${v}`} x1={PLANE.x} x2={PR} y1={m.Y(v)} y2={m.Y(v)} stroke={GRID} strokeWidth={2} opacity={1 - m.logness} />
							))
						: null}
					{yLogPure
						? logTicks.map(({v}) => (
								<line key={`gl${v}`} x1={PLANE.x} x2={PR} y1={yLogPure(v)} y2={yLogPure(v)} stroke={GRID} strokeWidth={2} opacity={m.logness} />
							))
						: null}
					{regionDraw}
					{/* axes */}
					<line x1={PLANE.x} x2={PR} y1={m.axisY} y2={m.axisY} stroke={INKC} strokeWidth={2.5} opacity={0.85} />
					<line x1={m.axisX} x2={m.axisX} y1={PLANE.y} y2={PB} stroke={INKC} strokeWidth={2.5} opacity={0.85} />
					{xTickList
						.map(({v}) => (
							<text key={`lx${v}`} x={m.X(v)} y={xTickY} fill={INKC} opacity={0.7} fontFamily={SERIF} fontSize={30} textAnchor="middle">
								<TickText v={v} step={stepX} size={30} />
							</text>
						))}
					{m.lin
						? linTicks
								.filter(({v}) => yLabelOk(m.Y(v)))
								.map(({v, step}) => (
									<text key={`ly${v}`} x={tickLeft ? m.axisX - 14 : m.axisX + 14} y={m.Y(v) + 10} fill={INKC} opacity={0.7 * (1 - ramp(m.logness, 0.25, 0.55, EASE.inOut))} fontFamily={SERIF} fontSize={28} textAnchor={tickLeft ? 'end' : 'start'}>
										<TickText v={v} step={step} size={28} />
									</text>
								))
						: null}
					{yLogPure
						? logTicks
								.filter(({v}) => yLabelOk(yLogPure(v)))
								.map(({v, p}) => (
									<text key={`lg${v}`} x={tickLeft ? m.axisX - 14 : m.axisX + 14} y={yLogPure(v) + 10} fill={INKC} opacity={0.7 * ramp(m.logness, 0.45, 0.75, EASE.inOut)} fontFamily={SERIF} fontSize={28} textAnchor={tickLeft ? 'end' : 'start'}>
										{p === null ? <TickText v={v} step={1} size={28} /> : <DecadeText p={p} size={28} />}
									</text>
								))
						: null}
					<text x={PR - 24} y={xNameY} fill={INKC} opacity={0.75} fontFamily={SERIF} fontSize={36} textAnchor="end">
						<SvgRich text={spec.axes.x} size={36} />
					</text>
					<text x={m.axisX + 18 + estW(yName, 34) > PR - 10 ? m.axisX - 18 : m.axisX + 18} y={PLANE.y + 44} fill={INKC} opacity={0.75} fontFamily={SERIF} fontSize={34} textAnchor={m.axisX + 18 + estW(yName, 34) > PR - 10 ? 'end' : 'start'}>
						<SvgRich text={yName} size={34} />
					</text>

					{lineDraw}
					{curveDraw}
					{dotDraw}
					{labelDraw}
				</g>
			</svg>

			{cardDraw}

			{cap ? (
				<div style={{position: 'absolute', left: 70, right: 70, top: 1540, display: 'flex', justifyContent: 'center'}}>
					<div style={{fontFamily: SANS, fontWeight: 500, fontSize: 50, lineHeight: 1.25, color: INKC, textAlign: 'center', textWrap: 'balance'}}>
						<GoldText text={cap.text} gold={cap.gold} />
					</div>
				</div>
			) : null}
			<div style={{position: 'absolute', left: 0, right: 0, bottom: 70, textAlign: 'center', fontFamily: SANS, fontWeight: 500, fontSize: 28, letterSpacing: '0.3em', color: 'rgba(232,230,227,0.45)'}}>
				{BRAND.name.toUpperCase()}
			</div>
			{t > total - 1.2 ? <AbsoluteFill style={{background: BG, opacity: ramp(t, total - 1.2, total - 0.2, EASE.in)}} /> : null}
		</AbsoluteFill>
	);
};

// ---------- helpers that need the element model ----------
const labelRows = (el: PlaneElement): LabelRow[] | null => {
	if (el.type === 'curve') return el.label ? [{text: el.label, size: 44, op: 1}] : null;
	if (el.type === 'point') {
		if (!el.label && !el.sublabel) return null;
		const rows: LabelRow[] = [];
		if (el.label) rows.push({text: el.label, size: 36, op: 1});
		if (el.sublabel) rows.push({text: el.sublabel, size: 28, op: 0.8});
		return rows;
	}
	if (el.type === 'note') return [{text: el.text, size: [...el.text].length <= 2 ? 84 : 36, op: 1}];
	if (el.type === 'vline' || el.type === 'hline') return el.label ? [{text: el.label, size: 30, op: 0.9}] : null;
	return null;
};

/** Where a vertical line runs: between the visible dots on it, or from the axis up to one dot, or the full height. */
const vlineSpan = (at: number, pts: Compiled[], m: Mapping) => {
	const on = pts.filter((p) => Math.abs(p.px! - at) <= 1e-9 * Math.max(1, Math.abs(at))).map((p) => clamp(sy(m, p.py!), PLANE.y - 20, PB + 20));
	if (on.length >= 2) return {bottom: Math.max(...on) - 20, top: Math.min(...on) + 20};
	if (on.length === 1) return {bottom: m.axisY, top: on[0]};
	return {bottom: PB, top: PLANE.y};
};

/** The point a label hangs from, in the current mapping. */
const anchorNow = (c: Compiled, m: Mapping, exit: (Pt & {exitTop: boolean}) | null | undefined, shown: Set<string>, els: Map<string, Compiled>): Pt | null => {
	const el = c.el;
	if (el.type === 'curve') {
		if (c.labelAt !== undefined && Number.isFinite(c.labelAt)) {
			const y = sy(m, c.f!(c.labelAt));
			if (!Number.isFinite(y)) return exit ?? null;
			return {x: m.X(c.labelAt), y: clamp(m.floor ? Math.min(y, m.axisY) : y, PLANE.y, PB)};
		}
		return exit ?? null;
	}
	if (el.type === 'point' || el.type === 'note') {
		if (!Number.isFinite(c.px) || !Number.isFinite(c.py)) return null;
		return {x: m.X(c.px!), y: clamp(sy(m, c.py!), BAND_TOP, BAND_BOT)};
	}
	if (el.type === 'vline') {
		const pts = [...shown].map((id) => els.get(id)!).filter((p) => p.el.type === 'point' && Number.isFinite(p.px) && Number.isFinite(p.py));
		const s = vlineSpan(c.at!, pts, m);
		return {x: m.X(c.at!), y: Math.max(PLANE.y, Math.min(s.top, s.bottom))};
	}
	if (el.type === 'hline') return {x: PR, y: m.Y(c.at!)};
	return null;
};

/** Candidate offsets (first baseline, left edge) for each kind of label. */
const candsFor = (c: Compiled, rows: LabelRow[], anchor: Pt, exitTop: boolean): Pt[] => {
	const el = c.el;
	const w = rowsBox(rows, 0, 0).w;
	const s = rows[0].size;
	if (el.type === 'curve') {
		if (c.labelAt !== undefined) return [{x: -w - 14, y: -16}, {x: 14, y: -16}, {x: 14, y: s}, {x: -w - 14, y: s}, {x: -w / 2, y: -30}, {x: -w / 2, y: s + 20}];
		if (exitTop) return [{x: -w - 20, y: 10}, {x: -w - 20, y: 50}, {x: 22, y: 40}, {x: -w - 20, y: 90}, {x: 22, y: 80}, {x: -w - 20, y: -30}];
		const dx = Math.min(14, PR - 12 - w - anchor.x);
		return [{x: dx, y: -14}, {x: dx, y: s + 2}, {x: dx, y: -54}, {x: dx, y: s + 42}, {x: dx, y: -94}, {x: dx, y: s + 82}];
	}
	if (el.type === 'point') return pointCands(rows);
	if (el.type === 'note') {
		const base = {x: -w / 2, y: s * 0.35};
		return [base, {x: base.x, y: base.y - s * 0.7}, {x: base.x, y: base.y + s * 0.7}, {x: base.x + w * 0.6 + 10, y: base.y}, {x: base.x - w * 0.6 - 10, y: base.y}];
	}
	if (el.type === 'vline') return [{x: 14, y: 44}, {x: -w - 14, y: 44}, {x: 14, y: 90}, {x: -w - 14, y: 90}];
	if (el.type === 'hline') return [{x: -w - 24, y: -14}, {x: -w - 24, y: s + 6}, {x: -w - 24 - 300, y: -14}, {x: 24 - PLANE.w + 0, y: -14}];
	return [{x: 0, y: 0}];
};

/** Fallback spots: further out around the anchor, in eight directions. */
const ringCands = (rows: LabelRow[]): Pt[] => {
	const b = rowsBox(rows, 0, 0);
	const out: Pt[] = [];
	for (const r of [70, 130, 200])
		for (let k = 0; k < 8; k++) {
			const a = (k * Math.PI) / 4;
			out.push({x: Math.cos(a) * r - b.w / 2 + (Math.cos(a) * b.w) / 2, y: -Math.sin(a) * r + rows[0].size * 0.3});
		}
	return out;
};

/** Label offsets for one line, computed at the line's final view. */
const layoutFor = (v: RV, shown: Set<string>, els: Map<string, Compiled>, xName: string): Map<string, Placed> => {
	const m = makeMapping(v, v, 1);
	const curvePts: Pt[] = [];
	const obstacles: Box[] = [];
	const exits = new Map<string, (Pt & {exitTop: boolean}) | null>();
	for (const id of shown) {
		const c = els.get(id)!;
		if (c.el.type === 'curve') {
			const {segs} = sampleCurve(c.f!, m, c.from, c.to);
			exits.set(id, exitPoint(segs));
			for (const s of segs) for (let i = 0; i < s.length; i += 2) if (s[i].y >= PLANE.y && s[i].y <= PB) curvePts.push(s[i]);
		}
		if (c.el.type === 'point' && Number.isFinite(c.px) && Number.isFinite(c.py)) {
			const x = m.X(c.px!);
			const y = sy(m, c.py!);
			obstacles.push({x: x - 16, y: y - 16, w: 32, h: 32});
		}
		if (c.el.type === 'vline' && Number.isFinite(c.at)) {
			const x = m.X(c.at!);
			const pts = [...shown].map((q) => els.get(q)!).filter((p) => p.el.type === 'point' && Number.isFinite(p.px) && Number.isFinite(p.py));
			const sp = vlineSpan(c.at!, pts, m);
			for (let y = Math.max(PLANE.y, sp.top); y <= Math.min(PB, sp.bottom); y += 12) curvePts.push({x, y});
		}
		if (c.el.type === 'region' && c.el.label) {
			const under = els.get(c.el.under);
			if (under?.f) {
				const lo = Math.max(m.x0, c.from!);
				const hi = Math.min(m.x1, c.to!);
				if (hi > lo) {
					const p = regionLabelPos(under.f, m, lo, hi, c.el.label);
					obstacles.push({x: p.x, y: p.y - p.size * 0.8, w: estW(c.el.label, p.size), h: p.size});
				}
			}
		}
	}
	// the axes' own text: the x axis name, the x tick numbers, the column of y tick numbers
	const ax = xAxisText(m, xName);
	obstacles.push(ax.nameBox);
	for (const tk of ax.ticks) obstacles.push(tk.box);
	obstacles.push(m.axisX - 14 > 70 ? {x: m.axisX - 100, y: PLANE.y, w: 96, h: PLANE.h} : {x: m.axisX + 4, y: PLANE.y, w: 96, h: PLANE.h});
	obstacles.push({x: m.axisX + 18, y: PLANE.y + 14, w: 260, h: 40});
	const defs: LabelDef[] = [];
	const order = [...shown].sort((a, b) => rank(els.get(a)!.el) - rank(els.get(b)!.el));
	for (const id of order) {
		const c = els.get(id)!;
		const rows = labelRows(c.el);
		if (!rows) continue;
		const exit = exits.get(id);
		const anchor = anchorNow(c, m, exit, shown, els);
		if (!anchor) continue;
		defs.push({key: id, rows, anchor, cands: [...candsFor(c, rows, anchor, !!exit?.exitTop), ...ringCands(rows)]});
	}
	// a curve squashed flat on the axis gets no name (it would only crowd the axis)
	const flat = (d: LabelDef) => els.get(d.key)!.el.type === 'curve' && m.floor && Math.abs(d.anchor.y - m.axisY) < 4;
	const res = placeLabels(defs.filter((d) => !flat(d)), curvePts, obstacles);
	for (const d of defs) if (flat(d)) res.set(d.key, {dx: d.cands[0].x, dy: d.cands[0].y, hidden: true});
	return res;
};
/** Placement order: notes keep their spot first, then curve names, then dots, then lines. */
const rank = (el: PlaneElement) => ({note: 0, curve: 1, point: 2, vline: 3, hline: 3, region: 4, card: 5})[el.type];

/** A big region name sits inside the region, low down, where it is tall enough. */
const regionLabelPos = (f: Fn, m: Mapping, lo: number, hi: number, label: string) => {
	const size = [...label].length <= 3 ? 90 : 56;
	const w = estW(label, size);
	let best = {x: m.X(lo + (hi - lo) * 0.55), score: -Infinity};
	for (let i = 0; i <= 40; i++) {
		const frac = 0.1 + (i / 40) * 0.8;
		const xv = lo + (hi - lo) * frac;
		const X0 = m.X(xv);
		if (X0 + w > PR - 20) continue;
		// height of the region over the label's width
		let minH = Infinity;
		for (let j = 0; j <= 6; j++) {
			const xs = xv + ((hi - lo) * (j / 6) * w) / Math.max(1, m.X(hi) - m.X(lo));
			const y = sy(m, f(xs));
			const h = m.axisY - (Number.isFinite(y) ? Math.max(y, PLANE.y) : y === -Infinity ? PLANE.y : m.axisY);
			minH = Math.min(minH, h);
		}
		const score = Math.min(minH, size * 1.6) - Math.abs(frac - 0.55) * 60;
		if (score > best.score) best = {x: X0, score};
	}
	return {x: best.x, y: m.axisY - 40, size};
};

/** Caption text with the gold words in yellow. */
const GoldText: React.FC<{text: string; gold: string[]}> = ({text, gold}) => {
	const marks = new Array(text.length).fill(false);
	const low = text.toLowerCase();
	for (const g of gold) {
		const q = g.toLowerCase().trim();
		if (!q) continue;
		for (let i = low.indexOf(q); i >= 0; i = low.indexOf(q, i + 1)) {
			const before = i === 0 || !/[a-z0-9]/i.test(text[i - 1]);
			const after = i + q.length >= text.length || !/[a-z0-9]/i.test(text[i + q.length]);
			if (before && after) for (let j = i; j < i + q.length; j++) marks[j] = true;
		}
	}
	const parts: {s: string; g: boolean}[] = [];
	for (let i = 0; i < text.length; i++) {
		const l = parts[parts.length - 1];
		if (l && l.g === marks[i]) l.s += text[i];
		else parts.push({s: text[i], g: marks[i]});
	}
	return (
		<>
			{parts.map((p, i) =>
				p.g ? (
					<span key={i} style={{color: YELLOW}}>
						{p.s}
					</span>
				) : (
					<React.Fragment key={i}>{p.s}</React.Fragment>
				),
			)}
		</>
	);
};

/** A small inset box: a title and up to four lines; two or more lines with "=" line up on it. */
const Card: React.FC<{el: Extract<PlaneElement, {type: 'card'}>; amt: number; draw: number; glow: number}> = ({el, amt, draw, glow}) => {
	if (amt <= 0.01) return null;
	const n = el.lines.length;
	const longest = Math.max(1, ...el.lines.map((l) => estW(l, 1)));
	const size = Math.min(52, 700 / longest);
	const h = 70 + 50 + n * size * 1.55 + (n ? 30 : 0);
	const top = el.position === 'top' ? PLANE.y + 70 : el.position === 'bottom' ? PB - 70 - h : PLANE.y + PLANE.h / 2 - h / 2;
	// formulas lined up on "=" alternate blue/red (a comparison); other lines are ink, and the last one yellow (the point)
	const eqRows = el.lines.map((l) => {
		const i = l.indexOf('=');
		return i > 0 && !/[≈≠<>≤≥]$/.test(l.slice(0, i).trim()) ? {lhs: l.slice(0, i).trim(), rhs: l.slice(i).trim()} : null;
	});
	const aligned = eqRows.filter(Boolean).length >= 2;
	let alt = 0;
	const colors = el.lines.map((_, i) => (aligned && eqRows[i] ? [BLUE, RED][alt++ % 2] : n > 1 && i === n - 1 ? YELLOW : INKC));
	return (
		<div style={{position: 'absolute', left: 130, width: 820, top, height: h, opacity: amt, borderRadius: 18, background: BG, border: `2px solid rgba(232,230,227,${0.35 * glow})`, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', boxSizing: 'border-box', padding: '30px 40px'}}>
			<Write k={draw}>
				<div style={{fontFamily: SERIF, fontSize: 38, color: INKC, opacity: 0.8, textAlign: 'center', whiteSpace: 'nowrap', marginBottom: n ? 26 : 0}}>
					<HtmlRich text={el.title} />
				</div>
			</Write>
			<div style={{display: 'grid', gridTemplateColumns: aligned ? 'auto auto' : '1fr', columnGap: 18, rowGap: size * 0.45, alignItems: 'baseline'}}>
				{el.lines.map((l, i) => {
					const color = colors[i] ?? INKC;
					const r = eqRows[i];
					const k = draw;
					if (aligned && r)
						return (
							<React.Fragment key={i}>
								<div style={{fontFamily: SERIF, fontSize: size, color, fontWeight: 600, textAlign: 'right', whiteSpace: 'nowrap', opacity: Math.min(1, k * 2)}}>
									<HtmlRich text={r.lhs} />
								</div>
								<Write k={k}>
									<div style={{fontFamily: SERIF, fontSize: size, color, whiteSpace: 'nowrap'}}>
										<HtmlRich text={r.rhs} />
									</div>
								</Write>
							</React.Fragment>
						);
					return (
						<div key={i} style={{gridColumn: aligned ? '1 / span 2' : undefined, textAlign: 'center'}}>
							<Write k={k}>
								<div style={{fontFamily: SERIF, fontSize: aligned ? size * 0.8 : size, color, whiteSpace: 'nowrap'}}>
									<HtmlRich text={l} />
								</div>
							</Write>
						</div>
					);
				})}
			</div>
		</div>
	);
};
