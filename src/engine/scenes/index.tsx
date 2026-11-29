/**
 * Registry of every scene type the engine can draw. The storyboard schema
 * (src/storyboard/visuals.ts) and this map must list exactly the same types;
 * a type-level check below fails the build if they drift apart.
 */
import React from 'react';
import type {Scene, SceneType} from '../../storyboard/schema';
import type {TimedCaption} from '../../storyboard/timeline';
import {TitleCard} from './TitleCard';
import {TimelineCounter} from './TimelineCounter';
import {BigNumber} from './BigNumber';
import {Skyline} from './Skyline';
import {Globe} from './Globe';
import {WorldMap} from './WorldMap';
import {OceanSection} from './OceanSection';
import {Underground} from './Underground';
import {Space} from './Space';
import {Landscape} from './Landscape';
import {Statement} from './Statement';
import {ScaleCompare} from './ScaleCompare';
import {Chart} from './Chart';
import {Ending} from './Ending';

type SceneComponent = React.FC<{scene: never; captions: TimedCaption[]}>;

export const SCENE_COMPONENTS: Record<SceneType, SceneComponent> = {
	titleCard: TitleCard as SceneComponent,
	timelineCounter: TimelineCounter as SceneComponent,
	bigNumber: BigNumber as SceneComponent,
	skyline: Skyline as SceneComponent,
	globe: Globe as SceneComponent,
	worldMap: WorldMap as SceneComponent,
	oceanSection: OceanSection as SceneComponent,
	underground: Underground as SceneComponent,
	space: Space as SceneComponent,
	landscape: Landscape as SceneComponent,
	statement: Statement as SceneComponent,
	scaleCompare: ScaleCompare as SceneComponent,
	chart: Chart as SceneComponent,
	ending: Ending as SceneComponent,
};

export const SceneView: React.FC<{scene: Scene; captions: TimedCaption[]}> = ({scene, captions}) => {
	const C = SCENE_COMPONENTS[scene.type] as unknown as React.FC<{scene: Scene; captions: TimedCaption[]}>;
	return <C scene={scene} captions={captions} />;
};
