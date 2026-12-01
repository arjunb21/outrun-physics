/**
 * "The Riemann hypothesis in 60 seconds": a vertical Short (1080x1920) in a
 * neon synthwave look. Every graph is computed from the real zeta function
 * (src/riemann/zeta.ts): the zeros on the critical line, the zeta spiral
 * zeta(1/2 + it), and Riemann's explicit formula rebuilding the prime
 * staircase from the zeros. Narration timing comes from the recorded voice.
 */
import React, {useMemo} from 'react';
import {AbsoluteFill, useCurrentFrame, useVideoConfig} from 'remotion';
import {loadFont as loadOrbitron} from '@remotion/google-fonts/Orbitron';
import {loadFont as loadRajdhani} from '@remotion/google-fonts/Rajdhani';
import {EASE, ramp} from '../engine/core/motion';
import {LogoMark} from '../engine/brand/Brand';
import BRAND from '../brand.json';
import {findZeros, primesUpTo, psiExact, psiFromZeros, zetaPath} from './zeta';
import type {Panel} from './script';

const orbitron = loadOrbitron('normal', {weights: ['500', '700', '900'], subsets: ['latin']});
const rajdhani = loadRajdhani('normal', {weights: ['500', '600', '700'], subsets: ['latin']});
const HEAD = orbitron.fontFamily;
const BODY = rajdhani.fontFamily;

const CYAN = '#5fe3ff';
const PINK = '#ff4fd8';
const GOLD = '#ffd166';
const WHITE = '#f4f0ff';
const glow = (c: string, r = 18) => `drop-shadow(0 0 ${r * 0.4}px ${c}) drop-shadow(0 0 ${r}px ${c})`;

export type ShortLine = {id: string; panel: Panel; text: string; start: number; dur: number};
export type RiemannShortProps = {lines: ShortLine[]; total: number};

const W = 1080;
const PANEL = {x: 40, y: 330, w: 1000, h: 1000};

// ---------------- background ----------------
const Backdrop: React.FC<{t: number}> = ({t}) => {
	const horizon = 1560;
	return (
		<AbsoluteFill style={{background: 'radial-gradient(ellipse at 50% 35%, #2a0a52 0%, #12052b 45%, #05010f 100%)'}}>
			<svg width={W} height={1920} style={{position: 'absolute', inset: 0}}>
				<defs>
					<linearGradient id="sun" x1="0" x2="0" y1="0" y2="1">
						<stop offset="0" stopColor="#ffe36e" />
						<stop offset="0.55" stopColor="#ff7a59" />
						<stop offset="1" stopColor="#ff2fa8" />
					</linearGradient>
					<clipPath id="sunclip">
						<rect x={0} y={0} width={W} height={horizon} />
					</clipPath>
				</defs>
				{/* stars */}
				{Array.from({length: 70}, (_, i) => (
					<circle key={i} cx={(i * 397) % W} cy={(i * 251) % 1500} r={1 + (i % 3) * 0.7} fill="#fff" opacity={0.25 + 0.35 * Math.abs(Math.sin(t * 0.8 + i))} />
				))}
				{/* the striped synthwave sun */}
				<g clipPath="url(#sunclip)" opacity={0.55}>
					<circle cx={W / 2} cy={horizon} r={300} fill="url(#sun)" />
					{Array.from({length: 9}, (_, i) => (
						<rect key={i} x={0} y={horizon - 150 + i * 18 + ((t * 12) % 18)} width={W} height={3 + i * 1.2} fill="#12052b" />
					))}
				</g>
				{/* the moving grid */}
				<rect x={0} y={horizon} width={W} height={1920 - horizon} fill="#0a0220" />
				{Array.from({length: 25}, (_, i) => {
					const x = (i - 12) * 120;
					return <line key={`v${i}`} x1={W / 2 + x * 0.15} y1={horizon} x2={W / 2 + x * 2.6} y2={1920} stroke={PINK} strokeWidth={2} opacity={0.45} />;
				})}
				{Array.from({length: 10}, (_, i) => {
					const u = ((i + ((t * 0.9) % 1)) / 10) ** 2;
					return <line key={`h${i}`} x1={0} x2={W} y1={horizon + u * (1920 - horizon)} y2={horizon + u * (1920 - horizon)} stroke={PINK} strokeWidth={2} opacity={0.15 + 0.5 * u} />;
				})}
				<line x1={0} x2={W} y1={horizon} y2={horizon} stroke={PINK} strokeWidth={3} style={{filter: glow(PINK, 10)}} />
			</svg>
		</AbsoluteFill>
	);
};

