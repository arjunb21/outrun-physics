/**
 * The Outrun Physics instrument panel, the channel's own layout:
 *  - the world plays in a framed VIEWPORT (left), like an observation window;
 *  - READOUTS (top right): your value, the real comparison, the second clock;
 *  - the ROUTE LADDER (right): every landmark of the trip as stops on a
 *    vertical line, with a gold YOU marker climbing it;
 *  - the FIELD LOG (bottom left): captions as log entries stamped with your
 *    watch time, and the channel mark whose moon orbits as the trip goes on.
 */
import React from 'react';
import {AbsoluteFill} from 'remotion';
import {AuditText} from '../engine/core/Text';
import {LogoMark} from '../engine/brand/Brand';
import type {Journey} from './schema';
import type {JourneyState, TimedCaption} from './plan';
import {formatDistance, primaryReadout, secondaryReadout} from './format';
import {HX, JFONTS} from './fonts';
import BRAND_SETTINGS from '../brand.json';

export const VIEW = {x: 64, y: 64, w: 1248, h: 702, s: 0.65};
const PX = 1368;
const PW = 1856 - PX;

const SHADOW = '0 1px 3px rgba(0,0,0,0.7)';
const smallCaps = (size: number, color: string = HX.ivory): React.CSSProperties => ({fontFamily: JFONTS.brand, fontWeight: 700, fontSize: size, letterSpacing: '0.18em', color, whiteSpace: 'nowrap', textShadow: SHADOW});
const mono = (size: number, color = '#ffffff', weight = 300): React.CSSProperties => ({fontFamily: JFONTS.mono, fontWeight: weight, fontSize: size, color, whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums', letterSpacing: '-0.02em', lineHeight: 1.05});
const hair = (w: number): React.CSSProperties => ({width: w, height: 2, background: `linear-gradient(90deg, ${HX.gold}, rgba(233,196,106,0))`, margin: '10px 0 10px'});

/** Ink background with a faint drafting grid. */
export const PanelBackground: React.FC = () => (
	<AbsoluteFill style={{background: `radial-gradient(ellipse 90% 80% at 35% 40%, #0d1424 0%, ${HX.ink} 75%)`}}>
		<svg width={1920} height={1080} style={{position: 'absolute', inset: 0, opacity: 0.5}}>
			<defs>
				<pattern id="hx-grid" width={48} height={48} patternUnits="userSpaceOnUse">
					<path d="M48 0 L0 0 0 48" fill="none" stroke="rgba(233,196,106,0.07)" strokeWidth={1} />
				</pattern>
			</defs>
			<rect width={1920} height={1080} fill="url(#hx-grid)" />
		</svg>
	</AbsoluteFill>
);

/** The observation window: children are drawn at 1920x1080 and scaled in. */
export const Viewport: React.FC<{children: React.ReactNode; filter?: string; full?: number}> = ({children, filter, full = 0}) => {
	// full: 0 = framed window, 1 = full screen (the cold open)
	const f = Math.max(0, Math.min(1, full));
	const x = VIEW.x * (1 - f);
	const y = VIEW.y * (1 - f);
	const w = VIEW.w + (1920 - VIEW.w) * f;
	const h = VIEW.h + (1080 - VIEW.h) * f;
	const s = w / 1920;
	return (
		<div style={{position: 'absolute', left: x, top: y, width: w, height: h, borderRadius: 18 * (1 - f), overflow: 'hidden', boxShadow: f > 0.99 ? undefined : `0 0 0 2px rgba(233,196,106,${(0.75 * (1 - f)).toFixed(3)}), 0 0 0 7px rgba(7,10,18,${(0.9 * (1 - f)).toFixed(3)}), 0 0 0 8px rgba(233,196,106,${(0.25 * (1 - f)).toFixed(3)}), 0 20px 60px rgba(0,0,0,0.6)`, background: '#000'}}>
			<div style={{position: 'absolute', width: 1920, height: 1080, transform: `scale(${s.toFixed(5)})`, transformOrigin: '0 0', filter}}>{children}</div>
		</div>
	);
};

export const ReadoutPanel: React.FC<{j: Journey; s: JourneyState; nextName: string | null; startYear: number; trend: number; opacity: number}> = ({j, s, nextName, startYear, trend, opacity}) => {
	const r = primaryReadout(j, s);
	const sec = secondaryReadout(j, s, startYear);
	const size = Math.min(72, Math.floor(PW / (Math.max(5, r.value.length) * 0.62)));
	return (
		<div style={{position: 'absolute', left: PX, top: 60, width: PW, opacity}}>
			<AuditText kind="hud-label" color={HX.ivory} style={smallCaps(24)}>
				{j.primary.label.toUpperCase()}
			</AuditText>
			<div style={hair(PW)} />
			<AuditText kind="hud-value" color="#ffffff" style={mono(size)}>
				{r.value}
			</AuditText>
			<AuditText kind="hud-unit" color={HX.goldLight} style={{...smallCaps(30, HX.goldLight), marginTop: 6}}>
				{r.unit.toUpperCase()}
			</AuditText>
			{r.note ? (
				<AuditText kind="hud-note" color={HX.ivory} style={{...mono(22, HX.ivory, 400), marginTop: 4, letterSpacing: 0}}>
					{`+ ${r.note}`}
				</AuditText>
			) : null}
			{s.comparison ? (
				<AuditText kind="hud-compare" color={HX.goldLight} style={{...smallCaps(21, HX.goldLight), whiteSpace: 'normal', lineHeight: 1.35, marginTop: 14, maxWidth: PW}}>
					{`◆ ${s.comparison.toUpperCase()}`}
				</AuditText>
			) : null}
			{nextName ? (
				<AuditText kind="hud-next" color={HX.ivory} style={{...smallCaps(21), marginTop: 12, display: 'flex', flexWrap: 'wrap', columnGap: 12, rowGap: 4, alignItems: 'baseline', maxWidth: PW}}>
					<span>{`NEXT ▸ ${nextName.toUpperCase().replace(/^THE /, '')}`}</span>
					<span style={mono(22, '#ffffff', 400)}>{`${formatDistance(s.distToNext).value} ${formatDistance(s.distToNext).unit}`}</span>
				</AuditText>
			) : null}
			{sec ? (
				<div style={{marginTop: 22}}>
					<AuditText kind="hud-label" color={HX.ivory} style={{...smallCaps(19), whiteSpace: 'normal', lineHeight: 1.3}}>
						{sec.label}
					</AuditText>
					<AuditText kind="hud-value2" color="#ffffff" style={{...mono(46), marginTop: 6}}>
						{trend !== 0 ? <span style={{color: HX.goldLight, fontSize: 34, marginRight: 12}}>{trend > 0 ? '▲' : '▼'}</span> : null}
						{sec.value}
					</AuditText>
					{sec.sub ? (
						<AuditText kind="hud-sub" color={HX.ivory} style={{...smallCaps(18), marginTop: 8, color: 'rgba(244,239,228,0.85)'}}>
							{sec.sub}
						</AuditText>
					) : null}
				</div>
			) : null}
		</div>
	);
};

/** Every landmark as a stop on a vertical line; YOU climbs it (down journeys run top to bottom). */
export const RouteLadder: React.FC<{j: Journey; s: JourneyState; values: number[]; opacity: number}> = ({j, s, values, opacity}) => {
	const n = j.landmarks.length;
	const top = 590;
	const bottom = 1000;
	const lineX = PX + 18;
	// A window of 8 stops that scrolls smoothly with you
	const VISIBLE = 6;
	const step = (bottom - top) / VISIBLE;
	const passed = s.segment - 1 + (s.next === null ? 1 : 0);
	const youK = s.next === null ? n : s.next + s.segmentProgress;
	const scroll = Math.max(0, Math.min(Math.max(0, n - VISIBLE), youK - 2.5));
	// stop k: 0 = start, k = landmark k (1-based)
	const yOf = (k: number) => (j.kind === 'down' ? top + (k - scroll) * step : bottom - (k - scroll) * step);
	const youY = yOf(Math.min(n, youK));
	const inView = (k: number) => k >= scroll - 0.6 && k <= scroll + VISIBLE + 0.6;
	const fade = (k: number) => Math.max(0, Math.min(1, Math.min(k - (scroll - 0.6), scroll + VISIBLE + 0.6 - k) / 0.6));
	// Fit the name beside its distance: ~326 px for Cinzel caps at ~0.9 em per letter
	const nameSize = (name: string) => Math.max(12, Math.min(25, Math.floor(316 / Math.max(6, name.length * 0.9))));
	return (
		<div style={{position: 'absolute', inset: 0, opacity}}>
			<AuditText kind="ladder-title" color={HX.goldLight} style={{...smallCaps(20, HX.goldLight), position: 'absolute', left: PX, top: top - 56}}>
				{`THE ROUTE · ${String(Math.min(n, Math.max(0, passed))).padStart(2, '0')} / ${String(n).padStart(2, '0')}`}
			</AuditText>
			<svg width={1920} height={1080} style={{position: 'absolute', inset: 0}}>
				<defs>
					<clipPath id="ladder-clip">
						<rect x={PX - 20} y={top - step * 0.6} width={PW + 40} height={bottom - top + step * 1.2} />
					</clipPath>
				</defs>
				<g clipPath="url(#ladder-clip)">
					<line x1={lineX} y1={yOf(0)} x2={lineX} y2={yOf(n)} stroke="rgba(244,239,228,0.25)" strokeWidth={3} strokeLinecap="round" />
					<line x1={lineX} y1={yOf(0)} x2={lineX} y2={youY} stroke={HX.gold} strokeWidth={4} strokeLinecap="round" />
					{Array.from({length: n + 1}, (_, k) => {
						const done = k <= passed;
						return inView(k) ? <circle key={k} cx={lineX} cy={yOf(k)} r={k === 0 ? 5 : 7} fill={done ? HX.gold : HX.ink} stroke={done ? HX.gold : 'rgba(244,239,228,0.5)'} strokeWidth={2} opacity={fade(k)} /> : null;
					})}
				</g>
				<g transform={`translate(${lineX}, ${youY})`}>
					<circle r={13} fill="none" stroke={HX.goldLight} strokeWidth={2} opacity={0.8} />
					<circle r={6} fill={HX.goldLight} />
				</g>
			</svg>
			{j.landmarks.map((l, i) => {
				const k = i + 1;
				if (!inView(k) || fade(k) < 0.05) return null;
				const isNext = s.next === i;
				const done = k <= passed;
				const v = formatDistance(values[i]);
				return (
					<div key={i} style={{position: 'absolute', left: lineX + 22, width: PW - 40, top: yOf(k) - 16, display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 12, opacity: fade(k) * (done ? 0.75 : isNext ? 1 : 0.55)}}>
						<AuditText kind="ladder-name" color={isNext ? '#ffffff' : done ? HX.goldLight : HX.ivory} style={{...smallCaps(nameSize(l.name), isNext ? '#ffffff' : done ? HX.goldLight : HX.ivory), letterSpacing: '0.06em'}}>
							{l.name.toUpperCase()}
						</AuditText>
						<AuditText kind="ladder-value" color={HX.ivory} style={{...mono(17, HX.ivory, 400), flexShrink: 0}}>
							{`${v.value} ${v.unit}`}
						</AuditText>
					</div>
				);
			})}
			{inView(0) && fade(0) > 0.05 ? (
				<AuditText kind="ladder-start" color={HX.ivory} style={{...smallCaps(15), position: 'absolute', left: lineX + 22, top: yOf(0) - 10, opacity: 0.55 * fade(0)}}>
					START
				</AuditText>
			) : null}
		</div>
	);
};

const mmss = (sec: number) => {
	const v = Math.max(0, Math.floor(sec));
	return `${String(Math.floor(v / 60)).padStart(2, '0')}:${String(v % 60).padStart(2, '0')}`;
};

/** The field log under the viewport: the current caption, or the last one dimmed. */
export const LogPanel: React.FC<{captions: TimedCaption[]; t: number; watch: (t: number) => number; progress: number; opacity: number}> = ({captions, t, watch, progress, opacity}) => {
	const lines = captions.filter((c) => c.kind === 'line');
	const cur = lines.find((c) => t >= c.start && t < c.end);
	const last = [...lines].reverse().find((c) => c.end <= t);
	const c = cur ?? last;
	const o = cur ? Math.min(1, (t - cur.start) / 0.35, (cur.end - t) / 0.35) : 0;
	const top = VIEW.y + VIEW.h + 26;
	const angle = -Math.PI / 2 + Math.max(0, Math.min(1, progress)) * Math.PI * 2;
	return (
		<div style={{position: 'absolute', left: VIEW.x, top, width: VIEW.w, height: 1016 - top, borderRadius: 14, border: '1px solid rgba(233,196,106,0.28)', background: 'rgba(255,255,255,0.025)', opacity}}>
			<div style={{position: 'absolute', left: 26, top: 16, display: 'flex', gap: 18, alignItems: 'baseline'}}>
				<AuditText kind="log-head" color={HX.goldLight} style={smallCaps(21, HX.goldLight)}>
					Field log
				</AuditText>
				{c ? (
					<AuditText kind="log-tag" color={HX.goldLight} style={{...mono(24, HX.goldLight, 500), letterSpacing: '0.12em', opacity: cur ? 1 : 0.5}}>
						{`T+${mmss(watch(c.start))}`}
					</AuditText>
				) : null}
			</div>
			<div style={{position: 'absolute', right: 20, top: 6, display: 'flex', alignItems: 'center', gap: 4}}>
				<AuditText kind="brand-mini" color={HX.ivory} style={{...smallCaps(18), letterSpacing: '0.3em', opacity: 0.85}}>
					{BRAND_SETTINGS.name}
				</AuditText>
				<LogoMark size={52} orbitAngle={angle} glow={0.5} />
			</div>
			{c ? (
				<AuditText
					kind="caption"
					color="#ffffff"
					style={{position: 'absolute', left: 26, right: 30, top: 56, fontFamily: JFONTS.serif, fontWeight: 400, fontSize: 44, lineHeight: 1.18, color: '#ffffff', opacity: cur ? o : 0.32, textWrap: 'pretty', transform: `translateY(${cur ? ((1 - o) * 6).toFixed(1) : 0}px)`}}
				>
					{c.text}
				</AuditText>
			) : null}
		</div>
	);
};
