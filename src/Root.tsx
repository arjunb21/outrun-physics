import {AbsoluteFill, Composition, useCurrentFrame, type CalculateMetadataFunction} from 'remotion';
import {OutrunPhysicsVideo, type VideoProps} from './engine/Video';
import {storyboardSchema} from './storyboard/schema';
import {buildTimeline} from './storyboard/timeline';
import testStoryboard from './samples/test-storyboard.json';
import showcase from './samples/showcase-storyboard.json';
import {Thumbnail, type ThumbnailProps} from './engine/Thumbnail';
import {BannerSafeGuide, ChannelBanner, ChannelLogo} from './engine/brand/ChannelArt';
import {JourneyVideo, type JourneyProps} from './journey/JourneyVideo';
import {journeyStoryboardSchema} from './journey/schema';
import {JourneyThumbnail, type JourneyThumbnailProps} from './journey/JourneyThumbnail';
import {planOf} from './journey/plan';
import journeyTest from './samples/journey-test.json';
import raceTest from './samples/race-test.json';
import {RaceVideo, type RaceProps} from './race/RaceVideo';
import {raceStoryboardSchema} from './race/schema';
import {planRace} from './race/plan';
import {RaceThumbnail, type RaceThumbnailProps} from './race/RaceThumbnail';
import {RaceShort, type RaceShortProps} from './race/RaceShort';
import {planRaceShort} from './race/shortPlan';
import {LifeVideo, type LifeProps} from './life/LifeVideo';
import {LifeThumbnail, type LifeThumbnailProps} from './life/LifeThumbnail';
import {lifeStoryboardSchema} from './life/schema';
import {planLife} from './life/plan';
import lifeTest from './samples/life-test.json';
import {RiemannShort, type RiemannShortProps} from './riemann/RiemannShort';
import {MinimalShort, type MinimalShortProps} from './riemann/MinimalShort';
import {PovShort, type PovShortProps} from './pov/PovShort';
import {PvnpShort, type PvnpShortProps} from './pvnp/PvnpShort';
import {PlaneShort, type PlaneShortProps} from './shorts/PlaneShort';
import {PovSpecShort, type PovSpecShortProps} from './shorts/PovSpecShort';

const calculateLifeMetadata: CalculateMetadataFunction<LifeProps> = ({props}) => {
	const fps = props.fps || 60;
	const storyboard = lifeStoryboardSchema.parse(props.storyboard);
	return {fps, durationInFrames: Math.round(planLife(storyboard).totalSec * fps), props: {...props, storyboard}, defaultOutName: storyboard.meta.slug};
};

const calculateRaceMetadata: CalculateMetadataFunction<RaceProps> = ({props}) => {
	const fps = props.fps || 60;
	const storyboard = raceStoryboardSchema.parse(props.storyboard);
	const plan = planRace(storyboard);
	return {fps, durationInFrames: Math.round(plan.totalSec * fps), props: {...props, storyboard}, defaultOutName: storyboard.meta.slug};
};

const calculateRaceShortMetadata: CalculateMetadataFunction<RaceShortProps> = ({props}) => {
	const fps = props.fps || 60;
	const storyboard = raceStoryboardSchema.parse(props.storyboard);
	const sp = planRaceShort(storyboard, props.variant ?? 'full');
	return {fps, durationInFrames: Math.round(sp.totalSec * fps), props: {...props, storyboard}, defaultOutName: `${storyboard.meta.slug}-short`};
};

const calculateJourneyMetadata: CalculateMetadataFunction<JourneyProps> = ({props}) => {
	const fps = props.fps || 60;
	const storyboard = journeyStoryboardSchema.parse(props.storyboard);
	const plan = planOf(storyboard);
	return {fps, durationInFrames: Math.round(plan.totalSec * fps), props: {...props, storyboard}, defaultOutName: storyboard.meta.slug};
};

