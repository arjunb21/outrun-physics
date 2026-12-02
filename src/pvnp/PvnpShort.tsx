/**
 * "P vs NP, Explained on One Plane": a minimalist vertical Short (1080x1920) in
 * exactly the design of the Riemann one-plane Short (src/riemann/MinimalShort.tsx):
 * dark background, thin grid, serif maths line at the top, plain captions below,
 * smooth camera. The plane is problem size n (across) against steps (up). Every
 * curve is the real function (n², n³, 2ⁿ); the vertical axis morphs from linear
 * to logarithmic during the "log" beat.
 */
import React, {useMemo} from 'react';
import {AbsoluteFill, useCurrentFrame, useVideoConfig} from 'remotion';
import {loadFont as loadCrimson} from '@remotion/google-fonts/CrimsonPro';
import {loadFont as loadInter} from '@remotion/google-fonts/Inter';
import {EASE, ramp} from '../engine/core/motion';
import BRAND from '../brand.json';
import type {PvnpBeat} from './script';

const crimson = loadCrimson('normal', {weights: ['400', '600'], subsets: ['latin']});
loadCrimson('italic', {weights: ['400', '600'], subsets: ['latin']});
const inter = loadInter('normal', {weights: ['400', '500', '600'], subsets: ['latin']});
const SERIF = crimson.fontFamily;
const SANS = inter.fontFamily;

const BG = '#0e0f13';
const INKC = '#e8e6e3';
const BLUE = '#58c4dd';
const YELLOW = '#f7d046';
const RED = '#fc6255';
const GRID = 'rgba(88,196,221,0.18)';

export type PvnpLineT = {id: string; beat: PvnpBeat; text: string; start: number; dur: number};
export type PvnpShortProps = {lines: PvnpLineT[]; total: number};

const W = 1080;
const PLANE = {x: 0, y: 380, w: 1080, h: 1080};
const ORDER: PvnpBeat[] = ['plane', 'poly', 'exp', 'log', 'scale', 'p', 'np', 'question', 'complete', 'stakes', 'ai', 'open'];
// linear views: spans (the origin sits 11% in from the left and 10% up from the bottom)
const SPAN_A = {x: 13.5, y: 1440};
const SPAN_B = {x: 29, y: 5e7};
const SPAN_L = {x: 124};
const LY0 = -3.8; // log view: log10(steps) from -3.8 to 34
const LY1 = 34;

const Math_: React.FC<{children: React.ReactNode; size: number; color?: string; style?: React.CSSProperties}> = ({children, size, color = INKC, style}) => (
	<div style={{fontFamily: SERIF, fontSize: size, color, lineHeight: 1.2, whiteSpace: 'nowrap', ...style}}>{children}</div>
);
const I: React.FC<{children: React.ReactNode}> = ({children}) => <span style={{fontStyle: 'italic'}}>{children}</span>;
const Sup: React.FC<{children: React.ReactNode}> = ({children}) => <sup style={{fontSize: '0.6em', verticalAlign: '0.8em', lineHeight: 0}}>{children}</sup>;

/** Reveal from left to right (like writing). */
const Write: React.FC<{k: number; children: React.ReactNode; style?: React.CSSProperties}> = ({k, children, style}) => (
	<div style={{clipPath: `inset(-20% ${((1 - Math.max(0, Math.min(1, k))) * 100).toFixed(2)}% -20% -5%)`, opacity: Math.min(1, k * 4), ...style}}>{children}</div>
);

const niceStep = (span: number, target = 8) => {
	const raw = span / target;
	const p = 10 ** Math.floor(Math.log10(raw));
	return [1, 2, 5, 10].map((m) => m * p).find((s) => s >= raw)!;
};
const fmt = (v: number) => (v >= 1e6 ? `${+(v / 1e6).toFixed(1)}M` : v >= 1e4 ? `${+(v / 1e3).toFixed(1)}k` : v.toLocaleString('en-US'));
const geo = (a: number, b: number, k: number) => a * (b / a) ** k;