// ---------------- panels ----------------
/** The complex plane around the critical strip, showing zeros up to height `top`. */
const CriticalPlane: React.FC<{zeros: number[]; t: number; top: number; shown: number; label?: string; strip?: boolean}> = ({zeros, t, top, shown, label, strip = true}) => {
	const {x, y, w, h} = PANEL;
	const re0 = -1.2;
	const re1 = 2.2;
	const X = (re: number) => x + ((re - re0) / (re1 - re0)) * w;
	const Y = (im: number) => y + h - (im / top) * h;
	return (
		<svg width={W} height={1920} style={{position: 'absolute', inset: 0}}>
			{strip ? <rect x={X(0)} y={y} width={X(1) - X(0)} height={h} fill={PINK} opacity={0.1} /> : null}
			<line x1={X(re0)} x2={X(re1)} y1={y + h} y2={y + h} stroke={WHITE} strokeWidth={2} opacity={0.5} />
			<line x1={X(0)} x2={X(0)} y1={y} y2={y + h} stroke={WHITE} strokeWidth={2} opacity={0.35} />
			<line x1={X(1)} x2={X(1)} y1={y} y2={y + h} stroke={WHITE} strokeWidth={2} opacity={0.2} strokeDasharray="10 10" />
			<line x1={X(0.5)} x2={X(0.5)} y1={y} y2={y + h} stroke={CYAN} strokeWidth={5} style={{filter: glow(CYAN, 14)}} />
			{[0, 0.5, 1].map((r) => (
				<text key={r} x={X(r)} y={y + h + 44} fill={WHITE} fontFamily={BODY} fontSize={34} fontWeight={600} textAnchor="middle" opacity={0.7}>
					{r === 0.5 ? '½' : r}
				</text>
			))}
			{zeros
				.filter((g) => g < top)
				.slice(0, Math.floor(shown))
				.map((g, i) => {
					const age = shown - i;
					const pop = Math.min(1, age * 2);
					return (
						<g key={g}>
							<circle cx={X(0.5)} cy={Y(g)} r={14 * pop + 4 * Math.sin(t * 4 + i) ** 2} fill={GOLD} style={{filter: glow(GOLD, 16)}} />
							{i < 4 ? (
								<text x={X(0.5) + 34} y={Y(g) + 10} fill={GOLD} fontFamily={BODY} fontSize={30} fontWeight={600} opacity={pop * 0.9}>
									½ + {g.toFixed(2)}i
								</text>
							) : null}
						</g>
					);
				})}
			{label ? (
				<text x={X(0.5)} y={y - 22} fill={CYAN} fontFamily={HEAD} fontSize={40} fontWeight={700} textAnchor="middle" style={{filter: glow(CYAN, 8)}}>
					{label}
				</text>
			) : null}
		</svg>
	);
};

const PrimeGrid: React.FC<{u: number}> = ({u}) => {
	const primes = useMemo(() => new Set(primesUpTo(100)), []);
	const list = useMemo(() => primesUpTo(100), []);
	const lit = Math.floor(u * list.length * 1.15);
	const cell = 84;
	const x0 = (W - cell * 10) / 2;
	const y0 = PANEL.y + 60;
	return (
		<AbsoluteFill>
			{Array.from({length: 100}, (_, i) => {
				const n = i + 1;
				const isP = primes.has(n);
				const on = isP && list.indexOf(n) < lit;
				return (
					<div
						key={n}
						style={{
							position: 'absolute',
							left: x0 + (i % 10) * cell,
							top: y0 + Math.floor(i / 10) * cell,
							width: cell - 10,
							height: cell - 10,
							borderRadius: 14,
							display: 'flex',
							alignItems: 'center',
							justifyContent: 'center',
							fontFamily: BODY,
							fontWeight: 700,
							fontSize: 40,
							color: on ? '#1a0630' : 'rgba(244,240,255,0.35)',
							background: on ? GOLD : 'rgba(255,255,255,0.04)',
							boxShadow: on ? `0 0 22px ${GOLD}` : 'none',
							border: `2px solid ${on ? GOLD : 'rgba(255,255,255,0.08)'}`,
						}}
					>
						{n}
					</div>
				);
			})}
			<div style={{position: 'absolute', left: 0, right: 0, top: y0 + cell * 10 + 30, textAlign: 'center', fontFamily: HEAD, fontWeight: 700, fontSize: 46, color: GOLD, filter: glow(GOLD, 8)}}>
				{Math.min(lit, 25)} PRIMES BELOW 100
			</div>
		</AbsoluteFill>
	);
};

