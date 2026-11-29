/**
 * Text building blocks: captions (one at a time, eased in and out, with a
 * soft scrim for contrast), stable-width animated numbers, and number
 * formatting. Every text node carries data-audit attributes so the QA step
 * can measure it for overflow, overlap and contrast.
 */
import React from 'react';
import {AbsoluteFill, useCurrentFrame, useVideoConfig} from 'remotion';
import type {TimedCaption} from '../../storyboard/timeline';
import {alpha} from '../../storyboard/palette';
import {useLook} from './context';
import {EASE, ramp} from './motion';

// ---------------- numbers ----------------

const SCALES: [number, string][] = [
	[1e18, 'quintillion'],
	[1e15, 'quadrillion'],
	[1e12, 'trillion'],
	[1e9, 'billion'],
	[1e6, 'million'],
];

export type FormattedNumber = {value: number; decimals: number; word: string; sci?: number};

/** Split a value into an animatable number and a scale word. */
export const splitNumber = (v: number, decimals: number, compact: boolean): FormattedNumber => {
	const abs = Math.abs(v);
	if (compact && abs >= 1e21) {
		const exp = Math.floor(Math.log10(abs));
		return {value: v / 10 ** exp, decimals: 1, word: '', sci: exp};
	}
	if (compact) {
		for (const [s, w] of SCALES) {
			if (abs >= s) {
				const n = v / s;
				const intDigits = Math.floor(Math.log10(Math.abs(n))) + 1;
				let d = Math.max(0, Math.min(2, 3 - intDigits));
				// 1.40 -> 1.4, 2.00 -> 2
				while (d > 0 && Math.abs(Math.round(n * 10 ** d) - Math.round(n * 10 ** (d - 1)) * 10) === 0) d--;
				return {value: n, decimals: d, word: w};
			}
		}
	}
	return {value: v, decimals, word: ''};
};

export const formatPlain = (v: number, decimals: number) =>
	v.toLocaleString('en-US', {minimumFractionDigits: decimals, maximumFractionDigits: decimals});

/** Human formatting used for {calc:key} placeholders in captions. */
export const formatHuman = (v: number) => {
	const f = splitNumber(v, Math.abs(v) < 10 ? 1 : 0, true);
	if (f.sci !== undefined) return `${formatPlain(f.value, 1)} × 10^${f.sci}`;
	const s = formatPlain(f.value, f.decimals);
	return f.word ? `${s} ${f.word}` : s;
};

/** Renders digits in fixed-width cells so counting numbers never jitter. */
export const StableDigits: React.FC<{text: string; style?: React.CSSProperties; digitWidth?: number}> = ({text, style, digitWidth = 0.6}) => (
	<span style={{display: 'inline-flex', whiteSpace: 'nowrap', ...style}}>
		{text.split('').map((ch, i) => (
			<span
				key={i}
				style={{
					display: 'inline-block',
					width: /[0-9]/.test(ch) ? `${digitWidth}em` : undefined,
					textAlign: 'center',
				}}
			>
				{ch}
			</span>
		))}
	</span>
);

// ---------------- captions ----------------

const splitEmphasis = (text: string, emphasis?: string): [string, string, string] => {
	if (!emphasis) return [text, '', ''];
	const i = text.toLowerCase().indexOf(emphasis.toLowerCase());
	if (i < 0) return [text, '', ''];
	return [text.slice(0, i), text.slice(i, i + emphasis.length), text.slice(i + emphasis.length)];
};

export type CaptionZone = 'bottom' | 'center' | 'top' | 'lowerLeft' | 'upperLeft';

const zoneStyle = (zone: CaptionZone): React.CSSProperties => {
	switch (zone) {
		case 'center':
			return {justifyContent: 'center', alignItems: 'center', padding: '0 160px'};
		case 'top':
			return {justifyContent: 'flex-start', alignItems: 'center', padding: '120px 160px 0'};
		case 'lowerLeft':
			return {justifyContent: 'flex-end', alignItems: 'flex-start', padding: '0 120px 130px'};
		case 'upperLeft':
			return {justifyContent: 'flex-start', alignItems: 'flex-start', padding: '130px 120px 0'};
		default:
			return {justifyContent: 'flex-end', alignItems: 'center', padding: '0 160px 120px'};
	}
};

