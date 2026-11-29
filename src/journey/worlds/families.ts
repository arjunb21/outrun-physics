/** World families (no React, so the pipeline can use them too). */
const ROAD = ['street', 'highway', 'countryside', 'desert', 'coast'];
const SPACE = ['nearSpace', 'innerSolar', 'outerSolar', 'interstellar', 'nebula', 'galaxy', 'intergalactic', 'void'];
const SHAFT = ['soil', 'rock', 'mantle', 'core'];
const SEA = ['shallowSea', 'deepSea', 'abyss'];

export const isRoad = (w: string) => ROAD.includes(w);
export const isAir = (w: string) => w === 'sky' || w === 'stratosphere';
export type Family = 'road' | 'air' | 'orbit' | 'space' | 'shaft' | 'sea';
export const worldFamily = (w: string): Family => (isRoad(w) ? 'road' : isAir(w) ? 'air' : w === 'orbit' ? 'orbit' : SPACE.includes(w) ? 'space' : SHAFT.includes(w) ? 'shaft' : SEA.includes(w) ? 'sea' : 'space');