const Formula: React.FC<{u: number}> = ({u}) => {
	const terms = ['1', '+ ¹⁄₂ˢ', '+ ¹⁄₃ˢ', '+ ¹⁄₄ˢ', '+ …'];
	const shown = Math.floor(ramp(u, 0.1, 0.55, EASE.soft) * terms.length + 0.001);
	const k2 = ramp(u, 0.6, 0.75, EASE.out);
	return (
		<AbsoluteFill style={{alignItems: 'center', justifyContent: 'center', top: -120}}>
			<div style={{fontFamily: HEAD, fontWeight: 900, fontSize: 64, color: PINK, letterSpacing: '0.12em', filter: glow(PINK, 10), marginBottom: 40}}>1859 · RIEMANN</div>
			<div style={{fontFamily: BODY, fontWeight: 700, fontSize: 92, color: WHITE, filter: glow(CYAN, 10), whiteSpace: 'nowrap'}}>
				ζ(s) = {terms.slice(0, shown).join(' ')}
			</div>
			<div style={{marginTop: 50, fontFamily: BODY, fontWeight: 600, fontSize: 60, color: GOLD, opacity: k2, transform: `translateY(${(1 - k2) * 30}px)`, filter: glow(GOLD, 8), whiteSpace: 'nowrap'}}>
				= ∏ over primes  1 / (1 − p⁻ˢ)
			</div>
			<div style={{marginTop: 30, fontFamily: HEAD, fontWeight: 700, fontSize: 40, color: WHITE, opacity: k2 * 0.85, letterSpacing: '0.08em'}}>THE PRIMES ARE INSIDE</div>
		</AbsoluteFill>
	);
};

const Spiral: React.FC<{u: number; zeros: number[]; t: number}> = ({u, zeros, t}) => {
	const T = 40;
	const path = useMemo(() => zetaPath(T, 1600), []);
	const {x, y, w, h} = PANEL;
	const re0 = -2;
	const re1 = 3.4;
	const S = w / (re1 - re0);
	const cx = x - re0 * S;
	const cy = y + h / 2;
	const tNow = ramp(u, 0.02, 0.97, EASE.soft) * T;
	const pts = path.filter((p) => p.t <= tNow);
	const d = pts.map((p, i) => `${i ? 'L' : 'M'} ${(cx + p.re * S).toFixed(1)} ${(cy - p.im * S).toFixed(1)}`).join(' ');
	const head = pts[pts.length - 1] ?? path[0];
	const passed = zeros.filter((g) => g <= tNow);
	const last = passed[passed.length - 1];
	const flash = last !== undefined ? Math.max(0, 1 - (tNow - last) / 1.2) : 0;
	return (
		<svg width={W} height={1920} style={{position: 'absolute', inset: 0}}>
			<line x1={x} x2={x + w} y1={cy} y2={cy} stroke={WHITE} strokeWidth={2} opacity={0.35} />
			<line x1={cx} x2={cx} y1={y} y2={y + h} stroke={WHITE} strokeWidth={2} opacity={0.35} />
			<path d={d} fill="none" stroke={CYAN} strokeWidth={4} style={{filter: glow(CYAN, 10)}} />
			<circle cx={cx} cy={cy} r={16 + 50 * flash} fill="none" stroke={GOLD} strokeWidth={5} opacity={0.4 + 0.6 * flash} style={{filter: glow(GOLD, 12)}} />
			<circle cx={cx} cy={cy} r={7} fill={GOLD} />
			<circle cx={cx + head.re * S} cy={cy - head.im * S} r={12} fill={WHITE} style={{filter: glow(CYAN, 12)}} />
			<text x={x + 10} y={y + 40} fill={CYAN} fontFamily={HEAD} fontSize={38} fontWeight={700} style={{filter: glow(CYAN, 6)}}>
				ζ(½ + {tNow.toFixed(1)}i)
			</text>
			<text x={x + w - 10} y={y + 40} fill={GOLD} fontFamily={HEAD} fontSize={38} fontWeight={700} textAnchor="end" style={{filter: glow(GOLD, 6)}}>
				ZEROS HIT: {passed.length}
			</text>
			<text x={cx + 24} y={cy + 50} fill={GOLD} fontFamily={BODY} fontSize={32} fontWeight={600} opacity={0.85}>
				0
			</text>
		</svg>
	);
};