const CaptionLine: React.FC<{c: TimedCaption; zone: CaptionZone}> = ({c, zone}) => {
	const frame = useCurrentFrame();
	const {fps} = useVideoConfig();
	const {palette, fonts, hideText} = useLook();
	const t = (frame - c.startFrame) / fps;
	const len = (c.endFrame - c.startFrame) / fps;
	const inP = ramp(t, 0, 0.55, EASE.out);
	const outP = ramp(t, len - 0.35, len, EASE.in);
	const opacity = inP * (1 - outP);
	const y = (1 - inP) * 26 - outP * 12;
	const [a, em, b] = splitEmphasis(c.text, c.emphasis);
	const left = zone === 'lowerLeft' || zone === 'upperLeft';

	const sizes: Record<TimedCaption['style'], React.CSSProperties> = {
		line: {fontFamily: fonts.body, fontWeight: 700, fontSize: 60, lineHeight: 1.18, letterSpacing: '-0.005em'},
		headline: {fontFamily: fonts.display, fontWeight: fonts.displayWeight, fontSize: 104, lineHeight: 1.02, letterSpacing: '0.01em', textTransform: 'uppercase'},
		whisper: {fontFamily: fonts.body, fontWeight: 500, fontSize: 46, lineHeight: 1.25, fontStyle: 'italic', color: palette.textDim},
		label: {fontFamily: fonts.body, fontWeight: 800, fontSize: 36, lineHeight: 1.2, letterSpacing: '0.18em', textTransform: 'uppercase', color: palette.accent},
	};

	return (
		<div
			style={{
				position: 'relative',
				opacity,
				transform: `translateY(${y.toFixed(2)}px)`,
				maxWidth: c.style === 'headline' ? 1560 : 1450,
				textAlign: left ? 'left' : 'center',
			}}
		>
			{/* Soft scrim keeps text readable on bright scenes */}
			<div
				style={{
					position: 'absolute',
					inset: '-60px -140px',
					background: `radial-gradient(ellipse 50% 50% at 50% 50%, ${alpha('#000000', 0.66)} 0%, ${alpha('#000000', 0.34)} 55%, transparent 76%)`,
					zIndex: -1,
				}}
			/>
			<div
				data-audit="text"
				data-audit-kind={`caption-${c.style}`}
				data-audit-color={c.style === 'label' ? palette.accent : c.style === 'whisper' ? palette.textDim : palette.text}
				style={{
					visibility: hideText ? 'hidden' : undefined,
					color: palette.text,
					textWrap: 'balance',
					textShadow: '0 2px 6px rgba(0,0,0,0.7), 0 0 28px rgba(0,0,0,0.6), 0 0 3px rgba(0,0,0,0.8)',
					...sizes[c.style],
				}}
			>
				{a}
				{em ? <span style={{color: palette.accent}}>{em}</span> : null}
				{b}
			</div>
		</div>
	);
};

export const Captions: React.FC<{captions: TimedCaption[]; zone?: CaptionZone}> = ({captions, zone = 'bottom'}) => {
	const frame = useCurrentFrame();
	const {bare} = useLook();
	if (bare) return null;
	const active = captions.filter((c) => frame >= c.startFrame && frame < c.endFrame);
	if (active.length === 0) return null;
	return (
		<AbsoluteFill style={{display: 'flex', flexDirection: 'column', ...zoneStyle(zone)}}>
			{active.map((c, i) => (
				<CaptionLine key={`${c.startFrame}-${i}`} c={c} zone={zone} />
			))}
		</AbsoluteFill>
	);
};

/** Wrapper for any non-caption text so it is audited and hidden in QA background passes. */
export const AuditText: React.FC<{
	kind: string;
	color: string;
	style?: React.CSSProperties;
	children: React.ReactNode;
}> = ({kind, color, style, children}) => {
	const {hideText, bare} = useLook();
	if (bare) return null;
	// In the QA background pass only the glyphs disappear; boxes and backings stay
	return (
		<div data-audit="text" data-audit-kind={kind} data-audit-color={color} style={style}>
			{hideText ? <span style={{opacity: 0}}>{children}</span> : children}
		</div>
	);
};

/** Soft dark backing for small labels so they read on bright backgrounds. */
export const LABEL_BACKING: React.CSSProperties = {
	background: 'rgba(4,6,12,0.62)',
	padding: '4px 12px',
	borderRadius: 6,
	boxShadow: '0 0 18px rgba(4,6,12,0.45)',
};
