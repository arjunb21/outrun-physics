import React from 'react';
import {AbsoluteFill} from 'remotion';
import type {SceneOf} from '../../storyboard/schema';
import type {TimedCaption} from '../../storyboard/timeline';
import {alpha} from '../../storyboard/palette';
import {Backdrop} from '../core/Backdrop';
import {Layer} from '../core/Camera';
import {useLook, useSceneTime} from '../core/context';
import {fitDisplaySize} from '../core/fonts';
import {EASE, ramp, smoothNoise} from '../core/motion';
import {AuditText, Captions} from '../core/Text';

/** One huge line for "wait, what?" moments. */
export const Statement: React.FC<{scene: SceneOf<'statement'>; captions: TimedCaption[]}> = ({scene, captions}) => {
	const v = scene.visual;
	const {palette, fonts} = useLook();
	const {t, dur, seed, transIn} = useSceneTime();
	const s0 = transIn * 0.6 + 0.1;
	const impact = v.style === 'impact';
	const eerie = v.style === 'eerie';
	const words = v.text.split(/\s+/);
	const lines = v.text.length > 26 ? 2 : 1;
	const size = fitDisplaySize(v.text.toUpperCase(), 1600, impact ? 190 : 150, fonts.displayWidth, lines);
	const subP = ramp(t, s0 + (eerie ? 1.6 : 0.9), s0 + (eerie ? 2.8 : 1.7), EASE.out);
	const exit = ramp(t, dur - 0.6, dur, EASE.in);
	// impact: slam in from larger with a short settling shake
	const slam = ramp(t, s0, s0 + 0.35, EASE.out);
	const shake = impact ? (1 - ramp(t, s0 + 0.3, s0 + 1.1, EASE.out)) * (t > s0 + 0.3 ? 1 : 0) : 0;
	const jx = smoothNoise(seed + 'sx', t, 9) * 10 * shake;
	const jy = smoothNoise(seed + 'sy', t, 9) * 8 * shake;
	const color = v.style === 'question' ? palette.accent : palette.text;
	return (
		<AbsoluteFill>
			<Backdrop kind={v.backdrop} intensity={impact ? 0.7 : 0.4} seed={seed} />
			<Layer depth={0.2}>
				<AbsoluteFill style={{background: `radial-gradient(ellipse 50% 32% at 50% 48%, ${alpha(impact ? palette.danger : palette.glow, (impact ? 0.25 : 0.15) * (0.8 + 0.2 * Math.sin(t * 2)))} 0%, transparent 70%)`, mixBlendMode: 'screen'}} />
			</Layer>
			<AbsoluteFill style={{justifyContent: 'center', alignItems: 'center', opacity: 1 - exit, transform: `translate(${jx.toFixed(2)}px, ${jy.toFixed(2)}px)`}}>
				<AuditText
					kind="statement"
					color={color}
					style={{
						fontFamily: fonts.display,
						fontWeight: fonts.displayWeight,
						fontSize: size,
						lineHeight: 1.0,
						color,
						textTransform: 'uppercase',
						textAlign: 'center',
						maxWidth: 1640,
						display: 'flex',
						flexWrap: 'wrap',
						justifyContent: 'center',
						columnGap: '0.24em',
						textShadow: '0 6px 40px rgba(0,0,0,0.6)',
						transform: impact ? `scale(${(1.25 - 0.25 * slam).toFixed(4)})` : undefined,
						opacity: impact ? slam : 1,
					}}
				>
					{words.map((w, i) => {
						// eerie: words fade in slowly one by one; others: quick stagger
						const st = s0 + i * (eerie ? 0.32 : impact ? 0 : 0.12);
						const a = ramp(t, st, st + (eerie ? 1.1 : 0.5), EASE.out);
						return (
							<span key={i} style={{display: 'inline-block', opacity: impact ? 1 : a, transform: impact ? undefined : `translateY(${((1 - a) * 0.25).toFixed(3)}em)`}}>
								{w}
							</span>
						);
					})}
				</AuditText>
				{v.subtext ? (
					<AuditText kind="statement-sub" color={palette.textDim} style={{fontFamily: fonts.body, fontWeight: 500, fontSize: 46, color: palette.textDim, marginTop: 34, opacity: subP, transform: `translateY(${(1 - subP) * 14}px)`, textAlign: 'center', maxWidth: 1400}}>
						{v.subtext}
					</AuditText>
				) : null}
			</AbsoluteFill>
			<Captions captions={captions} zone="bottom" />
		</AbsoluteFill>
	);
};
