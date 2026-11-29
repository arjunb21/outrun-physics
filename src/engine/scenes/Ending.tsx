import React from 'react';
import {AbsoluteFill} from 'remotion';
import type {SceneOf} from '../../storyboard/schema';
import type {TimedCaption} from '../../storyboard/timeline';
import {alpha, mix} from '../../storyboard/palette';
import {GlowClouds, GradientSky} from '../core/Backdrop';
import {Layer} from '../core/Camera';
import {Particles} from '../core/Particles';
import {useLook, useSceneTime} from '../core/context';
import {EASE, ramp, smoothNoise} from '../core/motion';
import {AuditText, Captions} from '../core/Text';

const SET: Record<string, [string, string, string]> = {
	dawn: ['#0d1630', '#e89a6a', '#ffd9a0'],
	dusk: ['#120f2a', '#9a4a5a', '#ffb07a'],
	night: ['#03050d', '#141c38', '#8fa8ff'],
	space: ['#010208', '#0a1024', '#8fc8ff'],
};

/** A quiet final scene: a horizon (or deep space), slow light, one last thought. */
export const Ending: React.FC<{scene: SceneOf<'ending'>; captions: TimedCaption[]}> = ({scene, captions}) => {
	const v = scene.visual;
	const {palette, fonts} = useLook();
	const {t, dur, seed, transIn} = useSceneTime();
	const [top, horizon, glow] = SET[v.setting].map((c) => mix(c, palette.bg1, 0.15));
	const s0 = transIn + 0.6;
	const lineP = ramp(t, s0, s0 + 2.2, EASE.out);
	const subP = ramp(t, s0 + 1.8, s0 + 3.6, EASE.out);
	const rise = ramp(t, 0, dur, EASE.soft);
	const exit = ramp(t, dur - 1.2, dur, EASE.in);
	const hills: string[] = [];
	for (let x = -260; x <= 2180; x += 30) hills.push(`${x},${(905 + smoothNoise(seed + 'h', x * 0.0018) * 40).toFixed(1)}`);
	return (
		<AbsoluteFill>
			<Layer depth={0.08}>
				<GradientSky top={top} bottom={horizon} glowAt={[0.5, 0.86 - rise * 0.06]} glowColor={glow} glowSize={0.9} />
				<Particles kind="stars" seed={seed} intensity={v.setting === 'dawn' ? 0.25 : 0.6} opacity={v.setting === 'dawn' ? 1 - rise * 0.7 : 1} />
			</Layer>
			<Layer depth={0.2}>
				<GlowClouds color={glow} strength={0.07} seed={seed} />
			</Layer>
			{v.setting !== 'space' ? (
				<Layer depth={0.6}>
					<svg width={1920} height={1080} style={{position: 'absolute', overflow: 'visible'}}>
						<path d={`M-260,1300 L${hills.join(' L')} L2180,1300 Z`} fill={mix(top, '#000000', 0.55)} />
						<rect x={-260} y={900} width={2440} height={3} fill={alpha(glow, 0.35)} />
					</svg>
				</Layer>
			) : null}
			<Layer depth={0.9}>
				<Particles kind="dust" seed={seed} intensity={0.3} color={glow} opacity={0.6} />
			</Layer>
			<AbsoluteFill style={{justifyContent: 'center', alignItems: 'center', opacity: 1 - exit, marginTop: -60}}>
				<AuditText kind="ending-line" color={palette.text} style={{fontFamily: fonts.body, fontWeight: 600, fontSize: 64, lineHeight: 1.2, color: palette.text, textAlign: 'center', maxWidth: 1400, opacity: lineP, transform: `translateY(${(1 - lineP) * 18}px)`, letterSpacing: '-0.005em', textWrap: 'balance', textShadow: '0 2px 20px rgba(0,0,0,0.6)'}}>
					{v.line}
				</AuditText>
				{v.subline ? (
					<AuditText kind="ending-sub" color={palette.textDim} style={{fontFamily: fonts.body, fontWeight: 500, fontSize: 42, fontStyle: 'italic', color: palette.textDim, textAlign: 'center', maxWidth: 1300, marginTop: 30, opacity: subP}}>
						{v.subline}
					</AuditText>
				) : null}
			</AbsoluteFill>
			<Captions captions={captions} zone="bottom" />
		</AbsoluteFill>
	);
};
