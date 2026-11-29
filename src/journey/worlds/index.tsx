/** Picks the renderer for a world. */
import React from 'react';
import type {World} from '../schema';
import {Road} from './Road';
import {OrbitWorld, SkyWorld, SpaceWorld} from './Space';
import {SeaWorld, ShaftWorld} from './Depth';

import {worldFamily} from './families';
export {isAir, isRoad, worldFamily} from './families';

export type WorldInput = {
	world: World;
	/** 0..1 progress through the whole stretch spent in this world */
	progress: number;
	ground: number;
	groundSpeed: number;
	flow: number;
	flowSpeed: number;
	t: number;
	seed: string;
	/** Road take-off (0 on the ground, 1 lifted away) */
	lift: number;
	tint: string;
	/** Journey kind and position: up journeys raise the camera with your real height */
	kind?: string;
	pos?: number;
};

export const WorldView: React.FC<WorldInput> = (p) => {
	const fam = worldFamily(p.world);
	if (fam === 'road') return <Road variant={p.world as 'street'} ground={p.ground} speed={p.groundSpeed} t={p.t} lift={p.lift} seed={p.seed} tint={p.tint} height={p.kind === 'up' ? p.pos : undefined} />;
	if (fam === 'air') {
		// Up journeys: the sky darkens with your real height (1 km .. 50 km); others by progress
		const h =
			p.kind === 'up' && p.pos
				? Math.min(1, Math.max(0.03, Math.log(p.pos / 800) / Math.log(60000 / 800)))
				: p.world === 'sky'
					? 0.05 + 0.45 * p.progress
					: 0.5 + 0.5 * p.progress;
		return <SkyWorld flow={p.flow} speed={p.flowSpeed} t={p.t} seed={p.seed} height={h} />;
	}
	// Up journeys draw the real Earth below separately (EarthBelow), so orbit is just space here
	if (fam === 'orbit') return p.kind === 'up' ? <SpaceWorld region="nearSpace" flow={p.flow} flowSpeed={p.flowSpeed} t={p.t} seed={p.seed} /> : <OrbitWorld t={p.t} seed={p.seed} away={p.progress * 0.45} />;
	if (fam === 'shaft') return <ShaftWorld layer={p.world} flow={p.flow} flowSpeed={p.flowSpeed} t={p.t} seed={p.seed} />;
	if (fam === 'sea') return <SeaWorld zone={p.world} flow={p.flow} flowSpeed={p.flowSpeed} t={p.t} seed={p.seed} />;
	return <SpaceWorld region={p.world} flow={p.flow} flowSpeed={p.flowSpeed} t={p.t} seed={p.seed} />;
};