const MusicOfPrimes: React.FC<{K: number; zeros: number[]; badge?: string; badgeAmt?: number}> = ({K, zeros, badge, badgeAmt = 0}) => {
	const {x, y, w, h} = PANEL;
	const x0 = 1.5;
	const x1 = 40;
	const yMax = 44;
	const X = (v: number) => x + ((v - x0) / (x1 - x0)) * w;
	const Y = (v: number) => y + h - 80 - (v / yMax) * (h - 160);
	const stairs = useMemo(() => {
		let d = '';
		let prev = psiExact(x0);
		d += `M ${X(x0)} ${Y(prev)}`;
		for (let v = x0; v <= x1; v += 0.02) {
			const p = psiExact(v);
			if (p !== prev) d += ` L ${X(v)} ${Y(prev)} L ${X(v)} ${Y(p)}`;
			prev = p;
		}
		return d + ` L ${X(x1)} ${Y(prev)}`;
		// eslint-disable-next-line react-hooks/exhaustive-deps
	}, []);
	const curve = Array.from({length: 700}, (_, i) => {
		const v = x0 + (i / 699) * (x1 - x0);
		return `${i ? 'L' : 'M'} ${X(v).toFixed(1)} ${Y(Math.max(-2, Math.min(yMax + 2, psiFromZeros(v, zeros, K)))).toFixed(1)}`;
	}).join(' ');
	return (
		<svg width={W} height={1920} style={{position: 'absolute', inset: 0}}>
			<line x1={x} x2={x + w} y1={Y(0)} y2={Y(0)} stroke={WHITE} strokeWidth={2} opacity={0.4} />
			<path d={stairs} fill="none" stroke={GOLD} strokeWidth={9} opacity={0.85} style={{filter: glow(GOLD, 10)}} />
			<path d={curve} fill="none" stroke={CYAN} strokeWidth={4} style={{filter: glow(CYAN, 10)}} />
			{[2, 3, 5, 7, 11, 13, 17, 19, 23, 29, 31, 37].map((p) => (
				<text key={p} x={X(p)} y={Y(0) + 42} fill={GOLD} fontFamily={BODY} fontSize={28} fontWeight={700} textAnchor="middle" opacity={0.8}>
					{p}
				</text>
			))}
			<text x={x + 10} y={y + 40} fill={CYAN} fontFamily={HEAD} fontSize={40} fontWeight={700} style={{filter: glow(CYAN, 6)}}>
				ZEROS ADDED: {Math.floor(K)}
			</text>
			<text x={x + 10} y={y + 90} fill={GOLD} fontFamily={BODY} fontSize={34} fontWeight={600} opacity={0.85}>
				gold: the prime staircase
			</text>
			{badge ? (
				<g opacity={badgeAmt} transform={`translate(${W / 2} ${y + h * 0.42}) scale(${0.8 + 0.2 * badgeAmt})`}>
					<rect x={-430} y={-70} width={860} height={120} rx={60} fill="#12052b" stroke={PINK} strokeWidth={4} style={{filter: glow(PINK, 10)}} />
					<text x={0} y={12} fill={WHITE} fontFamily={HEAD} fontSize={44} fontWeight={700} textAnchor="middle">
						{badge}
					</text>
				</g>
			) : null}
		</svg>
	);
};

