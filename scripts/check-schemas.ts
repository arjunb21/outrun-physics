/** Sends each idea-engine schema to claude -p once with a tiny prompt, to make sure the CLI accepts it. */
import {z} from 'zod';
import {askJson} from '../pipeline/llm';
import {sceneSchema} from '../src/storyboard/schema';
import {contestSchema, criticSchema, factSchema, judgeSchema, scriptSchema} from '../pipeline/idea/schemas';
import {researchSchema} from '../pipeline/idea/calc';

const which = process.argv[2] ?? 'scenes';
const schemas: Record<string, z.ZodType> = {contest: contestSchema, judge: judgeSchema, research: researchSchema, script: scriptSchema, critic: criticSchema, fact: factSchema, scenes: z.object({scenes: z.array(sceneSchema).min(1).max(40)})};
const t0 = Date.now();
const r = await askJson({
	name: `check-${which}`,
	system: 'You produce valid JSON that matches the schema exactly.',
	prompt: which === 'scenes' ? 'Return 2 example scenes for chapter 1 of a video "What if it rained for a year?": a titleCard (id c1-s01) then a skyline (id c1-s02). Use plain numbers.' : `Return a small valid example answer for this schema about the topic "What if the Moon vanished?".`,
	schema: schemas[which],
	model: 'sonnet',
});
console.log(which, 'OK in', ((Date.now() - t0) / 1000).toFixed(0), 's:', JSON.stringify(r).slice(0, 300));
