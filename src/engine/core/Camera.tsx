/**
 * A virtual camera for each scene. The camera move (zoom, pan, tilt, orbit,
 * shake...) is computed once per frame and shared through context; each
 * <Layer depth={...}> applies a fraction of it, which gives real parallax:
 * far layers move little, near layers move a lot.
 */
import React, {createContext, useContext, useMemo} from 'react';
import {AbsoluteFill} from 'remotion';
import type {Camera as CameraSpec} from '../../storyboard/schema';
import {EASE, ramp, smoothNoise} from './motion';
import {useSceneTime} from './context';

export type CameraState = {x: number; y: number; scale: number; rotate: number};

const CameraContext = createContext<CameraState>({x: 0, y: 0, scale: 1, rotate: 0});

export const useCamera = () => useContext(CameraContext);

export const computeCamera = (
	spec: CameraSpec,
	t: number,
	dur: number,
	seed: string,
): CameraState => {
	const k = 0.35 + spec.intensity * 0.65;
	// One long eased progress across the whole scene: slow, cinematic
	const p = ramp(t, 0, dur, EASE.inOut);
	const pOut = ramp(t, 0, dur, EASE.out);
	// Constant gentle handheld drift on every move except "still"
	const driftAmp = spec.move === 'still' ? 0 : 10 * k;
	const dx = smoothNoise(seed + 'dx', t, 0.12) * driftAmp;
	const dy = smoothNoise(seed + 'dy', t, 0.1) * driftAmp * 0.7;
	let x = dx;
	let y = dy;
	let scale = 1.04;
	let rotate = 0;
	switch (spec.move) {
		case 'still':
			scale = 1.02;
			break;
		case 'drift':
			scale = 1.04 + 0.03 * k * p;
			break;
		case 'slowZoomIn':
			scale = 1.03 + 0.14 * k * p;
			break;
		case 'slowZoomOut':
			scale = 1.03 + 0.14 * k * (1 - p);
			break;
		case 'pushIn':
			scale = 1.03 + 0.3 * k * pOut;
			break;
		case 'pullBack':
			scale = 1.03 + 0.3 * k * (1 - pOut);
			break;
		case 'panLeft':
			x += (1 - 2 * p) * 70 * k;
			scale = 1.08;
			break;
		case 'panRight':
			x += (2 * p - 1) * 70 * k;
			scale = 1.08;
			break;
		case 'tiltUp':
			y += (2 * p - 1) * 55 * k;
			scale = 1.08;
			break;
		case 'tiltDown':
			y += (1 - 2 * p) * 55 * k;
			scale = 1.08;
			break;
		case 'orbit':
			rotate = (p - 0.5) * 3 * k;
			x += (p - 0.5) * 60 * k;
			scale = 1.08 + 0.04 * p;
			break;
		case 'shake': {
			// Strong at the start, settling smoothly (noise, never random jumps)
			const decay = 1 - ramp(t, 0, Math.min(2.2, dur), EASE.out);
			const amp = (6 + 22 * k) * (0.15 + 0.85 * decay);
			x += smoothNoise(seed + 'sx', t, 2.6) * amp;
			y += smoothNoise(seed + 'sy', t, 2.9) * amp;
			rotate = smoothNoise(seed + 'sr', t, 1.8) * 0.5 * decay;
			scale = 1.06;
			break;
		}
	}
	return {x, y, scale, rotate};
};

export const CameraRig: React.FC<{spec: CameraSpec; children: React.ReactNode}> = ({spec, children}) => {
	const {t, dur, seed} = useSceneTime();
	const cam = computeCamera(spec, t, dur, seed);
	return <CameraContext.Provider value={cam}>{children}</CameraContext.Provider>;
};

/**
 * A parallax layer. depth 0 = fixed to the screen, 1 = moves fully with the
 * camera; values above 1 are foreground elements that move even faster.
 * The layer is oversized so pans never show an edge.
 */
export const Layer: React.FC<{
	depth: number;
	children: React.ReactNode;
	style?: React.CSSProperties;
	bleed?: number;
}> = ({depth, children, style, bleed = 6}) => {
	const cam = useCamera();
	const s = 1 + (cam.scale - 1) * depth;
	const transform = useMemo(
		() =>
			`translate3d(${(cam.x * depth).toFixed(3)}px, ${(cam.y * depth).toFixed(3)}px, 0) scale(${s.toFixed(5)}) rotate(${(cam.rotate * depth).toFixed(4)}deg)`,
		[cam.x, cam.y, cam.rotate, depth, s],
	);
	return (
		<AbsoluteFill
			style={{
				inset: `-${bleed}%`,
				width: `${100 + bleed * 2}%`,
				height: `${100 + bleed * 2}%`,
				transform,
				transformOrigin: '50% 50%',
				...style,
			}}
		>
			<div style={{position: 'absolute', inset: `${(bleed / (100 + bleed * 2)) * 100}%`}}>{children}</div>
		</AbsoluteFill>
	);
};
