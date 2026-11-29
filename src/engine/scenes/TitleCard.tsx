import React from 'react';
import {AbsoluteFill} from 'remotion';
import type {SceneOf} from '../../storyboard/schema';
import type {TimedCaption} from '../../storyboard/timeline';
import {alpha} from '../../storyboard/palette';
import {Backdrop} from '../core/Backdrop';
import {Layer} from '../core/Camera';
import {useLook, useSceneTime} from '../core/context';
import {fitDisplaySize} from '../core/fonts';
import {EASE, ramp} from '../core/motion';
import {AuditText, Captions} from '../core/Text';

/** Big cinematic title: words rise out of a mask one after another. */
export const TitleCard: React.FC<{scene: SceneOf<'titleCard'>; captions: TimedCaption[]}> = ({scene, captions}) => {
	const v = scene.visual;
	const {palette, fonts} = useLook();
	const {t, dur, seed, transIn} = useSceneTime();
	const start = transIn * 0.6 + 0.15;
	const words = v.title.toUpperCase().split(/\s+/);
	const lines = v.title.length > 22 ? 2 : 1;
	const size = fitDisplaySize(v.title, 1560, 210, fonts.displayWidth, lines);
	const kickerP = ramp(t, start, start + 0.8, EASE.out);
	const lineP = ramp(t, start + 0.2, start + 1.4, EASE.inOut);
	const subP = ramp(t, start + 0.9 + words.length * 0.09, start + 1.7 + words.length * 0.09, EASE.out);
	const exit = ramp(t, dur - 0.7, dur, EASE.in);
	const glowPulse = 0.85 + 0.15 * Math.sin(t * 1.3);
	const zoom = 1 + 0.035 * ramp(t, 0, dur, EASE.soft);

	return (
		<AbsoluteFill>
			<Backdrop kind={v.backdrop} intensity={v.intensity} seed={seed} />
			<Layer depth={0.15}>
				<AbsoluteFill
					style={{
						background: `radial-gradient(ellipse 42% 30% at 50% 50%, ${alpha(palette.glow, 0.22 * glowPulse)} 0%, transparent 70%)`,
						mixBlendMode: 'screen',
					}}
				/>
			</Layer>
			<AbsoluteFill style={{justifyContent: 'center', alignItems: 'center', opacity: 1 - exit, transform: `scale(${zoom.toFixed(5)})`}}>
				{v.kicker ? (
					<AuditText
						kind="kicker"
						color={palette.accent}
						style={{
							fontFamily: fonts.body,
							fontWeight: 800,
							fontSize: 34,
							letterSpacing: `${0.32 + 0.1 * (1 - kickerP)}em`,
							color: palette.accent,
							textTransform: 'uppercase',
							opacity: kickerP,
							transform: `translateY(${(1 - kickerP) * 14}px)`,
							marginBottom: 28,
						}}
					>
						{v.kicker}
					</AuditText>
				) : null}
				<AuditText
					kind="title"
					color={palette.text}
					style={{
						fontFamily: fonts.display,
						fontWeight: fonts.displayWeight,
						fontSize: size,
						lineHeight: 0.98,
						color: palette.text,
						textAlign: 'center',
						maxWidth: 1600,
						display: 'flex',
						flexWrap: 'wrap',
						justifyContent: 'center',
						columnGap: '0.24em',
						textShadow: `0 4px 30px ${alpha('#000000', 0.5)}`,
					}}
				>
					{words.map((w, i) => {
						const p = ramp(t, start + 0.1 + i * 0.09, start + 1.0 + i * 0.09, EASE.out);
						return (
							<span
								key={i}
								style={{
									display: 'inline-block',
									transform: `translateY(${((1 - p) * 0.35).toFixed(4)}em) scale(${(0.96 + 0.04 * p).toFixed(4)})`,
									opacity: p,
									letterSpacing: `${((1 - p) * 0.08).toFixed(4)}em`,
								}}
							>
								{w}
							</span>
						);
					})}
				</AuditText>
				<div style={{width: 520 * lineP, height: 3, marginTop: 34, background: `linear-gradient(90deg, transparent, ${palette.accent}, transparent)`, opacity: 0.85}} />
				{v.subtitle ? (
					<AuditText
						kind="subtitle"
						color={palette.textDim}
						style={{
							fontFamily: fonts.body,
							fontWeight: 500,
							fontSize: 46,
							color: palette.textDim,
							marginTop: 30,
							opacity: subP,
							transform: `translateY(${(1 - subP) * 16}px)`,
							textAlign: 'center',
							maxWidth: 1400,
						}}
					>
						{v.subtitle}
					</AuditText>
				) : null}
			</AbsoluteFill>
			<Captions captions={captions} zone="bottom" />
		</AbsoluteFill>
	);
};
