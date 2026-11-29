/**
 * Motion helpers. Everything is timed in SECONDS and eased, so motion looks
 * the same at any frame rate and is buttery at 60 fps. Never animate with a
 * linear ramp unless it is a constant drift.
 */
import {Easing, interpolate, random, useCurrentFrame, useVideoConfig} from 'remotion';
import {noise2D} from '@remotion/noise';

export const EASE = {
	/** Smooth start and end: camera moves, slow reveals */
	inOut: Easing.bezier(0.65, 0, 0.35, 1),
	/** Fast start, long soft landing: text and number entrances */
	out: Easing.bezier(0.16, 1, 0.3, 1),
	/** Slow start: exits */
	in: Easing.bezier(0.7, 0, 0.84, 0),
	/** Very gentle sine-like */
	soft: Easing.bezier(0.45, 0, 0.55, 1),
	/** Overshoot for punchy pops */
	back: Easing.bezier(0.34, 1.56, 0.64, 1),
};

const clampOpts = {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'} as const;

/** 0..1 progress between t0 and t1 (seconds), eased. */
export const ramp = (t: number, t0: number, t1: number, easing = EASE.inOut) =>
	t1 <= t0 ? (t >= t1 ? 1 : 0) : interpolate(t, [t0, t1], [0, 1], {...clampOpts, easing});

/** Map t through keyframes with one easing per segment. */
export const keys = (t: number, input: number[], output: number[], easing = EASE.inOut) =>
	interpolate(t, input, output, {...clampOpts, easing});

/** Fade in at start and out at end of a span of `dur` seconds. */
export const fadeInOut = (t: number, dur: number, fadeIn = 0.6, fadeOut = 0.6) =>
	Math.min(ramp(t, 0, fadeIn, EASE.out), 1 - ramp(t, dur - fadeOut, dur, EASE.in));

export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** Smooth, deterministic 1D noise in -1..1 */
export const smoothNoise = (seed: string | number, t: number, speed = 1) =>
	noise2D(String(seed), t * speed, 0.37);

/** Deterministic random 0..1 */
export const rand = (seed: string | number) => random(String(seed));

/** Current time inside the nearest Sequence in seconds (prefer useSceneTime in scenes). */
export const useTime = () => {
	const frame = useCurrentFrame();
	const {fps, durationInFrames} = useVideoConfig();
	return {t: frame / fps, dur: durationInFrames / fps, frame, fps};
};

/** Positive modulo */
export const mod = (a: number, n: number) => ((a % n) + n) % n;
