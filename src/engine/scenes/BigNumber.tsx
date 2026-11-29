import React from 'react';
import {AbsoluteFill} from 'remotion';
import type {SceneOf} from '../../storyboard/schema';
import type {TimedCaption} from '../../storyboard/timeline';
import {alpha} from '../../storyboard/palette';
import {Backdrop} from '../core/Backdrop';
import {Layer} from '../core/Camera';
import {useLook, useSceneTime} from '../core/context';
import {EASE, ramp} from '../core/motion';
import {AuditText, Captions, StableDigits, formatPlain, splitNumber} from '../core/Text';
import {asNumber} from '../core/values';

/** A huge number that counts up, lands with a pulse, then explains itself. */
export const BigNumber: React.FC<{scene: SceneOf<'bigNumber'>; captions: TimedCaption[]}> = ({scene, captions}) => {
	const v = scene.visual;
	const {palette, fonts} = useLook();
	const {t, dur, seed, transIn} = useSceneTime();
	const target = asNumber(v.value, `${scene.id}.visual.value`);
	const f = splitNumber(target, v.decimals, v.compact);
	const start = transIn * 0.5 + 0.25;
	const countDur = v.countUp ? Math.min(2.4, dur * 0.4) : 0.01;
	const cp = ramp(t, start, start + countDur, EASE.out);
	const current = f.value * cp;
	const numText = `${v.prefix ?? ''}${formatPlain(current, f.decimals)}`;
	const landed = start + countDur;
	const pulse = ramp(t, landed - 0.05, landed + 0.25, EASE.out) * (1 - ramp(t, landed + 0.25, landed + 1.4, EASE.inOut));
	const appear = ramp(t, transIn * 0.3, start + 0.5, EASE.out);
	const wordP = ramp(t, landed - 0.2, landed + 0.5, EASE.out);
	const labelP = ramp(t, landed + 0.1, landed + 0.9, EASE.out);
	const compP = ramp(t, landed + 1.0, landed + 1.8, EASE.out);
	const exit = ramp(t, dur - 0.6, dur, EASE.in);
	const len = numText.length + (f.word ? 0 : (v.unit?.length ?? 0) * 0.5);
	const size = Math.min(330, Math.floor(1500 / (Math.max(3, len) * (fonts.displayWidth + 0.1))));
	const hasBottomText = Boolean(v.comparison) || captions.length > 0;

	return (
		<AbsoluteFill>
			<Backdrop kind={v.backdrop} intensity={0.4} seed={seed} />
			{/* Fine grid that slides slowly: a data-room feel */}
			<Layer depth={0.35}>
				<AbsoluteFill
					style={{
						opacity: 0.35 * appear,
						backgroundImage: `linear-gradient(${alpha(palette.text, 0.06)} 1px, transparent 1px), linear-gradient(90deg, ${alpha(palette.text, 0.06)} 1px, transparent 1px)`,
						backgroundSize: '80px 80px',
						backgroundPosition: `${(t * 6).toFixed(2)}px ${(t * 3).toFixed(2)}px`,
						maskImage: 'radial-gradient(ellipse 60% 55% at 50% 50%, black 30%, transparent 75%)',
					}}
				/>
			</Layer>
			{/* Shock ring when the number lands */}
			<AbsoluteFill style={{justifyContent: 'center', alignItems: 'center'}}>
				<div
					style={{
						width: 300 + ramp(t, landed, landed + 1.4, EASE.out) * 1100,
						height: 300 + ramp(t, landed, landed + 1.4, EASE.out) * 1100,
						borderRadius: '50%',
						border: `2px solid ${alpha(palette.accent, 0.5 * (1 - ramp(t, landed, landed + 1.4, EASE.out)))}`,
						opacity: t > landed ? 1 : 0,
						position: 'absolute',
					}}
				/>
			</AbsoluteFill>
			<AbsoluteFill style={{background: `radial-gradient(ellipse 38% 28% at 50% 44%, ${alpha(palette.glow, 0.16 + pulse * 0.3)} 0%, transparent 70%)`}} />
			<AbsoluteFill style={{justifyContent: 'center', alignItems: 'center', opacity: appear * (1 - exit), marginTop: hasBottomText ? -110 : -30}}>
				<div style={{display: 'flex', alignItems: 'baseline', gap: 24}}>
					<AuditText
						kind="big-number"
						color={palette.text}
						style={{
							fontFamily: fonts.display,
							fontWeight: fonts.displayWeight,
							fontSize: size,
							lineHeight: 1,
							color: palette.text,
							transform: `scale(${(1 + pulse * 0.05).toFixed(4)})`,
							textShadow: `0 0 ${50 + pulse * 70}px ${alpha(palette.glow, 0.5)}`,
						}}
					>
						<StableDigits text={numText} digitWidth={fonts.displayWidth + 0.1} />
					</AuditText>
					{!f.word && v.unit ? (
						<AuditText kind="big-unit" color={palette.accent} style={{fontFamily: fonts.display, fontWeight: fonts.displayWeight, fontSize: size * 0.36, color: palette.accent, opacity: wordP}}>
							{v.unit}
						</AuditText>
					) : null}
				</div>
				{f.word || f.sci !== undefined ? (
					<AuditText
						kind="big-word"
						color={palette.accent}
						style={{
							fontFamily: fonts.display,
							fontWeight: fonts.displayWeight,
							fontSize: 96,
							letterSpacing: '0.12em',
							color: palette.accent,
							textTransform: 'uppercase',
							marginTop: -4,
							opacity: wordP,
							transform: `translateY(${(1 - wordP) * 20}px)`,
						}}
					>
						{f.sci !== undefined ? `× 10^${f.sci}` : f.word}
						{v.unit ? ` ${v.unit}` : ''}
					</AuditText>
				) : null}
				<AuditText
					kind="big-label"
					color={palette.text}
					style={{fontFamily: fonts.body, fontWeight: 600, fontSize: 50, color: palette.text, marginTop: 20, opacity: labelP, transform: `translateY(${(1 - labelP) * 16}px)`, textAlign: 'center', maxWidth: 1400}}
				>
					{v.label}
				</AuditText>
				{v.comparison ? (
					<AuditText
						kind="big-comparison"
						color={palette.textDim}
						style={{fontFamily: fonts.body, fontWeight: 500, fontSize: 42, fontStyle: 'italic', color: palette.textDim, marginTop: 18, opacity: compP, textAlign: 'center', maxWidth: 1400}}
					>
						{v.comparison}
					</AuditText>
				) : null}
			</AbsoluteFill>
			<Captions captions={captions} zone="bottom" />
		</AbsoluteFill>
	);
};