const Counter: React.FC<{u: number; value: number; label: string; sub: string; color: string; tag?: string}> = ({u, value, label, sub, color, tag}) => {
	const k = ramp(u, 0.05, 0.6, EASE.out);
	const n = Math.round(value * k);
	const check = ramp(u, 0.62, 0.72, EASE.back);
	return (
		<AbsoluteFill style={{alignItems: 'center', justifyContent: 'center', top: -120}}>
			{tag ? <div style={{fontFamily: HEAD, fontWeight: 900, fontSize: 56, color: PINK, letterSpacing: '0.12em', filter: glow(PINK, 10), marginBottom: 30}}>{tag}</div> : null}
			<div style={{fontFamily: HEAD, fontWeight: 900, fontSize: Math.min(96, 1250 / (value.toLocaleString('en-US').length + 1)), color, filter: glow(color, 14), fontVariantNumeric: 'tabular-nums', whiteSpace: 'nowrap'}}>{n.toLocaleString('en-US')}{k >= 1 ? '+' : ''}</div>
			<div style={{fontFamily: HEAD, fontWeight: 700, fontSize: 50, color: WHITE, marginTop: 16, letterSpacing: '0.06em'}}>{label}</div>
			<div style={{marginTop: 50, transform: `scale(${check})`, fontFamily: HEAD, fontWeight: 900, fontSize: 58, color: '#1a0630', background: CYAN, borderRadius: 999, padding: '14px 44px', boxShadow: `0 0 40px ${CYAN}`}}>✓ {sub}</div>
		</AbsoluteFill>
	);
};

const CodeRain: React.FC<{t: number}> = ({t}) => (
	<svg width={W} height={1920} style={{position: 'absolute', inset: 0, opacity: 0.35}}>
		{Array.from({length: 60}, (_, i) => {
			const col = i % 12;
			const speed = 120 + ((i * 37) % 90);
			const yy = ((t * speed + i * 211) % 1400) + 200;
			return <rect key={i} x={40 + col * 85} y={yy} width={20 + ((i * 53) % 50)} height={10} rx={5} fill={i % 3 ? CYAN : PINK} />;
		})}
	</svg>
);

const Why: React.FC<{u: number; zeros: number[]; t: number}> = ({u, zeros, t}) => (
	<AbsoluteFill>
		<div style={{opacity: 0.35}}>
			<CriticalPlane zeros={zeros} t={t} top={60} shown={14} strip />
		</div>
		<AbsoluteFill style={{alignItems: 'center', justifyContent: 'center', top: -120}}>
			<div style={{fontFamily: HEAD, fontWeight: 900, fontSize: 200, color: PINK, filter: glow(PINK, 20), transform: `scale(${0.8 + 0.2 * ramp(u, 0, 0.3, EASE.back)})`}}>WHY?</div>
			<div style={{fontFamily: HEAD, fontWeight: 700, fontSize: 46, color: WHITE, marginTop: 20, letterSpacing: '0.06em'}}>CHECKED ✓ · UNDERSTOOD ?</div>
		</AbsoluteFill>
	</AbsoluteFill>
);

const EndCard: React.FC<{u: number}> = ({u}) => (
	<AbsoluteFill style={{alignItems: 'center', justifyContent: 'center', top: -120}}>
		<LogoMark size={260} progress={ramp(u, 0, 0.5, EASE.inOut)} orbitAngle={-0.6 + u * 2} />
		<div style={{fontFamily: HEAD, fontWeight: 900, fontSize: 72, color: WHITE, marginTop: 30, letterSpacing: '0.12em', filter: glow(CYAN, 10)}}>{BRAND.name.toUpperCase()}</div>
		<div style={{fontFamily: HEAD, fontWeight: 700, fontSize: 50, color: GOLD, marginTop: 24, filter: glow(GOLD, 8)}}>FOLLOW FOR MORE</div>
	</AbsoluteFill>
);

// ---------------- captions ----------------
const chunks = (l: ShortLine) => {
	const parts: string[] = [];
	let cur = '';
	for (const w of l.text.split(/\s+/)) {
		if (cur && (cur + ' ' + w).length > 22) {
			parts.push(cur);
			cur = w;
		} else cur = cur ? `${cur} ${w}` : w;
	}
	if (cur) parts.push(cur);
	const total = parts.reduce((s, p) => s + p.length, 0);
	let t = l.start;
	return parts.map((p) => {
		const d = (l.dur * p.length) / total;
		const c = {start: t, end: t + d, text: p};
		t += d;
		return c;
	});
};