const calculateVideoMetadata: CalculateMetadataFunction<VideoProps> = ({props}) => {
	const fps = props.fps || 60;
	// Fill in schema defaults so hand-written or generated JSON both work
	const storyboard = storyboardSchema.parse(props.storyboard);
	const tl = buildTimeline(storyboard, fps);
	return {
		fps,
		durationInFrames: tl.totalFrames,
		props: {...props, storyboard},
		defaultOutName: storyboard.meta.slug,
	};
};

export const RemotionRoot: React.FC = () => {
	return (
		<>
			<Composition
				id="OutrunPhysicsVideo"
				component={OutrunPhysicsVideo}
				durationInFrames={3600}
				fps={60}
				width={1920}
				height={1080}
				defaultProps={{
					storyboard: testStoryboard as unknown as VideoProps['storyboard'],
					audioSrc: null,
					hideText: false,
					audit: false,
					fps: 60,
				}}
				calculateMetadata={calculateVideoMetadata}
			/>
			<Composition
				id="JourneyVideo"
				component={JourneyVideo}
				durationInFrames={3600}
				fps={60}
				width={1920}
				height={1080}
				defaultProps={{
					storyboard: journeyTest as unknown as JourneyProps['storyboard'],
					audioSrc: null,
					hideText: false,
					audit: false,
					fps: 60,
					startYear: 2026,
				}}
				calculateMetadata={calculateJourneyMetadata}
			/>
			<Composition
				id="Thumbnail"
				component={Thumbnail}
				durationInFrames={1}
				fps={30}
				width={1280}
				height={720}
				defaultProps={{storyboard: showcase as unknown as ThumbnailProps['storyboard'], sceneId: null, at: 0.6}}
				calculateMetadata={({props}) => ({props: {...props, storyboard: storyboardSchema.parse(props.storyboard)}})}
			/>
			<Composition
				id="RaceVideo"
				component={RaceVideo}
				durationInFrames={3600}
				fps={60}
				width={1920}
				height={1080}
				defaultProps={{storyboard: raceTest as unknown as RaceProps['storyboard'], audioSrc: null, hideText: false, audit: false, fps: 60, startYear: 2026}}
				calculateMetadata={calculateRaceMetadata}
			/>
			<Composition
				id="RaceShort"
				component={RaceShort}
				durationInFrames={3000}
				fps={60}
				width={1080}
				height={1920}
				defaultProps={{storyboard: raceTest as unknown as RaceShortProps['storyboard'], variant: 'full' as const, audioSrc: null, hideText: false, audit: false, fps: 60}}
				calculateMetadata={calculateRaceShortMetadata}
			/>
			<Composition
				id="RaceThumbnail"
				component={RaceThumbnail}
				durationInFrames={1}
				fps={30}
				width={1280}
				height={720}
				defaultProps={{storyboard: raceTest as unknown as RaceThumbnailProps['storyboard']}}
				calculateMetadata={({props}) => ({props: {...props, storyboard: raceStoryboardSchema.parse(props.storyboard)}})}
			/>
			<Composition
				id="JourneyThumbnail"
				component={JourneyThumbnail}
				durationInFrames={1}
				fps={30}
				width={1280}
				height={720}
				defaultProps={{storyboard: journeyTest as unknown as JourneyThumbnailProps['storyboard'], landmark: null}}
				calculateMetadata={({props}) => ({props: {...props, storyboard: journeyStoryboardSchema.parse(props.storyboard)}})}
			/>
			<Composition
				id="LifeVideo"
				component={LifeVideo}
				durationInFrames={3600}
				fps={60}
				width={1920}
				height={1080}
				defaultProps={{storyboard: lifeTest as unknown as LifeProps['storyboard'], audioSrc: null, hideText: false, audit: false, fps: 60}}
				calculateMetadata={calculateLifeMetadata}
			/>
			<Composition
				id="LifeThumbnail"
				component={LifeThumbnail}
				durationInFrames={1}
				fps={30}
				width={1280}
				height={720}
				defaultProps={{storyboard: lifeTest as unknown as LifeThumbnailProps['storyboard']}}
				calculateMetadata={({props}) => ({props: {...props, storyboard: lifeStoryboardSchema.parse(props.storyboard)}})}
			/>
			<Composition
				id="MinimalShort"
				component={MinimalShort}
				durationInFrames={3600}
				fps={60}
				width={1080}
				height={1920}
				defaultProps={{lines: [{id: 'm01', beat: 'plane', text: 'Preview', start: 0.4, dur: 3}], total: 6} as MinimalShortProps}
				calculateMetadata={({props}) => ({durationInFrames: Math.round(props.total * 60)})}
			/>
			<Composition
				id="PvnpShort"
				component={PvnpShort}
				durationInFrames={3600}
				fps={60}
				width={1080}
				height={1920}
				defaultProps={{lines: [{id: 'n01', beat: 'plane', text: 'Preview', start: 0.4, dur: 3}], total: 6} as PvnpShortProps}
				calculateMetadata={({props}) => ({durationInFrames: Math.round(props.total * 60)})}
			/>
			<Composition
				id="PlaneShort"
				component={PlaneShort}
				durationInFrames={3600}
				fps={60}
				width={1080}
				height={1920}
				defaultProps={{spec: {kind: 'explainer', title: 'Preview', slug: 'preview', axes: {x: 'n', y: 'steps'}, view: {xMin: '0', xMax: '10', yMin: '0', yMax: '100', yScale: 'linear'}, elements: [{id: 'c', type: 'curve', expr: 'x^2', color: 'blue'}]}, lines: [{id: 'l01', text: 'Preview', speed: 1, formula: 'n²', show: ['c'], start: 0.4, dur: 3}], total: 6} as PlaneShortProps}
				calculateMetadata={({props}) => ({durationInFrames: Math.round(props.total * 60)})}
			/>
			<Composition
				id="PovSpecShort"
				component={PovSpecShort}
				durationInFrames={1800}
				fps={30}
				width={1080}
				height={1920}
				defaultProps={{title: 'Preview', lines: [{id: 'l01', text: 'Preview', gold: [], speed: 1, shot: {type: 'card', big: 'Preview'}, start: 0.3, dur: 3}], total: 5} as PovSpecShortProps}
				calculateMetadata={({props}) => ({durationInFrames: Math.round(props.total * 30)})}
			/>
			<Composition
				id="PovShort"
				component={PovShort}
				durationInFrames={1800}
				fps={30}
				width={1080}
				height={1920}
				defaultProps={{lines: [{id: 'p06', shot: 'phone-gym', text: 'Preview line', gold: ['line'], start: 0.3, dur: 3}], total: 5} as PovShortProps}
				calculateMetadata={({props}) => ({durationInFrames: Math.round(props.total * 30)})}
			/>
			<Composition
				id="RiemannShort"
				component={RiemannShort}
				durationInFrames={3600}
				fps={60}
				width={1080}
				height={1920}
				defaultProps={{lines: [{id: 'l01', panel: 'line', text: 'Preview', start: 0.3, dur: 3}], total: 6} as RiemannShortProps}
				calculateMetadata={({props}) => ({durationInFrames: Math.round(props.total * 60)})}
			/>
			<Composition id="ChannelLogo" component={ChannelLogo} durationInFrames={1} fps={30} width={800} height={800} />
			<Composition id="ChannelBanner" component={ChannelBanner} durationInFrames={1} fps={30} width={2560} height={1440} />
			<Composition id="ChannelBannerSafeGuide" component={BannerSafeGuide} durationInFrames={1} fps={30} width={2560} height={1440} />
			{/* Render-speed benchmark: a trivial frame, to measure pipeline overhead */}
			<Composition
				id="Bench"
				component={BenchFrame}
				durationInFrames={720}
				fps={60}
				width={1920}
				height={1080}
			/>
		</>
	);
};

const BenchFrame: React.FC = () => {
	const frame = useCurrentFrame();
	return <AbsoluteFill style={{background: '#123', color: 'white', fontSize: 100, justifyContent: 'center', alignItems: 'center'}}>{frame}</AbsoluteFill>;
};
