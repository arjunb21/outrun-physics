/**
 * The Riemann hypothesis on one plane: a minimalist vertical Short (1080x1920),
 * in our own clean maths-explainer style (dark background, thin lines, serif
 * maths type, smooth camera). Every curve is computed from the real zeta
 * function (src/riemann/zeta.ts). The narration's beats drive the scene.
 */
import React, {useMemo} from 'react';
import {AbsoluteFill, useCurrentFrame, useVideoConfig} from 'remotion';
import {loadFont as loadCrimson} from '@remotion/google-fonts/CrimsonPro';
import {loadFont as loadInter} from '@remotion/google-fonts/Inter';
import {EASE, ramp} from '../engine/core/motion';
import BRAND from '../brand.json';
import {findZeros, psiExact, psiFromZeros, zeta} from './zeta';
import type {Beat} from './minimalScript';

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

export type MinimalLineT = {id: string; beat: Beat; text: string; start: number; dur: number};
export type MinimalShortProps = {lines: MinimalLineT[]; total: number};

const W = 1080;
const PLANE = {x: 0, y: 380, w: 1080, h: 1080};
type View = {x0: number; x1: number; y0: number; y1: number};
const V_WIDE: View = {x0: -7.5, x1: 3.5, y0: -5.5, y1: 5.5};
const V_LINE: View = {x0: -1.6, x1: 2.6, y0: -2, y1: 29};
const V_TALL: View = {x0: -1.6, x1: 2.6, y0: -3, y1: 52};
const V_HUGE: View = {x0: -1.6, x1: 2.6, y0: -10, y1: 240};
const VIEW: Record<Beat, View> = {plane: V_WIDE, formula: V_WIDE, extend: V_WIDE, trivial: V_WIDE, strip: V_WIDE, walk: V_LINE, zeros: V_LINE, hypothesis: V_TALL, primes: V_TALL, staircase: V_TALL, checked: V_HUGE, proof: V_HUGE};
const lerpView = (a: View, b: View, k: number): View => ({x0: a.x0 + (b.x0 - a.x0) * k, x1: a.x1 + (b.x1 - a.x1) * k, y0: a.y0 + (b.y0 - a.y0) * k, y1: a.y1 + (b.y1 - a.y1) * k});

const niceStep = (span: number, target = 8) => {
	const raw = span / target;
	const p = 10 ** Math.floor(Math.log10(raw));
	return [1, 2, 5, 10].map((m) => m * p).find((s) => s >= raw)!;
};

const Math_: React.FC<{children: React.ReactNode; size: number; color?: string; style?: React.CSSProperties}> = ({children, size, color = INKC, style}) => (
	<div style={{fontFamily: SERIF, fontSize: size, color, lineHeight: 1.2, whiteSpace: 'nowrap', ...style}}>{children}</div>
);
const I: React.FC<{children: React.ReactNode}> = ({children}) => <span style={{fontStyle: 'italic'}}>{children}</span>;
const Sup: React.FC<{children: React.ReactNode}> = ({children}) => <sup style={{fontSize: '0.6em', verticalAlign: '0.8em', lineHeight: 0}}>{children}</sup>;

/** Reveal from left to right (like writing). */
const Write: React.FC<{k: number; children: React.ReactNode; style?: React.CSSProperties}> = ({k, children, style}) => (
	<div style={{clipPath: `inset(-20% ${((1 - Math.max(0, Math.min(1, k))) * 100).toFixed(2)}% -20% -5%)`, opacity: Math.min(1, k * 4), ...style}}>{children}</div>
);

const ZetaSum: React.FC = () => (
	<Math_ size={74}>
		<I>ζ</I>(<I>s</I>) = 1 + <span style={{display: 'inline-block', textAlign: 'center'}}>1/2<Sup><I>s</I></Sup></span> + 1/3<Sup><I>s</I></Sup> + 1/4<Sup><I>s</I></Sup> + ⋯
	</Math_>
);

