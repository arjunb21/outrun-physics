import React from 'react';
import {AbsoluteFill} from 'remotion';
import type {SceneOf} from '../../storyboard/schema';
import type {TimedCaption} from '../../storyboard/timeline';
import {alpha} from '../../storyboard/palette';
import {Backdrop} from '../core/Backdrop';
import {Layer} from '../core/Camera';
import {useLook, useSceneTime} from '../core/context';
import {EASE, lerp, ramp} from '../core/motion';
import {AuditText, Captions, StableDigits, formatPlain} from '../core/Text';

/** "DAY 40": a giant counter rolling forward, a clock ring and a story timeline bar. */
export const TimelineCounter: React.FC<{scene: SceneOf<'timelineCounter'>; captions: TimedCaption[]}> = ({scene, captions}) => {
	const v = scene.visual;
	const {palette, fonts} = useLook();
	const {t, dur, seed, transIn} = useSceneTime();
	const start = transIn * 0.5 + 0.2;
	const countEnd = Math.min(dur * 0.55, start + 2.6);
	const cp = ramp(t, start, countEnd, EASE.inOut);
	const value = lerp(v.from, v.to, cp);
	const shown = Math.round(value);
	const settle = ramp(t, countEnd - 0.1, countEnd + 0.6, EASE.out);
	const settlePulse = settle * (1 - ramp(t, countEnd + 0.3, countEnd + 1.6, EASE.inOut));
	const appear = ramp(t, transIn * 0.4, start + 0.6, EASE.out);
	const barP = lerp(Math.max(0, v.progress - 0.08), v.progress, ramp(t, start, countEnd + 0.4, EASE.inOut));
	const ringRot = t * 6 + cp * 120;
	const text = `${v.prefix ?? ''}${formatPlain(shown, 0)}`;
	const exit = ramp(t, dur - 0.6, dur, EASE.in);

	return (
		<AbsoluteFill>
			<Backdrop kind={v.backdrop} intensity={0.45} seed={seed} />
			{/* Clock ring behind the number */}
			<Layer depth={0.5}>
				<AbsoluteFill style={{justifyContent: 'center', alignItems: 'center'}}>
					<svg width={900} height={900} viewBox="-450 -450 900 900" style={{opacity: 0.55 * appear, transform: `rotate(${ringRot.toFixed(2)}deg)`}}>
						<circle r={380} fill="none" stroke={alpha(palette.accent, 0.25)} strokeWidth={1.5} />
						<circle r={330} fill="none" stroke={alpha(palette.textDim, 0.12)} strokeWidth={1} strokeDasharray="2 10" />
						{Array.from({length: 60}, (_, i) => {
							const a = (i / 60) * Math.PI * 2;
							const long = i % 5 === 0;
							const r1 = long ? 352 : 362;
							return (
								<line key={i} x1={Math.cos(a) * r1} y1={Math.sin(a) * r1} x2={Math.cos(a) * 378} y2={Math.sin(a) * 378} stroke={alpha(palette.text, long ? 0.5 : 0.22)} strokeWidth={long ? 2.5 : 1.2} />
							);
						})}
						<circle r={380} fill="none" stroke={palette.accent} strokeWidth={4} strokeLinecap="round" opacity={0.85} strokeDasharray={`${(2 * Math.PI * 380 * cp).toFixed(1)} ${(2 * Math.PI * 380).toFixed(1)}`} transform={`rotate(${(-90 - ringRot).toFixed(2)})`} />
					</svg>
				</AbsoluteFill>
			</Layer>
			<Layer depth={0.2}>
				<AbsoluteFill style={{background: `radial-gradient(ellipse 30% 26% at 50% 47%, ${alpha(palette.glow, 0.18 + settlePulse * 0.25)} 0%, transparent 70%)`}} />
			</Layer>
			<AbsoluteFill style={{justifyContent: 'center', alignItems: 'center', opacity: appear * (1 - exit), marginTop: -40}}>
				<AuditText
					kind="counter-unit"
					color={palette.accent}
					style={{fontFamily: fonts.body, fontWeight: 800, fontSize: 44, letterSpacing: '0.42em', color: palette.accent, textTransform: 'uppercase', marginBottom: -6, paddingLeft: '0.42em'}}
				>
					{v.unit}
				</AuditText>
				<AuditText
					kind="counter-number"
					color={palette.text}
					style={{
						fontFamily: fonts.display,
						fontWeight: fonts.displayWeight,
						fontSize: text.length > 7 ? 230 : 300,
						lineHeight: 1,
						color: palette.text,
						transform: `scale(${(1 + settlePulse * 0.04).toFixed(4)})`,
						textShadow: `0 0 ${40 + settlePulse * 60}px ${alpha(palette.glow, 0.45)}`,
					}}
				>
					<StableDigits text={text} digitWidth={fonts.displayWidth + 0.1} />
				</AuditText>
				{v.subtitle ? (
					<AuditText
						kind="counter-subtitle"
						color={palette.textDim}
						style={{fontFamily: fonts.body, fontWeight: 500, fontSize: 42, color: palette.textDim, marginTop: 6, opacity: ramp(t, start + 0.5, start + 1.4, EASE.out)}}
					>
						{v.subtitle}
					</AuditText>
				) : null}
			</AbsoluteFill>
			{/* Story timeline bar */}
			<AbsoluteFill style={{justifyContent: 'flex-end', alignItems: 'center', paddingBottom: 92, opacity: appear * (1 - exit) * 0.9}}>
				<div style={{position: 'relative', width: 1300, height: 4, background: alpha(palette.text, 0.14), borderRadius: 2}}>
					<div style={{position: 'absolute', left: 0, top: 0, bottom: 0, width: `${barP * 100}%`, background: `linear-gradient(90deg, ${alpha(palette.accent, 0.2)}, ${palette.accent})`, borderRadius: 2}} />
					<div style={{position: 'absolute', left: `${barP * 100}%`, top: -8, width: 20, height: 20, marginLeft: -10, borderRadius: 10, background: palette.accent, boxShadow: `0 0 24px ${palette.glow}`}} />
					{[0, 0.25, 0.5, 0.75, 1].map((m) => (
						<div key={m} style={{position: 'absolute', left: `${m * 100}%`, top: -10, width: 2, height: 24, background: alpha(palette.text, 0.3)}} />
					))}
				</div>
			</AbsoluteFill>
			<Captions captions={captions} zone="top" />
		</AbsoluteFill>
	);
};
