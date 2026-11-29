/**
 * Finishing layers drawn over the whole video: subtle film grain (also
 * hides gradient banding after YouTube compression) and a vignette.
 */
import React from 'react';
import {AbsoluteFill, staticFile, useCurrentFrame} from 'remotion';
import {rand} from './motion';

export const Grain: React.FC<{opacity?: number}> = ({opacity = 0.055}) => {
	const frame = useCurrentFrame();
	// New grain pattern every 2 frames (30 Hz) like real film
	const k = Math.floor(frame / 2);
	const x = Math.floor(rand('gx' + k) * 256);
	const y = Math.floor(rand('gy' + k) * 256);
	return (
		<AbsoluteFill
			style={{
				backgroundImage: `url(${staticFile('grain.png')})`,
				backgroundRepeat: 'repeat',
				backgroundPosition: `${x}px ${y}px`,
				opacity,
				mixBlendMode: 'overlay',
				pointerEvents: 'none',
			}}
		/>
	);
};

export const Vignette: React.FC<{strength?: number}> = ({strength = 0.55}) => (
	<AbsoluteFill
		style={{
			background: `radial-gradient(ellipse 75% 70% at 50% 48%, transparent 55%, rgba(0,0,0,${strength * 0.6}) 85%, rgba(0,0,0,${strength}) 100%)`,
			pointerEvents: 'none',
		}}
	/>
);
