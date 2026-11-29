/**
 * The YouTube thumbnail (1280x720): the most dramatic scene of the video,
 * frozen at its best moment and graded punchier, with huge bold text and
 * the Outrun Physics mark. Same layout on every video so the channel is
 * recognisable at a glance.
 */
import React, {useMemo} from 'react';
import {AbsoluteFill} from 'remotion';
import type {Storyboard} from '../storyboard/schema';
import {buildTimeline, type TimelineScene} from '../storyboard/timeline';
import {makePalette, tonePalette} from '../storyboard/palette';
import {LookContext, SceneContext} from './core/context';
import {FONT_SETS} from './core/fonts';
import {CameraRig} from './core/Camera';
import {SceneView} from './scenes';
import {BRAND, LogoMark} from './brand/Brand';
import {Grain} from './core/Overlay';

export type ThumbnailProps = {
	storyboard: Storyboard;
	/** Scene to show; defaults to the first thumbnailCandidate, else the first reveal */
	sceneId: string | null;
	/** 0..1 moment inside that scene */
	at: number;
};

export const pickThumbnailScene = (sb: Storyboard) =>
	sb.scenes.find((s) => s.thumbnailCandidate && !['titleCard', 'statement', 'ending', 'chart', 'scaleCompare'].includes(s.type)) ??
	sb.scenes.find((s) => s.reveal && ['skyline', 'globe', 'space', 'landscape', 'worldMap', 'oceanSection'].includes(s.type)) ??
	sb.scenes.find((s) => ['skyline', 'globe', 'space', 'landscape'].includes(s.type)) ??
	sb.scenes[0];

export const Thumbnail: React.FC<ThumbnailProps> = ({storyboard, sceneId, at}) => {
	const fps = 30;
	const tl = useMemo(() => buildTimeline(storyboard, fps), [storyboard]);
	const scene = (sceneId && storyboard.scenes.find((s) => s.id === sceneId)) || pickThumbnailScene(storyboard);
	const item = tl.items.find((i): i is TimelineScene => i.kind === 'scene' && i.scene.id === scene.id)!;
	const palette = tonePalette(makePalette(storyboard.meta.palette.family, storyboard.meta.palette.accentShift), scene.tone);
	const fonts = FONT_SETS[storyboard.meta.fonts];
	const look = {palette, fonts, seed: storyboard.meta.seed, hideText: true, audit: false, bare: true};
	const frame = Math.round(item.durationInFrames * at);
	const words = storyboard.meta.thumbnailText.toUpperCase().split(/\s+/);
	const lastWord = words.pop() ?? '';
	const size = words.join(' ').length + lastWord.length > 16 ? 132 : 156;
	return (
		<AbsoluteFill style={{background: '#000', overflow: 'hidden'}}>
			{/* The scene, rendered at 1920x1080 and scaled down; captions hidden */}
			<div style={{position: 'absolute', width: 1920, height: 1080, transform: 'translateX(180px) scale(0.74)', transformOrigin: '0 50%', filter: 'contrast(1.15) saturate(1.25) brightness(1.05)'}}>
				<LookContext.Provider value={look}>
					<SceneContext.Provider value={{dur: item.durationInFrames / fps, transIn: 0, seed: `${storyboard.meta.seed}-${scene.id}`, intensity: scene.audio.intensity, fixedT: frame / fps}}>
						<CameraRig spec={{move: 'still', intensity: 0}}>
							<SceneView scene={scene} captions={[]} />
						</CameraRig>
					</SceneContext.Provider>
				</LookContext.Provider>
			</div>
			{/* Darken the text side for punch and legibility */}
			<AbsoluteFill style={{background: 'linear-gradient(90deg, rgba(0,0,0,0.78) 0%, rgba(0,0,0,0.45) 42%, rgba(0,0,0,0) 70%)'}} />
			<AbsoluteFill style={{background: 'radial-gradient(ellipse 80% 80% at 60% 50%, transparent 55%, rgba(0,0,0,0.55) 100%)'}} />
			<AbsoluteFill style={{justifyContent: 'center', paddingLeft: 64, paddingRight: 420}}>
				<div
					style={{
						fontFamily: fonts.display,
						fontWeight: fonts.displayWeight,
						fontSize: size,
						lineHeight: 0.92,
						color: '#ffffff',
						textTransform: 'uppercase',
						WebkitTextStroke: '3px #000',
						paintOrder: 'stroke fill',
						textShadow: '0 6px 0 rgba(0,0,0,0.55), 0 0 40px rgba(0,0,0,0.6)',
						letterSpacing: '0.01em',
					}}
				>
					{words.join(' ')} <span style={{color: palette.accent}}>{lastWord}</span>
				</div>
			</AbsoluteFill>
			{/* Channel mark: same corner, every video */}
			<div style={{position: 'absolute', left: 56, top: 40, display: 'flex', alignItems: 'center', gap: 14}}>
				<LogoMark size={70} glow={0.6} />
				<div style={{fontFamily: fonts.body, fontWeight: 800, fontSize: 24, letterSpacing: '0.32em', color: BRAND.ivory, textShadow: '0 2px 8px rgba(0,0,0,0.8)'}}>WHAT IF</div>
			</div>
			<div style={{position: 'absolute', left: 0, right: 0, bottom: 0, height: 10, background: `linear-gradient(90deg, ${BRAND.gold}, ${palette.accent})`}} />
			<Grain opacity={0.04} />
		</AbsoluteFill>
	);
};
