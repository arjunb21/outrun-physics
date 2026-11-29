/**
 * Outrun Physics's instrument readout (top left: your value; top right: the
 * second clock) and the field-log captions (lower left, stamped with your
 * watch time). Cinzel labels, mono instrument digits, gold hairlines.
 */
import React from 'react';
import {AbsoluteFill} from 'remotion';
import {AuditText} from '../engine/core/Text';
import {useLook} from '../engine/core/context';
import type {Journey} from './schema';
import type {JourneyState, TimedCaption} from './plan';
import {formatDistance, primaryReadout, secondaryReadout} from './format';
import {HX, JFONTS} from './fonts';

const mmss = (sec: number) => {
	const v = Math.max(0, Math.floor(sec));
	return `${String(Math.floor(v / 60)).padStart(2, '0')}:${String(v % 60).padStart(2, '0')}`;
};

const SHADOW = '0 1px 3px rgba(0,0,0,0.85), 0 0 22px rgba(0,0,0,0.55)';

const label: React.CSSProperties = {fontFamily: JFONTS.brand, fontWeight: 700, fontSize: 24, letterSpacing: '0.2em', color: HX.ivory, textShadow: SHADOW, whiteSpace: 'nowrap'};
const digits: React.CSSProperties = {fontFamily: JFONTS.mono, fontWeight: 300, color: '#ffffff', textShadow: SHADOW, whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums', letterSpacing: '-0.02em', lineHeight: 1.02};
const rule = (w: number, right = false): React.CSSProperties => ({width: w, height: 2, background: `linear-gradient(${right ? '270deg' : '90deg'}, ${HX.gold}, rgba(233,196,106,0))`, margin: '10px 0 8px', marginLeft: right ? 'auto' : 0});

/** Soft dark panel behind a block; stronger over bright worlds (roads, sky). */
const panel = (bright: number): React.CSSProperties => {
	const a = 0.22 + 0.42 * bright;
	return {background: `rgba(4,6,12,${a.toFixed(3)})`, boxShadow: `0 0 50px 26px rgba(4,6,12,${a.toFixed(3)})`, borderRadius: 14, padding: '6px 10px'};
};

export const Hud: React.FC<{j: Journey; s: JourneyState; nextName: string | null; opacity: number; startYear: number; bright: number; trend?: number}> = ({j, s, nextName, opacity, startYear, bright, trend = 0}) => {
	if (opacity <= 0.001) return null;
	const r = primaryReadout(j, s);
	const sec = secondaryReadout(j, s, startYear);
	const big = r.value.length > 11 ? 84 : 100;
	const next = formatDistance(s.distToNext);
	return (
		<AbsoluteFill style={{opacity}}>
			<div style={{position: 'absolute', inset: 0, height: 380, background: `linear-gradient(rgba(0,0,0,${(0.35 + 0.2 * bright).toFixed(3)}), rgba(0,0,0,0))`}} />
			<div style={{position: 'absolute', left: 92, top: 70, ...panel(bright)}}>
				<AuditText kind="hud-label" color={HX.ivory} style={label}>
					{j.primary.label.toUpperCase()}
				</AuditText>
				<div style={rule(260)} />
				<AuditText kind="hud-value" color="#ffffff" style={{...digits, fontSize: big, display: 'flex', alignItems: 'baseline', gap: 14}}>
					<span>{r.value}</span>
					<span style={{fontFamily: JFONTS.brand, fontWeight: 600, fontSize: r.unit.length > 6 ? 30 : 38, letterSpacing: '0.08em', color: HX.goldLight}}>{r.unit}</span>
				</AuditText>
				{r.note ? (
					<AuditText kind="hud-note" color={HX.ivory} style={{fontFamily: JFONTS.mono, fontWeight: 400, fontSize: 28, color: 'rgba(244,239,228,0.85)', textShadow: SHADOW, marginTop: 4}}>
						{`+ ${r.note}`}
					</AuditText>
				) : null}
				{s.comparison ? (
					<AuditText kind="hud-compare" color={HX.goldLight} style={{...label, fontSize: 26, color: HX.goldLight, marginTop: 14}}>
						{`◆ ${s.comparison.toUpperCase()}`}
					</AuditText>
				) : null}
				{nextName ? (
					<AuditText kind="hud-next" color={HX.ivory} style={{...label, fontSize: 26, marginTop: 10, color: 'rgba(244,239,228,0.9)', display: 'flex', alignItems: 'baseline', gap: 14}}>
						<span>{`NEXT ▸ ${nextName.toUpperCase().replace(/^THE /, '')}`}</span>
						<span style={{fontFamily: JFONTS.mono, fontWeight: 400, letterSpacing: 0, fontSize: 30, color: '#ffffff'}}>{`${next.value} ${next.unit}`}</span>
					</AuditText>
				) : null}
			</div>
			{sec ? (
				<div style={{position: 'absolute', right: 92, top: 70, textAlign: 'right', ...panel(bright)}}>
					<AuditText kind="hud-label" color={HX.ivory} style={{...label, fontSize: 22}}>
						{sec.label}
					</AuditText>
					<div style={rule(220, true)} />
					<AuditText kind="hud-value2" color="#ffffff" style={{...digits, fontSize: 56}}>
						{trend !== 0 ? <span style={{color: HX.goldLight, fontSize: 40, marginRight: 14}}>{trend > 0 ? '▲' : '▼'}</span> : null}
						{sec.value}
					</AuditText>
					{sec.sub ? (
						<AuditText kind="hud-sub" color={HX.ivory} style={{...label, fontSize: 24, marginTop: 10, color: 'rgba(244,239,228,0.9)'}}>
							{sec.sub}
						</AuditText>
					) : null}
				</div>
			) : null}
		</AbsoluteFill>
	);
};

/** Field-log captions: lower left, stamped with your watch time. The hook line stays centred and large. */
export const JourneyCaptions: React.FC<{captions: TimedCaption[]; t: number; bright: number; watch: (t: number) => number}> = ({captions, t, bright, watch}) => {
	const {bare} = useLook();
	if (bare) return null;
	const c = captions.find((x) => t >= x.start && t < x.end);
	if (!c) return null;
	const o = Math.min(1, (t - c.start) / 0.35, (c.end - t) / 0.35);
	if (c.kind === 'hook') {
		return (
			<AbsoluteFill style={{justifyContent: 'center', alignItems: 'center'}}>
				<AuditText kind="caption" color="#ffffff" style={{fontFamily: JFONTS.serif, fontStyle: 'italic', fontSize: 78, color: '#fff', opacity: o, textAlign: 'center', maxWidth: 1500, textShadow: '0 2px 6px rgba(0,0,0,0.85), 0 0 30px rgba(0,0,0,0.65)'}}>
					{c.text}
				</AuditText>
			</AbsoluteFill>
		);
	}
	const a = 0.32 + 0.34 * bright;
	const slide = (1 - Math.min(1, (t - c.start) / 0.35)) * -14;
	return (
		<div style={{position: 'absolute', left: 96, bottom: 92, maxWidth: 1080, opacity: o, transform: `translateX(${slide.toFixed(1)}px)`, display: 'flex', gap: 22, background: `rgba(4,6,12,${a.toFixed(3)})`, boxShadow: `0 0 40px 22px rgba(4,6,12,${a.toFixed(3)})`, borderRadius: 12, padding: '10px 26px 12px 0'}}>
			<div style={{width: 4, borderRadius: 2, background: HX.gold, flexShrink: 0}} />
			<div>
				<AuditText kind="log-tag" color={HX.goldLight} style={{fontFamily: JFONTS.mono, fontWeight: 500, fontSize: 26, letterSpacing: '0.14em', color: HX.goldLight, textShadow: SHADOW}}>
					{`LOG ${mmss(watch(c.start))}`}
				</AuditText>
				<AuditText kind="caption" color="#ffffff" style={{fontFamily: JFONTS.serif, fontWeight: 400, fontSize: 50, lineHeight: 1.15, color: '#fff', marginTop: 4, textWrap: 'pretty', textShadow: '0 2px 6px rgba(0,0,0,0.85), 0 0 26px rgba(0,0,0,0.6)'}}>
					{c.text}
				</AuditText>
			</div>
		</div>
	);
};
