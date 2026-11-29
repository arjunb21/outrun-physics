/**
 * Outrun Physics's visual identity on every journey frame, so a single
 * frame says "this is Outrun Physics":
 *  - a gold viewfinder frame (corner brackets and edge ticks);
 *  - the orbit gauge: the channel logo, bottom right, whose moon travels
 *    once around its orbit over the whole trip, with landmarks passed;
 *  - landmark cards: "№ 07 · THE MOON · 384,400 km" as you pass each one;
 *  - the house grade: teal shadows, gold highlights.
 */
import React from 'react';
import {AbsoluteFill} from 'remotion';
import {AuditText} from '../engine/core/Text';
import {EASE, ramp} from '../engine/core/motion';
import {LogoMark} from '../engine/brand/Brand';
import {HX, JFONTS} from './fonts';

const W = 1920;
const H = 1080;
const SHADOW = '0 1px 3px rgba(0,0,0,0.85), 0 0 22px rgba(0,0,0,0.55)';

/** Gold corner brackets and small edge ticks: the Outrun Physics viewfinder. */
export const Viewfinder: React.FC<{opacity?: number}> = ({opacity = 1}) => {
	const i = 34;
	const L = 54;
	const c = HX.gold;
	const corner = (x: number, y: number, dx: number, dy: number) => `M${x + dx * L},${y} L${x},${y} L${x},${y + dy * L}`;
	return (
		<svg width={W} height={H} style={{position: 'absolute', inset: 0, opacity}}>
			<g fill="none" stroke={c} strokeWidth={3} strokeLinecap="round" opacity={0.85}>
				<path d={corner(i, i, 1, 1)} />
				<path d={corner(W - i, i, -1, 1)} />
				<path d={corner(i, H - i, 1, -1)} />
				<path d={corner(W - i, H - i, -1, -1)} />
			</g>
			<g stroke={c} strokeWidth={2} opacity={0.6}>
				<line x1={W / 2} y1={i - 2} x2={W / 2} y2={i + 12} />
				<line x1={W / 2} y1={H - i + 2} x2={W / 2} y2={H - i - 12} />
				<line x1={i - 2} y1={H / 2} x2={i + 12} y2={H / 2} />
				<line x1={W - i + 2} y1={H / 2} x2={W - i - 12} y2={H / 2} />
			</g>
		</svg>
	);
};

/** The logo as a progress gauge: its moon goes once around the orbit over the trip. */
export const OrbitGauge: React.FC<{progress: number; passed: number; total: number; opacity: number}> = ({progress, passed, total, opacity}) => {
	if (opacity <= 0.001) return null;
	const angle = -Math.PI / 2 + Math.max(0, Math.min(1, progress)) * Math.PI * 2;
	return (
		<div style={{position: 'absolute', right: 62, bottom: 56, display: 'flex', flexDirection: 'column', alignItems: 'center', opacity}}>
			<LogoMark size={132} orbitAngle={angle} glow={0.6} />
			<AuditText kind="gauge" color={HX.goldLight} style={{fontFamily: JFONTS.mono, fontWeight: 500, fontSize: 27, letterSpacing: '0.12em', color: HX.goldLight, marginTop: -16, textShadow: SHADOW, background: 'rgba(4,6,12,0.72)', padding: '2px 10px', borderRadius: 4, boxShadow: '0 0 18px 8px rgba(4,6,12,0.4)'}}>
				{`${String(passed).padStart(2, '0')} / ${String(total).padStart(2, '0')}`}
			</AuditText>
		</div>
	);
};

/** The card that marks passing a landmark. */
export const LandmarkCard: React.FC<{t: number; index: number; name: string; value: string; dramatic: boolean}> = ({t, index, name, value, dramatic}) => {
	const dur = dramatic ? 4.2 : 3.4;
	if (t < 0 || t > dur) return null;
	const o = ramp(t, 0, 0.35, EASE.out) * (1 - ramp(t, dur - 0.5, dur, EASE.in));
	const grow = ramp(t, 0, 0.6, EASE.out);
	const size = Math.min(dramatic ? 76 : 66, Math.floor(1200 / Math.max(6, name.length * 0.82)));
	return (
		<AbsoluteFill style={{alignItems: 'center', paddingTop: 410, opacity: o}}>
			<div style={{display: 'flex', alignItems: 'center', gap: 22}}>
				<div style={{width: 120 * grow, height: 2, background: `linear-gradient(270deg, ${HX.gold}, rgba(233,196,106,0))`}} />
				<AuditText kind="card-index" color={HX.goldLight} style={{fontFamily: JFONTS.mono, fontWeight: 500, fontSize: 40, letterSpacing: '0.18em', color: HX.goldLight, textShadow: SHADOW, background: 'rgba(4,6,12,0.6)', padding: '2px 10px', borderRadius: 4}}>
					{`№ ${String(index).padStart(2, '0')}`}
				</AuditText>
				<div style={{width: 120 * grow, height: 2, background: `linear-gradient(90deg, ${HX.gold}, rgba(233,196,106,0))`}} />
			</div>
			<AuditText kind="card-name" color={HX.ivory} style={{fontFamily: JFONTS.brand, fontWeight: 700, fontSize: size, letterSpacing: '0.12em', color: HX.ivory, marginTop: 10, textShadow: SHADOW, whiteSpace: 'nowrap', background: 'rgba(4,6,12,0.55)', padding: '2px 22px', borderRadius: 6, boxShadow: '0 0 30px 14px rgba(4,6,12,0.45)'}}>
				{name.toUpperCase()}
			</AuditText>
			<AuditText kind="card-value" color="#ffffff" style={{fontFamily: JFONTS.mono, fontWeight: 300, fontSize: 50, color: '#ffffff', marginTop: 8, textShadow: SHADOW, background: 'rgba(4,6,12,0.55)', padding: '0 14px', borderRadius: 4}}>
				{value}
			</AuditText>
		</AbsoluteFill>
	);
};

/** The house grade: cool teal in the shadows, warm gold in the highlights. */
export const HouseGrade: React.FC = () => (
	<>
		<AbsoluteFill style={{background: 'linear-gradient(180deg, rgba(40,110,130,0.22) 0%, rgba(40,110,130,0.06) 55%, rgba(233,196,106,0.16) 100%)', mixBlendMode: 'soft-light'}} />
		<AbsoluteFill style={{background: 'radial-gradient(ellipse 70% 60% at 50% 45%, rgba(233,196,106,0.07), rgba(0,0,0,0) 70%)', mixBlendMode: 'screen'}} />
	</>
);
