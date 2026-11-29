/**
 * The main Outrun Physics composition: storyboard in, finished video out.
 * Order: cold open -> rewind -> brand sting -> chapters -> end card.
 */
import React, {useMemo} from 'react';
import {AbsoluteFill, Sequence, staticFile, useCurrentFrame, useVideoConfig} from 'remotion';
import {Audio} from '@remotion/media';
import {TransitionSeries, linearTiming} from '@remotion/transitions';
import type {Storyboard} from '../storyboard/schema';
import {buildTimeline, type Timeline, type TimelineItem} from '../storyboard/timeline';
import {alpha, makePalette, tonePalette} from '../storyboard/palette';
import {LookContext, SceneContext, useLook, type VideoLook} from './core/context';
import {FONT_SETS} from './core/fonts';
import {CameraRig} from './core/Camera';
import {Grain, Vignette} from './core/Overlay';
import {presentationFor} from './core/transitions';
import {EASE, ramp} from './core/motion';
import {SceneView} from './scenes';
import {EndCard, IntroSting} from './brand/Brand';
import {TextAudit} from './audit/TextAudit';
import {RevealAccent} from './core/RevealAccent';

export type VideoProps = {
	storyboard: Storyboard;
	/** Path inside public/ of the finished audio mix (optional; final videos get audio muxed afterwards) */
	audioSrc: string | null;
	hideText: boolean;
	audit: boolean;
	/** Frame rate override for quick previews; final renders are always 60 */
	fps: number;
};

const ItemView: React.FC<{item: TimelineItem; storyboard: Storyboard}> = ({item, storyboard}) => {
	const {fps} = useVideoConfig();
	const look = useLook();
	const dur = item.durationInFrames / fps;
	const transIn = item.transitionInFrames / fps;
	if (item.kind !== 'scene') {
		return (
			<SceneContext.Provider value={{dur, transIn, seed: item.kind, intensity: 0.5}}>
				{item.kind === 'sting' ? <IntroSting /> : <EndCard title={storyboard.meta.title} />}
			</SceneContext.Provider>
		);
	}
	const {scene} = item;
	const toned = {...look, palette: tonePalette(look.palette, scene.tone)};
	return (
		<LookContext.Provider value={toned}>
			<SceneContext.Provider value={{dur, transIn, seed: `${storyboard.meta.seed}-${scene.id}`, intensity: scene.audio.intensity}}>
				<CameraRig spec={scene.camera}>
					<SceneView scene={scene} captions={item.captions} />
					{scene.reveal ? <RevealAccent /> : null}
				</CameraRig>
			</SceneContext.Provider>
		</LookContext.Provider>
	);
};

/** Small chapter tag in the top-right corner while the story plays. */
const ChapterHud: React.FC<{timeline: Timeline}> = ({timeline}) => {
	const frame = useCurrentFrame();
	const {fps} = useVideoConfig();
	const {palette, fonts, hideText} = useLook();
	if (hideText) return null;
	const current = [...timeline.chapters].reverse().find((c) => frame >= c.startFrame);
	if (!current || current.index === 0) return null;
	const sting = timeline.items.find((i) => i.kind === 'endCard');
	if (sting && frame >= sting.from) return null;
	const t = (frame - current.startFrame) / fps;
	// Appears a few seconds into the chapter (after its title card) and stays subtle
	const o = ramp(t, 3.5, 4.6, EASE.out) * 0.85;
	if (o <= 0) return null;
	return (
		<AbsoluteFill style={{alignItems: 'flex-end', padding: '56px 90px 0 0'}}>
			<div
				data-audit="text"
				data-audit-kind="hud"
				data-audit-color={palette.text}
				style={{opacity: o, fontFamily: fonts.body, fontWeight: 800, fontSize: 24, letterSpacing: '0.24em', color: palette.text, display: 'flex', gap: 16, alignItems: 'center', background: 'rgba(4,6,12,0.72)', padding: '6px 14px', borderRadius: 6}}
			>
				<span style={{color: palette.accent}}>{String(current.index).padStart(2, '0')}</span>
				<span style={{width: 26, height: 2, background: alpha(palette.textDim, 0.6)}} />
				<span>{current.timeLabel.toUpperCase()}</span>
			</div>
		</AbsoluteFill>
	);
};

export const OutrunPhysicsVideo: React.FC<VideoProps> = ({storyboard, audioSrc, hideText, audit}) => {
	const {fps} = useVideoConfig();
	const timeline = useMemo(() => buildTimeline(storyboard, fps), [storyboard, fps]);
	const look = useMemo<VideoLook>(
		() => ({
			palette: makePalette(storyboard.meta.palette.family, storyboard.meta.palette.accentShift),
			fonts: FONT_SETS[storyboard.meta.fonts],
			seed: storyboard.meta.seed,
			hideText,
			audit,
		}),
		[storyboard, hideText, audit],
	);

	return (
		<LookContext.Provider value={look}>
			<AbsoluteFill style={{background: look.palette.bg0, overflow: 'hidden'}}>
				<TransitionSeries>
					{timeline.items.flatMap((item, i) => {
						const out: React.ReactNode[] = [];
						if (i > 0 && item.transitionInFrames > 0) {
							out.push(
								<TransitionSeries.Transition
									key={`t${i}`}
									presentation={presentationFor(item.transitionIn)}
									timing={linearTiming({durationInFrames: item.transitionInFrames, easing: EASE.inOut})}
								/>,
							);
						}
						out.push(
							<TransitionSeries.Sequence key={`s${i}`} durationInFrames={item.durationInFrames} name={item.kind === 'scene' ? `${item.scene.id} ${item.scene.type}` : item.kind}>
								<ItemView item={item} storyboard={storyboard} />
							</TransitionSeries.Sequence>,
						);
						return out;
					})}
				</TransitionSeries>
				<Vignette />
				<Grain />
				<ChapterHud timeline={timeline} />
				{audioSrc ? (
					<Sequence>
						<Audio src={staticFile(audioSrc)} />
					</Sequence>
				) : null}
				{audit ? <TextAudit /> : null}
			</AbsoluteFill>
		</LookContext.Provider>
	);
};
