/**
 * Adds Big Picture twist lines to an existing journey (made before twists existed).
 *   npx tsx scripts/add-twists.ts <journey.json>
 */
import fs from 'node:fs';
import {z} from 'zod';
import {journeyStoryboardSchema} from '../src/journey/schema';
import {planOf} from '../src/journey/plan';
import {askJson, setTranscriptDir} from '../pipeline/llm';
import {journeyText, journeyProblems} from '../pipeline/journey/engine';
import * as P from '../pipeline/journey/prompts';

const file = process.argv[2];
const sb = journeyStoryboardSchema.parse(JSON.parse(fs.readFileSync(file, 'utf8')));
const plan = planOf(sb);
setTranscriptDir(file.replace(/[^/]+$/, 'claude'));
const {twists} = await askJson({
	name: 'twists',
	system: `${P.jWriterSystem}\nYou also check your own facts carefully: every number must be right.`,
	prompt: `Here is a finished journey video (what is on screen, with timestamps):\n\n${journeyText(sb)}\n\nAdd THE BIG PICTURE twists. The engine pauses the trip ${plan.twistCount} times, at ${plan.twists.map((w) => `${Math.floor(w.start / 60)}:${String(Math.round(w.start % 60)).padStart(2, '0')}`).join(' and ')}, and zooms out to a to-scale diagram of where you are, showing the computed fact listed above at each BIG PICTURE line. Write exactly ${plan.twistCount} twist lines, in order: ONE sentence each (max 18 words) about that exact moment of the trip that changes how the viewer sees it (a surprising consequence, a turn in the story, a scale comparison nobody expects). It must not repeat the computed fact or any caption, and must not give away the Quick Bet answer. Real numbers only.`,
	schema: z.object({twists: z.array(z.string().min(10).max(130)).length(plan.twistCount)}),
});
const next = journeyStoryboardSchema.parse({...sb, journey: {...sb.journey, twists}});
fs.writeFileSync(file, JSON.stringify(next, null, 2));
console.log(twists.join('\n'));
console.log('problems:', journeyProblems(next));
