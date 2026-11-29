/** Offline self-test of the idea engine plumbing (no Claude calls). */
import fs from 'node:fs';
import {z} from 'zod';
import {toJsonSchema} from '../pipeline/llm';
import {sceneSchema, storyboardSchema} from '../src/storyboard/schema';
import {scriptSchema, contestSchema, factSchema} from '../pipeline/idea/schemas';
import {evaluateResearch, describeTable} from '../pipeline/idea/calc';
import {resolveRefs} from '../pipeline/idea/resolve';
import {checkStoryboard} from '../src/storyboard/validate';
import {similarity} from '../pipeline/idea/history';

for (const [n, s] of Object.entries({scenes: z.object({scenes: z.array(sceneSchema)}), script: scriptSchema, contest: contestSchema, fact: factSchema})) {
	console.log(`json schema ${n}: ${JSON.stringify(toJsonSchema(s)).length} chars`);
}
const r = {
	inputs: [
		{key: 'rain_mm_per_day', value: 50, unit: 'mm/day', description: 'heavy rain', source: 'WMO'},
		{key: 'city_area_km2', value: 28000, unit: 'km2', description: 'large city', source: 'x'},
		{key: 'pool_litres', value: 2.5e6, unit: 'L', description: 'Olympic pool', source: 'FINA'},
	],
	calcs: [
		{key: 'pools_per_day', expr: 'litres_per_day / pool_litres', unit: 'pools', description: 'pools'},
		{key: 'litres_per_day', expr: 'rain_mm_per_day / 1000 * city_area_km2 * 1e6 * 1000', unit: 'L', description: 'litres'},
		{key: 'bad', expr: 'nope * 2', unit: '', description: 'unknown'},
	],
	facts: [],
};
const ev = evaluateResearch(r);
console.log(describeTable(ev.table));
console.log('errors:', ev.errors);
const sb = JSON.parse(fs.readFileSync('src/samples/test-storyboard.json', 'utf8'));
sb.scenes[4].visual.value = 'calc:litres_per_day';
sb.scenes[4].captions[0].text = 'That is {calc:pools_per_day} pools a day. {calc:missing}';
const res = resolveRefs(sb, ev.table);
console.log('resolved value:', res.value.scenes[4].visual.value, '|', res.value.scenes[4].captions[0].text, '| errors:', res.errors);
const parsed = storyboardSchema.parse(res.value);
console.log('problems (1-min test vs 15-min target):');
checkStoryboard(parsed, 15).forEach((p) => console.log(' -', p.where, p.problem));
console.log('similarity moon/moon:', similarity({title: 'What if the Moon disappeared?', keywords: ['moon', 'tides']}, {title: 'What if we lost the Moon', keywords: ['tides', 'night']}).toFixed(2));
console.log('similarity moon/ocean:', similarity({title: 'What if the Moon disappeared?', keywords: ['moon', 'tides']}, {title: 'What if the oceans boiled', keywords: ['ocean', 'heat']}).toFixed(2));

// ---- journey format ----
{
	const {journeyMetaSchema, journeySchema, journeyStoryboardSchema} = await import('../src/journey/schema');
	const {journeyPitchSchema, journeyProblems} = await import('../pipeline/journey/engine');
	for (const [n, s] of Object.entries({journeyWriter: z.object({meta: journeyMetaSchema, journey: journeySchema}), journeyPitch: journeyPitchSchema})) {
		console.log(`json schema ${n}: ${JSON.stringify(toJsonSchema(s)).length} chars`);
	}
	const jsb = journeyStoryboardSchema.parse(JSON.parse(fs.readFileSync('src/samples/journey-test.json', 'utf8')));
	console.log(`journey sample: ${journeyProblems(jsb).length} problem(s) found by the engine (the sample is deliberately sparse)`);
}
