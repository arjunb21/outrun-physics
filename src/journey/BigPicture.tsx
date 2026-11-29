/**
 * THE BIG PICTURE, Outrun Physics's twist every ~4 minutes: the trip pauses
 * and zooms out to a diagram drawn to scale (computed here, not written by
 * Claude): Earth, the Moon, the Sun, the stars, as far as you have come.
 * Then a computed fact and the writer's twist line.
 */
import React from 'react';
import {AbsoluteFill} from 'remotion';
import {AuditText} from '../engine/core/Text';
import {EASE, ramp} from '../engine/core/motion';
import {MiniGlobe} from '../engine/scenes/MiniGlobe';
import {LY} from './plan';
import {formatDistance, scaleFact} from './format';
import {HX, JFONTS} from './fonts';

const R_E = 6_371_000;
const MOON = 384_400_000;
const AU = 149_597_870_700;
const W = 1920;

const SHADOW = '0 1px 3px rgba(0,0,0,0.7)';

type Ref = {name: string; d: number; r: number; color: string};
/** Reference points measured from Earth's centre (metres) with their real radius. */
const REFS: Ref[] = [
	{name: 'Moon', d: MOON, r: 1_737_400, color: '#cfcac0'},
	{name: 'Sun', d: AU, r: 696_340_000, color: '#ffd27a'},
	{name: 'Mars (closest)', d: 0.372 * AU, r: 3_389_500, color: '#e0784a'},
	{name: 'Neptune', d: 30.07 * AU, r: 24_622_000, color: '#8fb8ff'},
	{name: 'Nearest star', d: 4.246 * LY, r: 107_000_000, color: '#ffb08a'},
	{name: 'Orion Nebula', d: 1344 * LY, r: 12 * LY, color: '#ff8fc8'},
	{name: 'Centre of the Milky Way', d: 26_000 * LY, r: 1000 * LY, color: '#ffe8b0'},
	{name: 'Andromeda', d: 2_500_000 * LY, r: 110_000 * LY, color: '#d8d0ff'},
];

/** How much distance the diagram shows: a bit past you, and the next famous body if it is close. */
const extentFor = (pos: number) => {
	const next = REFS.find((r) => r.d > pos * 1.05 && r.d < pos * 3);
	return Math.max(pos * 1.3, 2.6 * R_E, next ? next.d * 1.06 : 0);
};

export type BigPictureMarker = {pos: number; color: string; label: string};