const CURVES = [
	{id: 'n2', f: (n: number) => n * n, color: BLUE, op: 0.55, label: <>n<Sup>2</Sup></>},
	{id: 'n3', f: (n: number) => n ** 3, color: BLUE, op: 1, label: <>n<Sup>3</Sup></>},
	{id: 'e', f: (n: number) => 2 ** n, color: RED, op: 1, label: <>2<Sup>n</Sup></>},
];
const NPC = [
	{n: 28, name: 'SAT'},
	{n: 44, name: 'routes'},
	{n: 76, name: 'colouring'},
	{n: 92, name: 'subset sum'},
];
const SUDOKU_N = 60;

export const PvnpShort: React.FC<PvnpShortProps> = ({lines, total}) => {
	const frame = useCurrentFrame();
	const {fps} = useVideoConfig();
	const t = frame / fps;
	const idx = lines.reduce((acc, l, i) => (t >= l.start - 0.1 ? i : acc), 0);
	const line = lines[idx];
	const beat = line.beat;
	const L = (b: PvnpBeat) => lines.find((l) => l.beat === b)!;
	const after = (b: PvnpBeat) => t >= L(b).start - 0.1;
	const since = (b: PvnpBeat) => ORDER.indexOf(beat) >= ORDER.indexOf(b);
	const k = (b: PvnpBeat, a = 0.1, d = 1.4, e = EASE.inOut) => (after(b) ? ramp(t, L(b).start + a, L(b).start + a + d, e) : 0);

	// camera: plane/poly in view A, exp glides to view B, log glides to the log view
	const toB = k('exp', 1.2, 2.6);
	const toL = k('log', 0.6, 2.8);
	const xSpan = geo(geo(SPAN_A.x, SPAN_B.x, toB), SPAN_L.x, toL);
	const ySpan = geo(SPAN_A.y, SPAN_B.y, toB);
	const x0 = -0.11 * xSpan;
	const sx = PLANE.w / xSpan;
	const sy = PLANE.h / ySpan;
	const X = (n: number) => PLANE.x + (n - x0) * sx;
	const yLin = (v: number) => PLANE.y + PLANE.h - (v + 0.1 * ySpan) * sy;
	const yLog = (v: number) => PLANE.y + PLANE.h - (Math.log10(Math.max(v, 1e-6)) - LY0) * (PLANE.h / (LY1 - LY0));
	const Y = (v: number) => yLin(v) * (1 - toL) + yLog(v) * toL;
	const axisY = yLin(0) * (1 - toL) + yLog(1) * toL;

	const planeIn = ramp(t, 0.2, 1.6, EASE.inOut);
	const xMax = x0 + xSpan;

	// grid
	const stepX = niceStep(xSpan, 6);
	const gx: number[] = [];
	for (let v = stepX; v <= xMax; v += stepX) gx.push(+v.toFixed(6));
	const stepY = niceStep(ySpan, 7);
	const gyLin: number[] = [];
	for (let v = stepY; v <= 0.9 * ySpan; v += stepY) gyLin.push(v);
	const gyLog = [5, 10, 15, 20, 25, 30];

	// curves: sample n over the visible range
	const curve = (f: (n: number) => number) => {
		const pts: string[] = [];
		let last: {x: number; y: number} | null = null;
		const N = 420;
		for (let i = 0; i <= N; i++) {
			const n = 0.02 + (i / N) * (xMax - 0.02);
			const yy = Math.min(axisY, Y(f(n)));
			const y = Math.max(PLANE.y - 400, Math.min(PLANE.y + PLANE.h + 400, yy));
			pts.push(`${i ? 'L' : 'M'} ${X(n).toFixed(1)} ${y.toFixed(1)}`);
			if (yy >= PLANE.y + 60 && X(n) <= PLANE.x + PLANE.w - 60) last = {x: X(n), y: yy};
		}
		return {d: pts.join(' '), last};
	};
	const drawPoly = k('poly', 0.3, 2.4);
	const drawExp = k('exp', 0.4, 2.0);

	// P region: under n³ (beat p)
	const pShade = (since('p') ? k('p', 0.3, 1.2, EASE.out) : 0) * (beat === 'p' ? 1 : 1 - k('np', 0, 0.8, EASE.in));
	const shadePath = (() => {
		if (pShade <= 0.01) return '';
		const N = 200;
		let d = `M ${X(0.02).toFixed(1)} ${axisY.toFixed(1)}`;
		for (let i = 0; i <= N; i++) {
			const n = 0.02 + (i / N) * (xMax - 0.02);
			d += ` L ${X(n).toFixed(1)} ${Math.min(axisY, Y(n ** 3)).toFixed(1)}`;
		}
		return d + ` L ${X(xMax).toFixed(1)} ${axisY.toFixed(1)} Z`;
	})();

	// markers
	const scaleAmt = beat === 'scale' ? k('scale', 0.4, 1.0, EASE.out) : beat === 'p' ? 1 - k('p', 0, 0.6, EASE.in) : 0;
	const checkAmt = since('np') ? k('np', L('np').dur * 0.45, 0.9, EASE.out) : 0;
	const solveAmt = since('question') ? k('question', 0.3, 0.9, EASE.out) : 0;
	const qAmt = since('question') ? k('question', L('question').dur * 0.55, 0.8, EASE.out) : 0;
	const npcAmt = since('complete') ? k('complete', 0.2, 1.2, EASE.out) : 0;
	// the "crack one, crack them all" ghosts slide down to n³ and back during "complete"
	const ghost = beat === 'complete' ? Math.sin(Math.PI * ramp(t, L('complete').start + L('complete').dur * 0.45, L('complete').start + L('complete').dur + 0.4, EASE.inOut)) : 0;
	const pulse = 0.75 + 0.25 * Math.sin(t * 4);
	const insetAmt = beat === 'ai' ? k('ai', 0.6, 0.8, EASE.out) : beat === 'open' ? 1 - k('open', 0, 0.8, EASE.in) : 0;
	const dimPlane = beat === 'ai' ? 1 - 0.55 * k('ai', 0.3, 0.8) : beat === 'open' ? 0.45 + 0.55 * k('open', 0, 1.0) : 1;

	// captions: whole short phrases (as in the Riemann Short)
	const cap = useMemo(() => lines.flatMap((l) => {
		const parts = l.text.match(/[^.,:!?]+[.,:!?]*/g)?.map((s) => s.trim()).filter(Boolean) ?? [l.text];
		const merged: string[] = [];
		for (const p of parts) if (merged.length && (merged[merged.length - 1] + ' ' + p).length < 46) merged[merged.length - 1] += ' ' + p;
		else merged.push(p);
		const tot = merged.reduce((s, p) => s + p.length, 0);
		let c = l.start;
		return merged.map((p) => {
			const d = (l.dur * p.length) / tot;
			const o = {start: c, end: c + d, text: p};
			c += d;
			return o;
		});
	}), [lines]).find((c) => t >= c.start && t < c.end + 0.25);

	// the line at the top
	const top = (() => {
		if (beat === 'plane')
			return (
				<Write k={ramp(t, 1.2, 2.6, EASE.inOut)}>
					<Math_ size={64}>
						steps needed vs size <I>n</I>
					</Math_>
				</Write>
			);
		if (beat === 'poly')
			return (
				<Write k={k('poly', 0.3, 1.8)}>
					<Math_ size={68}>
						polynomial: <I>n</I>
						<Sup>2</Sup>, <I>n</I>
						<Sup>3</Sup>, … <I>n</I>
						<Sup>
							<I>k</I>
						</Sup>
					</Math_>
				</Write>
			);
		if (beat === 'exp' || beat === 'log')
			return (
				<Write k={k('exp', 0.3, 1.6)}>
					<Math_ size={68}>
						exponential: 2<Sup><I>n</I></Sup> = 2 × 2 × ⋯ × 2
					</Math_>
				</Write>
			);
		if (beat === 'scale')
			return (
				<Write k={k('scale', 0.3, 1.6)}>
					<Math_ size={60}>
						<I>n</I> = 100:  10<Sup>4</Sup>  vs  2<Sup>100</Sup> ≈ 1.3 × 10<Sup>30</Sup>
					</Math_>
				</Write>
			);
		if (beat === 'p')
			return (
				<Write k={k('p', 0.2, 1.6)}>
					<Math_ size={60} color={BLUE}>
						<b style={{fontWeight: 600}}>P</b>: solvable in polynomial time
					</Math_>
				</Write>
			);
		if (beat === 'np')
			return (
				<Write k={k('np', 0.2, 1.6)}>
					<Math_ size={60}>
						<b style={{fontWeight: 600}}>NP</b>: checkable in polynomial time
					</Math_>
				</Write>
			);
		if (beat === 'question')
			return (
				<Write k={k('question', L('question').dur * 0.5, 1.4)}>
					<Math_ size={92} color={YELLOW}>
						P = NP ?
					</Math_>
				</Write>
			);
		if (beat === 'complete')
			return (
				<Write k={k('complete', 0.2, 1.6)}>
					<Math_ size={56} style={{textAlign: 'center'}}>
						NP-complete: crack one,
						<br />
						crack them all
					</Math_>
				</Write>
			);
		if (beat === 'stakes')
			return (
				<Write k={k('stakes', 0.2, 1.6)}>
					<Math_ size={52} style={{textAlign: 'center'}}>
						Millennium Prize: $1,000,000
						<br />
						<span style={{color: YELLOW}}>2019 poll: 88% bet P ≠ NP</span>
					</Math_>
				</Write>
			);
		if (beat === 'ai')
			return (
				<Write k={k('ai', 0.2, 1.6)}>
					<Math_ size={52} style={{textAlign: 'center'}}>
						Nov 2026: VP ≠ VNP, proved by AI,
						<br />
						checked by computer in Lean
					</Math_>
				</Write>
			);
		return (
			<Write k={k('open', L('open').dur * 0.35, 1.4)}>
				<Math_ size={64} color={YELLOW} style={{textAlign: 'center'}}>
					P vs NP: still open
				</Math_>
			</Write>
		);
	})();

	const label = (x: number, y: number, text: React.ReactNode, color: string, anchor: 'start' | 'end', size = 32, op = 1) => (
		<text x={x} y={y} fill={color} opacity={op} fontFamily={SERIF} fontSize={size} textAnchor={anchor} stroke={BG} strokeWidth={10} paintOrder="stroke" strokeLinejoin="round">
			{text}
		</text>
	);
	const sudokuCheckY = Y(SUDOKU_N ** 2);
	const sudokuSolveY = Y(2 ** SUDOKU_N);

	return (
		<AbsoluteFill style={{background: BG}}>
			<div style={{position: 'absolute', left: 0, right: 0, top: 150, height: 200, display: 'flex', alignItems: 'center', justifyContent: 'center'}}>{top}</div>

			<svg width={W} height={1920} style={{position: 'absolute', inset: 0, opacity: dimPlane}}>
				<defs>
					<clipPath id="plane">
						<rect x={PLANE.x} y={PLANE.y} width={PLANE.w} height={PLANE.h} />
					</clipPath>
				</defs>
				<g clipPath="url(#plane)" opacity={planeIn}>
					{/* grid */}
					{gx.map((v) => (
						<line key={`gx${v}`} x1={X(v)} x2={X(v)} y1={PLANE.y} y2={PLANE.y + PLANE.h} stroke={GRID} strokeWidth={2} />
					))}
					{gyLin.map((v) => (
						<line key={`gy${v}`} x1={PLANE.x} x2={PLANE.x + PLANE.w} y1={Y(v)} y2={Y(v)} stroke={GRID} strokeWidth={2} opacity={1 - toL} />
					))}
					{gyLog.map((p) => (
						<line key={`gl${p}`} x1={PLANE.x} x2={PLANE.x + PLANE.w} y1={yLog(10 ** p)} y2={yLog(10 ** p)} stroke={GRID} strokeWidth={2} opacity={toL} />
					))}
					{/* P region */}
					{shadePath ? <path d={shadePath} fill={BLUE} opacity={0.14 * pShade} /> : null}
					{pShade > 0.01 ? label(X(xMax * 0.55), axisY - 40, <tspan fontWeight={600}>P</tspan>, BLUE, 'start', 90, pShade) : null}
					{/* axes */}
					<line x1={PLANE.x} x2={PLANE.x + PLANE.w} y1={axisY} y2={axisY} stroke={INKC} strokeWidth={2.5} opacity={0.85} />
					<line x1={X(0)} x2={X(0)} y1={PLANE.y} y2={PLANE.y + PLANE.h} stroke={INKC} strokeWidth={2.5} opacity={0.85} />
					{gx.map((v) => (
						<text key={`lx${v}`} x={X(v)} y={axisY + 38} fill={INKC} opacity={0.7} fontFamily={SERIF} fontSize={30} textAnchor="middle">
							{v}
						</text>
					))}
					{gyLin.map((v) => (
						<text key={`ly${v}`} x={X(0) - 14} y={Y(v) + 10} fill={INKC} opacity={0.7 * (1 - toL)} fontFamily={SERIF} fontSize={28} textAnchor="end">
							{fmt(v)}
						</text>
					))}
					{gyLog.map((p) => (
						<text key={`lg${p}`} x={X(0) - 14} y={yLog(10 ** p) + 10} fill={INKC} opacity={0.7 * toL} fontFamily={SERIF} fontSize={28} textAnchor="end">
							10<tspan dy={-12} fontSize={20}>{p}</tspan>
						</text>
					))}
					<text x={PLANE.x + PLANE.w - 24} y={axisY - 18} fill={INKC} opacity={0.75} fontFamily={SERIF} fontSize={36} textAnchor="end">
						<tspan fontStyle="italic">n</tspan>
					</text>
					<text x={X(0) + 18} y={PLANE.y + 44} fill={INKC} opacity={0.75} fontFamily={SERIF} fontSize={34}>
						steps{toL > 0.5 ? ' (log scale)' : ''}
					</text>

					{/* the curves */}
					{CURVES.map((c) => {
						const amt = c.id === 'e' ? drawExp : drawPoly;
						if (amt <= 0) return null;
						const {d, last} = curve(c.f);
						return (
							<g key={c.id}>
								<path d={d} fill="none" stroke={c.color} strokeWidth={c.id === 'n2' ? 3.5 : 5} opacity={c.op} pathLength={1} strokeDasharray={1} strokeDashoffset={1 - amt} />
								{last && amt > 0.9 ? (
									<text x={last.x + (c.id === 'e' ? -20 : 14)} y={last.y + (c.id === 'e' ? 10 : -14)} fill={c.color} opacity={c.op * ramp(amt, 0.9, 1)} fontFamily={SERIF} fontStyle="italic" fontSize={44} textAnchor={c.id === 'e' ? 'end' : 'start'}>
										{c.id === 'e' ? (
											<>
												2<tspan dy={-16} fontSize={28}>n</tspan>
											</>
										) : (
											<>
												n<tspan dy={-16} fontSize={28} fontStyle="normal">{c.id === 'n2' ? '2' : '3'}</tspan>
											</>
										)}
									</text>
								) : null}
							</g>
						);
					})}

					{/* n = 100 */}
					{scaleAmt > 0.01 ? (
						<g opacity={scaleAmt}>
							<line x1={X(100)} x2={X(100)} y1={axisY} y2={Y(2 ** 100)} stroke={INKC} strokeWidth={2} strokeDasharray="8 10" opacity={0.6} />
							<circle cx={X(100)} cy={Y(1e4)} r={12} fill={BLUE} />
							<circle cx={X(100)} cy={Y(2 ** 100)} r={12} fill={RED} />
							{label(X(100) - 26, Y(1e4) + 50, '10,000 steps', BLUE, 'end', 36)}
							{label(X(100) - 60, Y(2 ** 100) - 52, '≈ 40 trillion years', RED, 'end', 36)}
							{label(X(100) - 60, Y(2 ** 100) - 16, 'at 10⁹ steps a second', RED, 'end', 28, 0.8)}
						</g>
					) : null}

					{/* NP-complete problems on the exponential line, and their ghosts */}
					{npcAmt > 0.01
						? NPC.map((p, i) => {
								const yTop = Y(2 ** p.n);
								const yDown = Y(p.n ** 3);
								const a = Math.max(0, Math.min(1, npcAmt * 4 - i * 0.6)) * (beat === 'complete' || since('stakes') ? 1 : 0);
								return (
									<g key={p.name} opacity={a}>
										<circle cx={X(p.n)} cy={yTop} r={10} fill={RED} />
										{label(X(p.n) + 18, yTop + 40, p.name, RED, 'start', 30, 0.9)}
										{ghost > 0.01 ? (
											<>
												<line x1={X(p.n)} x2={X(p.n)} y1={yTop} y2={yTop + (yDown - yTop) * ghost} stroke={YELLOW} strokeWidth={2} strokeDasharray="6 8" opacity={0.7} />
												<circle cx={X(p.n)} cy={yTop + (yDown - yTop) * ghost} r={10} fill="none" stroke={YELLOW} strokeWidth={3} opacity={ghost} />
											</>
										) : null}
									</g>
								);
							})
						: null}

					{/* Sudoku: checking (on n²) vs solving (on 2ⁿ), and the question between */}
					{checkAmt > 0.01 ? (
						<g opacity={checkAmt}>
							<circle cx={X(SUDOKU_N)} cy={sudokuCheckY} r={13} fill={BLUE} />
							{label(X(SUDOKU_N) + 24, sudokuCheckY + 50, 'check a Sudoku', BLUE, 'start', 36)}
						</g>
					) : null}
					{solveAmt > 0.01 ? (
						<g opacity={solveAmt}>
							<circle cx={X(SUDOKU_N)} cy={sudokuSolveY} r={13} fill={RED} />
							{label(X(SUDOKU_N) - 24, sudokuSolveY - 22, 'solve it: best known', RED, 'end', 36)}
						</g>
					) : null}
					{qAmt > 0.01 ? (
						<g opacity={qAmt}>
							<line x1={X(SUDOKU_N)} x2={X(SUDOKU_N)} y1={sudokuSolveY + 20} y2={sudokuCheckY - 20} stroke={YELLOW} strokeWidth={3} strokeDasharray="10 12" />
							<text x={X(SUDOKU_N) + 28} y={(sudokuSolveY + sudokuCheckY) / 2 + 30} fill={YELLOW} fontFamily={SERIF} fontSize={beat === 'open' ? 110 : 84} textAnchor="start" opacity={beat === 'open' || beat === 'question' ? pulse : 1}>
								?
							</text>
						</g>
					) : null}
				</g>
			</svg>

			{/* the algebraic cousin (beat "ai") */}
			{insetAmt > 0.01 ? (
				<svg width={W} height={1920} style={{position: 'absolute', inset: 0, opacity: insetAmt}}>
					<rect x={130} y={720} width={820} height={420} rx={18} fill={BG} stroke="rgba(232,230,227,0.35)" strokeWidth={2} />
					<text x={540} y={790} fill={INKC} opacity={0.8} fontFamily={SERIF} fontSize={38} textAnchor="middle">
						the algebraic cousin: only + and ×
					</text>
					<text x={330} y={900} fill={BLUE} fontFamily={SERIF} fontSize={52} fontWeight={600} textAnchor="end">det</text>
					<text x={350} y={900} fill={BLUE} fontFamily={SERIF} fontSize={52}>
						= <tspan fontStyle="italic">ad</tspan> − <tspan fontStyle="italic">bc</tspan>
					</text>
					<text x={330} y={990} fill={RED} fontFamily={SERIF} fontSize={52} fontWeight={600} textAnchor="end">perm</text>
					<text x={350} y={990} fill={RED} fontFamily={SERIF} fontSize={52}>
						= <tspan fontStyle="italic">ad</tspan> + <tspan fontStyle="italic">bc</tspan>
					</text>
					<text x={540} y={1090} fill={YELLOW} fontFamily={SERIF} fontSize={40} textAnchor="middle">
						VP ≠ VNP
					</text>
				</svg>
			) : null}

			{cap ? (
				<div style={{position: 'absolute', left: 70, right: 70, top: 1540, display: 'flex', justifyContent: 'center'}}>
					<div style={{fontFamily: SANS, fontWeight: 500, fontSize: 50, lineHeight: 1.25, color: INKC, textAlign: 'center', textWrap: 'balance'}}>{cap.text}</div>
				</div>
			) : null}
			<div style={{position: 'absolute', left: 0, right: 0, bottom: 70, textAlign: 'center', fontFamily: SANS, fontWeight: 500, fontSize: 28, letterSpacing: '0.3em', color: 'rgba(232,230,227,0.45)'}}>
				{BRAND.name.toUpperCase()}
			</div>
			{t > total - 1.2 ? <AbsoluteFill style={{background: BG, opacity: ramp(t, total - 1.2, total - 0.2, EASE.in)}} /> : null}
		</AbsoluteFill>
	);
};