export const RiemannShort: React.FC<RiemannShortProps> = ({lines}) => {
	const frame = useCurrentFrame();
	const {fps} = useVideoConfig();
	const t = frame / fps;
	const zeros = useMemo(() => findZeros(240), []);
	const caps = useMemo(() => lines.flatMap(chunks), [lines]);
	const idx = lines.reduce((acc, l, i) => (t >= l.start - 0.05 ? i : acc), 0);
	const line = lines[idx];
	const u = Math.max(0, Math.min(1, (t - line.start) / Math.max(0.1, (lines[idx + 1]?.start ?? line.start + line.dur + 1.5) - line.start)));
	const fadeIn = ramp(t, line.start - 0.05, line.start + 0.3, EASE.out);
	const cap = caps.find((c) => t >= c.start && t < c.end + 0.15);
	let panel: React.ReactNode = null;
	switch (line.panel) {
		case 'line':
			panel = <CriticalPlane zeros={zeros} t={t} top={60} shown={ramp(u, 0, 0.85, EASE.soft) * 14} label="Re(s) = ½" />;
			break;
		case 'primes':
			panel = <PrimeGrid u={ramp(u, 0.05, 0.85, EASE.soft)} />;
			break;
		case 'formula':
			panel = <Formula u={u} />;
			break;
		case 'spiral':
			panel = <Spiral u={u} zeros={zeros} t={t} />;
			break;
		case 'hypothesis':
			panel = <CriticalPlane zeros={zeros} t={t} top={120 - 60 * (1 - ramp(u, 0, 1, EASE.inOut))} shown={30} label={u > 0.55 ? 'THE RIEMANN HYPOTHESIS' : 'EVERY ZERO ON THIS LINE?'} />;
			break;
		case 'music': {
			const K = 100 * ramp(u, 0.08, 0.92, (x: number) => x * x);
			panel = <MusicOfPrimes K={K} zeros={zeros} />;
			break;
		}
		case 'even':
			panel = <MusicOfPrimes K={100} zeros={zeros} badge="AS EVEN AS POSSIBLE" badgeAmt={ramp(u, 0.15, 0.35, EASE.out)} />;
			break;
		case 'checked':
			panel = <Counter u={u} value={10_000_000_000_000} label="ZEROS CHECKED" sub="ALL ON THE LINE" color={GOLD} />;
			break;
		case 'lean':
			panel = (
				<>
					<CodeRain t={t} />
					<Counter u={u} value={17_000_000} label="LINES OF LEAN" sub="CHECKED BY COMPUTER" color={CYAN} tag="NOV 2026" />
				</>
			);
			break;
		case 'why':
			panel = <Why u={u} zeros={zeros} t={t} />;
			break;
		case 'end':
			panel = <EndCard u={u} />;
			break;
	}
	return (
		<AbsoluteFill style={{background: '#05010f', overflow: 'hidden'}}>
			<Backdrop t={t} />
			<div style={{position: 'absolute', left: 0, right: 0, top: 120, textAlign: 'center', fontFamily: HEAD, fontWeight: 900, fontSize: 50, letterSpacing: '0.14em', color: WHITE, filter: glow(PINK, 10)}}>
				THE RIEMANN HYPOTHESIS
			</div>
			<div style={{position: 'absolute', left: 0, right: 0, top: 190, textAlign: 'center', fontFamily: HEAD, fontWeight: 500, fontSize: 30, letterSpacing: '0.3em', color: CYAN}}>IN 60 SECONDS</div>
			<AbsoluteFill style={{opacity: fadeIn}}>{panel}</AbsoluteFill>
			{cap ? (
				<div style={{position: 'absolute', left: 60, right: 60, top: 1380, display: 'flex', justifyContent: 'center'}}>
					<div style={{fontFamily: HEAD, fontWeight: 900, fontSize: 64, lineHeight: 1.15, color: WHITE, textAlign: 'center', textTransform: 'uppercase', textShadow: `0 0 18px ${PINK}, 0 4px 0 #12052b, 0 0 4px #000`}}>{cap.text}</div>
				</div>
			) : null}
		</AbsoluteFill>
	);
};