export const BigPicture: React.FC<{t: number; dur: number; kind: string; pos: number; text: string; index: number; markers?: BigPictureMarker[]}> = ({t, dur, kind, pos, text, index, markers}) => {
	const a = ramp(t, 0, 0.6, EASE.out) * (1 - ramp(t, dur - 0.6, dur, EASE.in));
	const draw = ramp(t, 0.4, 2.2, EASE.inOut);
	const factIn = ramp(t, 2.0, 2.6, EASE.out);
	const twistIn = ramp(t, 3.4, 4.1, EASE.out);
	const zoom = 1.25 - 0.25 * ramp(t, 0, 1.6, EASE.out);

	// ----- the diagram, to scale -----
	const left = 220;
	const right = W - 220;
	const span = right - left;
	const axisY = 420;
	let diagram: React.ReactNode;
	let scaleNote: string;
	if (kind === 'down') {
		// Earth's cross-section, your depth as a line from the surface
		const R = 300;
		const k = R / R_E;
		const cx = W / 2;
		const cy = axisY + 40;
		const depth = Math.min(R_E, pos) * k * draw;
		diagram = (
			<g>
				<circle cx={cx} cy={cy} r={R} fill="#5b3a26" />
				<circle cx={cx} cy={cy} r={R * (1 - 2_890_000 / R_E)} fill="#c4501a" />
				<circle cx={cx} cy={cy} r={R * (3_480_000 / R_E)} fill="#e89a3a" />
				<circle cx={cx} cy={cy} r={R * (1_220_000 / R_E)} fill="#fff1c0" />
				<line x1={cx} y1={cy - R} x2={cx} y2={cy - R + Math.max(2, depth)} stroke={HX.goldLight} strokeWidth={5} strokeLinecap="round" />
				<circle cx={cx} cy={cy - R + Math.max(2, depth)} r={9} fill={HX.goldLight} />
			</g>
		);
		scaleNote = 'Earth, cut in half, to scale';
	} else {
		const extent = extentFor(pos);
		// Earth never drawn bigger than 220 px: near home, the trip is a sliver next to it
		const k = Math.min(span / extent, 220 / R_E);
		const er = Math.max(3, R_E * k);
		const ex = left + er;
		const homeX = ex + er;
		const youX = homeX + pos * k * draw;
		const refs = REFS.filter((r) => r.d * k > 40 && r.d - R_E < extent * 0.98);
		diagram = (
			<g>
				<line x1={left} y1={axisY} x2={right} y2={axisY} stroke="rgba(244,239,228,0.18)" strokeWidth={2} strokeDasharray="6 10" />
				{er > 40 ? <MiniGlobe x={ex} y={axisY} r={er} t={0} id="bp-earth" spin={0} lon={-20} lat={10} light={[0.6, -0.8]} /> : <circle cx={ex} cy={axisY} r={er} fill="#4f8fd0" />}
				{refs.map((r) => {
					const x = ex + r.d * k;
					const rr = Math.max(4, r.r * k);
					return (
						<g key={r.name} opacity={draw}>
							<circle cx={x} cy={axisY} r={rr} fill={r.color} opacity={0.9} />
						</g>
					);
				})}
				{markers && markers.length ? (
					markers.map((m, mi) => {
						const mx = homeX + m.pos * k * draw;
						const my = axisY + (mi - (markers.length - 1) / 2) * 36;
						return (
							<g key={mi}>
								<line x1={homeX} y1={my} x2={mx} y2={my} stroke={m.color} strokeWidth={5} strokeLinecap="round" />
								<circle cx={mx} cy={my} r={10} fill={m.color} />
							</g>
						);
					})
				) : (
					<>
						<line x1={homeX} y1={axisY} x2={youX} y2={axisY} stroke={HX.goldLight} strokeWidth={5} strokeLinecap="round" />
						<circle cx={youX} cy={axisY} r={11} fill={HX.goldLight} />
						<circle cx={youX} cy={axisY} r={20 + 6 * Math.sin(t * 5)} fill="none" stroke={HX.goldLight} strokeWidth={2} opacity={0.6} />
					</>
				)}
			</g>
		);
		const full = formatDistance(span / k);
		scaleNote = `Drawn to scale · the dashed line spans ${full.value} ${full.unit}`;
	}
	// Labels as HTML (audited)
	const labels: {x: number; y: number; text: string; color: string}[] = [];
	if (kind !== 'down') {
		const extent = extentFor(pos);
		const k = Math.min(span / extent, 220 / R_E);
		const er = Math.max(3, R_E * k);
		const ex = left + er;
		labels.push({x: ex, y: axisY + Math.max(er, 10) + 22, text: 'EARTH', color: HX.ivory});
		REFS.filter((r) => r.d * k > 40 && r.d - R_E < extent * 0.98).forEach((r) => labels.push({x: ex + r.d * k, y: axisY + Math.max(4, r.r * k) + 22, text: r.name.toUpperCase(), color: HX.ivory}));
		if (markers && markers.length) markers.forEach((m, mi) => labels.push({x: ex + er + m.pos * k * draw + 30 + m.label.length * 8.5, y: axisY + (mi - (markers.length - 1) / 2) * 36, text: m.label, color: m.color}));
		else labels.push({x: ex + er + pos * k * draw, y: axisY - 64, text: 'YOU', color: HX.goldLight});
	}

	return (
		<AbsoluteFill style={{opacity: a, background: `radial-gradient(ellipse 90% 80% at 50% 45%, #0e1628 0%, ${HX.ink} 75%)`}}>
			<div style={{position: 'absolute', inset: 0, transform: `scale(${zoom.toFixed(4)})`, transformOrigin: '50% 45%'}}>
				<svg width={1920} height={1080} style={{position: 'absolute', inset: 0}}>
					<defs>
						<pattern id="bp-grid" width={48} height={48} patternUnits="userSpaceOnUse">
							<path d="M48 0 L0 0 0 48" fill="none" stroke="rgba(233,196,106,0.08)" strokeWidth={1} />
						</pattern>
					</defs>
					<rect width={1920} height={1080} fill="url(#bp-grid)" />
					{diagram}
				</svg>
				{labels.map((l, i) => (
					<AuditText key={i} kind="bp-label" color={l.color} style={{position: 'absolute', left: l.x, top: l.y - 14, transform: 'translateX(-50%)', fontFamily: JFONTS.brand, fontWeight: 700, fontSize: 22, letterSpacing: '0.16em', color: l.color, whiteSpace: 'nowrap', textShadow: SHADOW, opacity: draw}}>
						{l.text}
					</AuditText>
				))}
			</div>
			<div style={{position: 'absolute', left: 0, right: 0, top: 96, display: 'flex', flexDirection: 'column', alignItems: 'center'}}>
				<AuditText kind="bp-title" color={HX.goldLight} style={{fontFamily: JFONTS.brand, fontWeight: 700, fontSize: 30, letterSpacing: '0.3em', paddingLeft: '0.3em', color: HX.goldLight, display: 'flex', alignItems: 'center', gap: 20}}>
					<span style={{display: 'inline-block', width: 70, height: 2, background: HX.gold}} />
					{`The big picture · ${index}`}
					<span style={{display: 'inline-block', width: 70, height: 2, background: HX.gold}} />
				</AuditText>
				<AuditText kind="bp-scale" color={HX.ivory} style={{fontFamily: JFONTS.mono, fontWeight: 400, fontSize: 20, color: 'rgba(244,239,228,0.75)', marginTop: 12}}>
					{scaleNote}
				</AuditText>
			</div>
			<div style={{position: 'absolute', left: 160, right: 160, top: 700, display: 'flex', flexDirection: 'column', alignItems: 'center', textAlign: 'center'}}>
				<AuditText kind="bp-fact" color="#ffffff" style={{fontFamily: JFONTS.mono, fontWeight: 400, fontSize: 34, color: '#ffffff', opacity: factIn}}>
					{scaleFact(kind, pos)}
				</AuditText>
				{text ? (
					<AuditText kind="bp-twist" color={HX.goldLight} style={{fontFamily: JFONTS.serif, fontStyle: 'italic', fontSize: 52, lineHeight: 1.18, color: HX.goldLight, marginTop: 30, maxWidth: 1450, opacity: twistIn, textWrap: 'balance', transform: `translateY(${((1 - twistIn) * 10).toFixed(1)}px)`}}>
						{text}
					</AuditText>
				) : null}
			</div>
		</AbsoluteFill>
	);
};