export const MinimalShort: React.FC<MinimalShortProps> = ({lines, total}) => {
	const frame = useCurrentFrame();
	const {fps} = useVideoConfig();
	const t = frame / fps;
	const zeros = useMemo(() => findZeros(240), []);
	const idx = lines.reduce((acc, l, i) => (t >= l.start - 0.1 ? i : acc), 0);
	const line = lines[idx];
	const beat = line.beat;
	const L = (b: Beat) => lines.find((l) => l.beat === b)!;
	const after = (b: Beat) => t >= L(b).start - 0.1;

	// camera: glide from the previous beat's view over 1.4 s
	const prevView = idx > 0 ? VIEW[lines[idx - 1].beat] : VIEW[beat];
	const view = lerpView(prevView, VIEW[beat], ramp(t, line.start - 0.1, line.start + 1.3, EASE.inOut));
	const sx = PLANE.w / (view.x1 - view.x0);
	const sy = PLANE.h / (view.y1 - view.y0);
	const X = (re: number) => PLANE.x + (re - view.x0) * sx;
	const Y = (im: number) => PLANE.y + PLANE.h - (im - view.y0) * sy;

	// the walk up the critical line: t goes 0 -> 10 during "walk", 10 -> 26.5 during "zeros"
	const walkT = after('zeros') ? 10 + 16.5 * ramp(t, L('zeros').start, L('zeros').start + L('zeros').dur, EASE.soft) : after('walk') ? 10 * ramp(t, L('walk').start + 0.8, L('walk').start + L('walk').dur, EASE.soft) : 0;
	const walking = beat === 'walk' || beat === 'zeros';
	const spiral = useMemo(() => Array.from({length: 1400}, (_, i) => {
		const tt = (i / 1399) * 27;
		const z = zeta([0.5, tt]);
		return {t: tt, re: z[0], im: z[1]};
	}), []);

	const stairsMode = beat === 'primes' || beat === 'staircase';
	const planeAmt = stairsMode ? 1 - ramp(t, L('primes').start + 0.3, L('primes').start + 1.3, EASE.inOut) : beat === 'checked' ? ramp(t, L('checked').start - 0.1, L('checked').start + 0.9, EASE.inOut) : 1;
	const stairsAmt = 1 - planeAmt;

	// grid
	const stepX = niceStep(view.x1 - view.x0, 6);
	const stepY = niceStep(view.y1 - view.y0, 8);
	const gx: number[] = [];
	for (let v = Math.ceil(view.x0 / stepX) * stepX; v <= view.x1; v += stepX) gx.push(+v.toFixed(6));
	const gy: number[] = [];
	for (let v = Math.ceil(view.y0 / stepY) * stepY; v <= view.y1; v += stepY) gy.push(+v.toFixed(6));
	const planeIn = ramp(t, 0.2, 1.6, EASE.inOut);

	const shown = zeros.filter((g) => g <= (beat === 'walk' || beat === 'zeros' ? walkT : beat === 'hypothesis' || beat === 'primes' || beat === 'staircase' ? 52 : 240));
	const sPoint = beat === 'plane' ? {re: 1.6 + 0.9 * Math.cos(t * 0.7), im: 1.5 + 1.2 * Math.sin(t * 0.9)} : beat === 'formula' || beat === 'extend' ? {re: 2, im: 1.5} : null;

	// the output plane (inset) for the walk
	const inset = {x: 620, y: PLANE.y + PLANE.h - 450, w: 420, h: 420};
	const ix = (re: number) => inset.x + ((re + 1.8) / 5.2) * inset.w;
	const iy = (im: number) => inset.y + inset.h / 2 - (im / 5.2) * inset.w;
	const insetAmt = walking ? ramp(t, L('walk').start + 0.4, L('walk').start + 1.2, EASE.out) : beat === 'hypothesis' ? 1 - ramp(t, L('hypothesis').start, L('hypothesis').start + 0.8, EASE.in) : 0;
	const trail = spiral.filter((p) => p.t <= walkT);
	const lastZero = zeros.filter((g) => g <= walkT).pop();
	const flash = lastZero !== undefined ? Math.max(0, 1 - (walkT - lastZero) / 1.6) : 0;

	// the prime staircase plane
	const SX1 = 40;
	const SY1 = 44;
	const qx = (v: number) => 90 + (v / SX1) * 920;
	const qy = (v: number) => PLANE.y + PLANE.h - 80 - (v / SY1) * 900;
	const stairs = useMemo(() => {
		let d = `M ${qx(0)} ${qy(0)}`;
		let prev = 0;
		for (let v = 0.01; v <= SX1; v += 0.02) {
			const p = psiExact(v);
			if (p !== prev) d += ` L ${qx(v)} ${qy(prev)} L ${qx(v)} ${qy(p)}`;
			prev = p;
		}
		return d + ` L ${qx(SX1)} ${qy(prev)}`;
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, []);
	const K = beat === 'staircase' ? 100 * ramp(t, L('staircase').start + 0.3, L('staircase').start + L('staircase').dur * 0.75, (x: number) => x * x) : 0;
	const waves = beat === 'staircase' ? Array.from({length: 600}, (_, i) => {
		const v = 1.2 + (i / 599) * (SX1 - 1.2);
		return `${i ? 'L' : 'M'} ${qx(v).toFixed(1)} ${qy(Math.max(-2, Math.min(SY1, psiFromZeros(v, zeros, K)))).toFixed(1)}`;
	}).join(' ') : '';
	const stairsDraw = ramp(t, L('primes').start + 0.8, L('primes').start + L('primes').dur, EASE.inOut);

	// captions: whole short phrases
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

	// the line at the top: the formula, then what each beat is about
	const top = (() => {
		const k = (b: Beat, a = 0.1, d = 1.4) => ramp(t, L(b).start + a, L(b).start + a + d, EASE.inOut);
		if (beat === 'plane')
			return (
				<Write k={ramp(t, 1.2, 2.6, EASE.inOut)}>
					<Math_ size={70}>
						<I>s</I> = <I>σ</I> + <I>i t</I>
					</Math_>
				</Write>
			);
		if (beat === 'formula' || beat === 'extend' || beat === 'trivial' || beat === 'strip' || beat === 'walk' || beat === 'zeros')
			return (
				<Write k={after('formula') ? k('formula', 0.2, 2.2) : 0}>
					<ZetaSum />
				</Write>
			);
		if (beat === 'hypothesis')
			return (
				<Write k={k('hypothesis', 0.3, 1.8)}>
					<Math_ size={58} color={YELLOW}>
						every non-trivial zero:  Re(<I>s</I>) = ½
					</Math_>
				</Write>
			);
		if (beat === 'primes' || beat === 'staircase')
			return (
				<Write k={k('primes', 0.2, 1.8)}>
					<Math_ size={64}>
						<I>ζ</I>(<I>s</I>) = ∏<sub style={{fontSize: '0.45em'}}>
							<I>p</I> prime
						</sub>{' '}
						1 / (1 − <I>p</I>
						<Sup>
							−<I>s</I>
						</Sup>
						)
					</Math_>
				</Write>
			);
		if (beat === 'checked')
			return (
				<Write k={k('checked', 0.2, 1.4)}>
					<Math_ size={58}>
						10<Sup>13</Sup>+ zeros checked: all on the line
					</Math_>
				</Write>
			);
		return (
			<Write k={k('proof', 0.2, 1.6)}>
				<Math_ size={50} style={{textAlign: 'center'}}>
					Nov 2026: a proof made with Claude,
					<br />
					checked by computer. Understanding: in progress.
				</Math_>
			</Write>
		);
	})();

	return (
		<AbsoluteFill style={{background: BG}}>
			<div style={{position: 'absolute', left: 0, right: 0, top: 150, height: 200, display: 'flex', alignItems: 'center', justifyContent: 'center'}}>{top}</div>

			{/* the complex plane */}
			<svg width={W} height={1920} style={{position: 'absolute', inset: 0, opacity: planeAmt}}>
				<defs>
					<clipPath id="plane">
						<rect x={PLANE.x} y={PLANE.y} width={PLANE.w} height={PLANE.h} />
					</clipPath>
				</defs>
				<g clipPath="url(#plane)" opacity={planeIn}>
					{gx.map((v) => (
						<line key={`gx${v}`} x1={X(v)} x2={X(v)} y1={PLANE.y} y2={PLANE.y + PLANE.h} stroke={GRID} strokeWidth={v === 0 ? 0 : 2} />
					))}
					{gy.map((v) => (
						<line key={`gy${v}`} x1={PLANE.x} x2={PLANE.x + PLANE.w} y1={Y(v)} y2={Y(v)} stroke={GRID} strokeWidth={v === 0 ? 0 : 2} />
					))}
					{/* the region where the sum works (Re > 1), then the whole plane */}
					{after('extend') && (beat === 'extend' || beat === 'trivial') ? (
						<>
							<rect x={X(1)} y={PLANE.y} width={PLANE.x + PLANE.w - X(1)} height={PLANE.h} fill={BLUE} opacity={0.16 * ramp(t, L('extend').start + 0.4, L('extend').start + 1.4, EASE.out) * (1 - ramp(t, L('extend').start + L('extend').dur * 0.45, L('extend').start + L('extend').dur * 0.65, EASE.inOut))} />
							<rect x={PLANE.x} y={PLANE.y} width={PLANE.w} height={PLANE.h} fill={BLUE} opacity={0.1 * ramp(t, L('extend').start + L('extend').dur * 0.45, L('extend').start + L('extend').dur * 0.7, EASE.inOut) * (beat === 'trivial' ? 1 - ramp(t, L('trivial').start, L('trivial').start + 1, EASE.in) : 1)} />
						</>
					) : null}
					{/* the critical strip */}
					{after('strip') ? <rect x={X(0)} y={PLANE.y} width={X(1) - X(0)} height={PLANE.h} fill={YELLOW} opacity={0.1 * ramp(t, L('strip').start + 0.2, L('strip').start + 1.2, EASE.out)} /> : null}
					{after('strip') ? (
						<>
							<line x1={X(0)} x2={X(0)} y1={PLANE.y} y2={PLANE.y + PLANE.h} stroke={YELLOW} strokeWidth={2} strokeDasharray="10 12" opacity={0.6 * ramp(t, L('strip').start + 0.2, L('strip').start + 1.2, EASE.out)} />
							<line x1={X(1)} x2={X(1)} y1={PLANE.y} y2={PLANE.y + PLANE.h} stroke={YELLOW} strokeWidth={2} strokeDasharray="10 12" opacity={0.6 * ramp(t, L('strip').start + 0.2, L('strip').start + 1.2, EASE.out)} />
						</>
					) : null}
					{/* the critical line */}
					{after('walk') ? <line x1={X(0.5)} x2={X(0.5)} y1={PLANE.y + PLANE.h} y2={PLANE.y + PLANE.h - PLANE.h * ramp(t, L('walk').start, L('walk').start + 1.2, EASE.inOut)} stroke={YELLOW} strokeWidth={after('hypothesis') ? 5 : 3} opacity={0.9} /> : null}
					{/* axes */}
					<line x1={PLANE.x} x2={PLANE.x + PLANE.w} y1={Y(0)} y2={Y(0)} stroke={INKC} strokeWidth={2.5} opacity={0.85} />
					<line x1={X(0)} x2={X(0)} y1={PLANE.y} y2={PLANE.y + PLANE.h} stroke={INKC} strokeWidth={2.5} opacity={0.85} />
					{gx.filter((v) => v !== 0).map((v) => (
						<text key={`lx${v}`} x={X(v)} y={Y(0) + 38} fill={INKC} opacity={0.7} fontFamily={SERIF} fontSize={30} textAnchor="middle">
							{v}
						</text>
					))}
					{gy.filter((v) => v !== 0).map((v) => (
						<text key={`ly${v}`} x={X(0) - 14} y={Y(v) + 10} fill={INKC} opacity={0.7} fontFamily={SERIF} fontSize={30} textAnchor="end">
							{v}
							<tspan fontStyle="italic">i</tspan>
						</text>
					))}
					{/* the pole at s = 1 */}
					{after('extend') && beat !== 'plane' ? (
						<g opacity={ramp(t, L('extend').start + L('extend').dur * 0.7, L('extend').start + L('extend').dur * 0.85, EASE.out) * (VIEW[beat] === V_WIDE ? 1 : 0)}>
							<path d={`M ${X(1) - 14} ${Y(0) - 14} L ${X(1) + 14} ${Y(0) + 14} M ${X(1) - 14} ${Y(0) + 14} L ${X(1) + 14} ${Y(0) - 14}`} stroke={RED} strokeWidth={5} />
							<text x={X(1) + 20} y={Y(0) - 22} fill={RED} fontFamily={SERIF} fontStyle="italic" fontSize={34}>
								s = 1
							</text>
						</g>
					) : null}
					{/* trivial zeros */}
					{after('trivial')
						? [-2, -4, -6].map((v, i) => (
								<g key={v} opacity={ramp(t, L('trivial').start + 1.2 + i * 0.6, L('trivial').start + 1.6 + i * 0.6, EASE.out) * (VIEW[beat] === V_WIDE ? 1 : 1 - ramp(t, line.start, line.start + 0.6, EASE.in))}>
									<circle cx={X(v)} cy={Y(0)} r={12} fill={RED} />
									<text x={X(v)} y={Y(0) - 26} fill={RED} fontFamily={SERIF} fontSize={34} textAnchor="middle">
										{v}
									</text>
								</g>
							))
						: null}
					{/* the moving point s */}
					{sPoint ? (
						<g opacity={ramp(t, 1.2, 1.8, EASE.out)}>
							<circle cx={X(sPoint.re)} cy={Y(sPoint.im)} r={13} fill={YELLOW} />
							<text x={X(sPoint.re) + 22} y={Y(sPoint.im) - 18} fill={YELLOW} fontFamily={SERIF} fontStyle="italic" fontSize={46}>
								s
							</text>
						</g>
					) : null}
					{walking ? (
						<g>
							<circle cx={X(0.5)} cy={Y(walkT)} r={13} fill={YELLOW} />
							<text x={X(0.5) - 24} y={Y(walkT) + 12} fill={YELLOW} fontFamily={SERIF} fontSize={36} textAnchor="end">
								<tspan fontStyle="italic">s</tspan> = ½ + {walkT.toFixed(2)}
								<tspan fontStyle="italic">i</tspan>
							</text>
						</g>
					) : null}
					{/* zeros on the critical line */}
					{after('walk')
						? shown.map((g, i) => (
								<g key={g}>
									<circle cx={X(0.5)} cy={Y(g)} r={beat === 'checked' || beat === 'proof' ? 6 : 11} fill={BG} stroke={INKC} strokeWidth={4} />
									{i < 3 && (beat === 'zeros' || beat === 'hypothesis') ? (
										<text x={X(0.5) + 24} y={Y(g) + 11} fill={INKC} fontFamily={SERIF} fontSize={32} textAnchor="start">
											½ + {g.toFixed(2)}
											<tspan fontStyle="italic">i</tspan>
										</text>
									) : null}
								</g>
							))
						: null}
				</g>
				{/* the output plane: zeta(s) as s walks up the line */}
				{insetAmt > 0.01 ? (
					<g opacity={insetAmt}>
						<rect x={inset.x} y={inset.y} width={inset.w} height={inset.h} rx={18} fill={BG} stroke="rgba(232,230,227,0.35)" strokeWidth={2} />
						<line x1={inset.x} x2={inset.x + inset.w} y1={iy(0)} y2={iy(0)} stroke={INKC} strokeWidth={1.5} opacity={0.5} />
						<line x1={ix(0)} x2={ix(0)} y1={inset.y} y2={inset.y + inset.h} stroke={INKC} strokeWidth={1.5} opacity={0.5} />
						<path d={trail.map((p, i) => `${i ? 'L' : 'M'} ${ix(p.re).toFixed(1)} ${iy(p.im).toFixed(1)}`).join(' ')} fill="none" stroke={BLUE} strokeWidth={3.5} />
						{trail.length ? <circle cx={ix(trail[trail.length - 1].re)} cy={iy(trail[trail.length - 1].im)} r={9} fill={BLUE} /> : null}
						<circle cx={ix(0)} cy={iy(0)} r={10 + 30 * flash} fill="none" stroke={INKC} strokeWidth={3} opacity={0.3 + 0.7 * flash} />
						<text x={inset.x + 18} y={inset.y + 44} fill={BLUE} fontFamily={SERIF} fontSize={38}>
							<tspan fontStyle="italic">ζ</tspan>(<tspan fontStyle="italic">s</tspan>)
						</text>
						<text x={ix(0) + 12} y={iy(0) + 36} fill={INKC} fontFamily={SERIF} fontSize={28} opacity={0.8}>
							0
						</text>
					</g>
				) : null}
			</svg>

			{/* the prime staircase */}
			{stairsAmt > 0.01 ? (
				<svg width={W} height={1920} style={{position: 'absolute', inset: 0, opacity: stairsAmt}}>
					<line x1={qx(0)} x2={qx(SX1)} y1={qy(0)} y2={qy(0)} stroke={INKC} strokeWidth={2.5} />
					<line x1={qx(0)} x2={qx(0)} y1={qy(0)} y2={qy(SY1)} stroke={INKC} strokeWidth={2.5} />
					{[2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37].map((p) => (
						<text key={p} x={qx(p)} y={qy(0) + 40} fill={INKC} opacity={0.75} fontFamily={SERIF} fontSize={28} textAnchor="middle">
							{p}
						</text>
					))}
					<path d={stairs} fill="none" stroke={YELLOW} strokeWidth={5} pathLength={1} strokeDasharray={1} strokeDashoffset={1 - stairsDraw} />
					{waves ? <path d={waves} fill="none" stroke={BLUE} strokeWidth={4} /> : null}
					<text x={qx(0) + 20} y={qy(SY1) + 10} fill={YELLOW} fontFamily={SERIF} fontSize={36}>
						the primes, as a staircase
					</text>
					{beat === 'staircase' ? (
						<text x={qx(0) + 20} y={qy(SY1) + 60} fill={BLUE} fontFamily={SERIF} fontSize={36}>
							waves from {Math.floor(K)} zeros
						</text>
					) : null}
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
