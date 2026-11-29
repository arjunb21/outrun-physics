/**
 * Scene transitions. Built-ins (fade, slide, wipe) plus custom cinematic
 * ones: dip to black, light flash, zoom-through, glitch and the VHS-style
 * "rewind" used after the cold open. All eased, all cheap to render.
 */
import React from 'react';
import {AbsoluteFill} from 'remotion';
import type {TransitionPresentation, TransitionPresentationComponentProps} from '@remotion/transitions';
import {fade} from '@remotion/transitions/fade';
import {slide} from '@remotion/transitions/slide';
import {wipe} from '@remotion/transitions/wipe';
import type {Transition} from '../../storyboard/schema';
import {EASE, rand} from './motion';

type P = Record<string, unknown>;
type C = TransitionPresentationComponentProps<P>;

const DipToBlack: React.FC<C> = ({children, presentationDirection, presentationProgress: p}) => {
	// No background here: this wrapper stays mounted for the whole scene, and an opaque
	// backing would hide the previous scene during this scene's own incoming transition.
	// The video's dark background provides the "dip".
	const o = presentationDirection === 'exiting' ? 1 - Math.min(1, p * 2) : Math.max(0, p * 2 - 1);
	return <AbsoluteFill style={{opacity: EASE.inOut(o)}}>{children}</AbsoluteFill>;
};

const Flash: React.FC<C> = ({children, presentationDirection, presentationProgress: p}) => {
	if (presentationDirection === 'entering' && p >= 0.999) return <AbsoluteFill>{children}</AbsoluteFill>;
	if (presentationDirection === 'exiting') {
		return <AbsoluteFill style={{opacity: 1 - EASE.inOut(p)}}>{children}</AbsoluteFill>;
	}
	const white = Math.sin(Math.PI * p) ** 2;
	return (
		<AbsoluteFill>
			<AbsoluteFill style={{opacity: EASE.inOut(p)}}>{children}</AbsoluteFill>
			<AbsoluteFill style={{background: '#fff8ee', opacity: white * 0.85, mixBlendMode: 'screen'}} />
		</AbsoluteFill>
	);
};

const ZoomThrough: React.FC<C> = ({children, presentationDirection, presentationProgress: p}) => {
	const e = EASE.inOut(p);
	if (presentationDirection === 'exiting') {
		return <AbsoluteFill style={{transform: `scale(${1 + e * 0.35})`, opacity: 1 - e}}>{children}</AbsoluteFill>;
	}
	return <AbsoluteFill style={{transform: `scale(${0.86 + e * 0.14})`, opacity: e}}>{children}</AbsoluteFill>;
};

const Glitch: React.FC<C> = ({children, presentationDirection, presentationProgress: p, presentationDurationInFrames: d}) => {
	if ((presentationDirection === 'exiting' && p <= 0.001) || (presentationDirection === 'entering' && p >= 0.999)) {
		return <AbsoluteFill>{children}</AbsoluteFill>;
	}
	const step = Math.floor(p * d);
	const jx = (rand('gj' + step) - 0.5) * 60 * Math.sin(Math.PI * p);
	const show = presentationDirection === 'exiting' ? p < 0.5 : p >= 0.5;
	return (
		<AbsoluteFill style={{opacity: show ? 1 : 0, transform: `translateX(${jx.toFixed(1)}px)`}}>
			{children}
			<AbsoluteFill
				style={{
					opacity: Math.sin(Math.PI * p) * 0.5,
					backgroundImage: 'repeating-linear-gradient(0deg, rgba(255,255,255,0.12) 0px, rgba(255,255,255,0.12) 2px, transparent 2px, transparent 6px)',
					mixBlendMode: 'overlay',
				}}
			/>
		</AbsoluteFill>
	);
};

/** VHS rewind: the cold open "winds back" to the beginning. */
const Rewind: React.FC<C> = ({children, presentationDirection, presentationProgress: p, presentationDurationInFrames: d}) => {
	if (presentationDirection === 'entering') {
		const o = Math.max(0, (p - 0.6) / 0.4);
		return <AbsoluteFill style={{opacity: EASE.inOut(o)}}>{children}</AbsoluteFill>;
	}
	// Presentations stay mounted for the whole scene at progress 0: draw nothing extra then
	if (p <= 0.001) return <AbsoluteFill>{children}</AbsoluteFill>;
	const step = Math.floor(p * d);
	const shake = (rand('rw' + step) - 0.5) * 30 * p;
	const fadeOut = 1 - Math.max(0, (p - 0.55) / 0.45);
	const bandY = (p * 7 % 1) * 100;
	return (
		<AbsoluteFill style={{opacity: EASE.inOut(fadeOut)}}>
			<AbsoluteFill style={{transform: `translateX(${shake.toFixed(1)}px) skewX(${(p * 4).toFixed(2)}deg)`, filter: `saturate(${1 - p * 0.8}) contrast(${1 + p * 0.3})`}}>{children}</AbsoluteFill>
			<AbsoluteFill style={{background: `linear-gradient(180deg, transparent ${bandY - 4}%, rgba(255,255,255,0.35) ${bandY}%, transparent ${bandY + 3}%)`}} />
			<AbsoluteFill
				style={{
					opacity: 0.25 + p * 0.4,
					backgroundImage: 'repeating-linear-gradient(0deg, rgba(0,0,0,0.35) 0px, rgba(0,0,0,0.35) 2px, transparent 2px, transparent 5px)',
				}}
			/>
			<AbsoluteFill style={{justifyContent: 'center', alignItems: 'center'}}>
				<svg width={220} height={120} viewBox="0 0 220 120" style={{opacity: Math.min(1, p * 3) * 0.9}}>
					<polygon points="110,10 110,110 10,60" fill="#ffffff" />
					<polygon points="210,10 210,110 110,60" fill="#ffffff" />
				</svg>
			</AbsoluteFill>
		</AbsoluteFill>
	);
};

const custom = (component: React.FC<C>): TransitionPresentation<P> => ({component, props: {} as P});

export const presentationFor = (t: Transition): TransitionPresentation<Record<string, unknown>> => {
	switch (t) {
		case 'fade':
			return fade() as unknown as TransitionPresentation<Record<string, unknown>>;
		case 'slide':
			return slide({direction: 'from-right'}) as unknown as TransitionPresentation<Record<string, unknown>>;
		case 'wipe':
			return wipe({direction: 'from-left'}) as unknown as TransitionPresentation<Record<string, unknown>>;
		case 'dipToBlack':
			return custom(DipToBlack) as unknown as TransitionPresentation<Record<string, unknown>>;
		case 'flash':
			return custom(Flash) as unknown as TransitionPresentation<Record<string, unknown>>;
		case 'zoomThrough':
			return custom(ZoomThrough) as unknown as TransitionPresentation<Record<string, unknown>>;
		case 'glitch':
			return custom(Glitch) as unknown as TransitionPresentation<Record<string, unknown>>;
		case 'rewind':
			return custom(Rewind) as unknown as TransitionPresentation<Record<string, unknown>>;
		default:
			return fade() as unknown as TransitionPresentation<Record<string, unknown>>;
	}
};
