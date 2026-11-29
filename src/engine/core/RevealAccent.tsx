/**
 * Extra punch on "wait, what?" scenes: a quick soft bloom and an accent
 * ring sweeping outwards just as the scene lands.
 */
import React from 'react';
import {AbsoluteFill} from 'remotion';
import {alpha} from '../../storyboard/palette';
import {useLook, useSceneTime} from './context';
import {EASE, ramp} from './motion';

export const RevealAccent: React.FC = () => {
	const {palette} = useLook();
	const {t, transIn} = useSceneTime();
	const t0 = transIn;
	const bloom = ramp(t, t0, t0 + 0.12, EASE.out) * (1 - ramp(t, t0 + 0.12, t0 + 0.9, EASE.out));
	const ring = ramp(t, t0, t0 + 1.3, EASE.out);
	if (t > t0 + 1.4) return null;
	return (
		<AbsoluteFill style={{pointerEvents: 'none'}}>
			<AbsoluteFill style={{background: `radial-gradient(ellipse 60% 55% at 50% 50%, ${alpha('#ffffff', 0.35 * bloom)} 0%, ${alpha(palette.glow, 0.25 * bloom)} 40%, transparent 75%)`, mixBlendMode: 'screen'}} />
			<AbsoluteFill style={{justifyContent: 'center', alignItems: 'center'}}>
				<div style={{width: 200 + ring * 2200, height: 200 + ring * 2200, borderRadius: '50%', border: `3px solid ${alpha(palette.accent, 0.6 * (1 - ring))}`, position: 'absolute'}} />
			</AbsoluteFill>
		</AbsoluteFill>
	);
};
