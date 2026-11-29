/**
 * Contexts that give every component the video's palette and fonts, and the
 * current scene's own timing (so components never guess their duration).
 */
import {createContext, useContext} from 'react';
import {useCurrentFrame, useVideoConfig} from 'remotion';
import type {Palette} from '../../storyboard/palette';
import type {FontSet} from './fonts';

export type VideoLook = {
	palette: Palette;
	fonts: FontSet;
	seed: number;
	/** Hide all text (used by QA to measure the background behind text) */
	hideText: boolean;
	/** Report text boxes for the automatic layout audit */
	audit: boolean;
	/** Thumbnail mode: no labels or captions at all */
	bare?: boolean;
};

export const LookContext = createContext<VideoLook | null>(null);

export const useLook = () => {
	const v = useContext(LookContext);
	if (!v) throw new Error('LookContext missing');
	return v;
};

export type SceneTiming = {
	/** Scene length in seconds */
	dur: number;
	/** Seconds of incoming transition at the start */
	transIn: number;
	/** A stable string seed for this scene */
	seed: string;
	/** 0..1 overall intensity of the scene */
	intensity: number;
	/** Fixed scene time in seconds (thumbnails freeze a scene at one moment) */
	fixedT?: number;
};

export const SceneContext = createContext<SceneTiming>({dur: 5, transIn: 0, seed: 'x', intensity: 0.5});

/** Seconds since the scene started, and the scene's length. */
export const useSceneTime = () => {
	const frame = useCurrentFrame();
	const {fps} = useVideoConfig();
	const s = useContext(SceneContext);
	const t = s.fixedT ?? frame / fps;
	return {t, dur: s.dur, fps, frame: s.fixedT !== undefined ? Math.round(s.fixedT * fps) : frame, seed: s.seed, transIn: s.transIn, intensity: s.intensity};
};
