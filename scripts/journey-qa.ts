/** Dev helper: frame QA of a journey. npx tsx scripts/journey-qa.ts <journey.json> <outDir> [fps] */
import fs from 'node:fs';
import {journeyStoryboardSchema} from '../src/journey/schema';
import {runFrameQa} from '../pipeline/qa/frames';
import {pickFrames} from '../pipeline/journey/run';

const [sbPath, outDir, fpsArg = '30'] = process.argv.slice(2);
const fps = Number(fpsArg);
const sb = journeyStoryboardSchema.parse(JSON.parse(fs.readFileSync(sbPath, 'utf8')));
const qa = await runFrameQa({storyboard: null, outDir, fps, frames: pickFrames(sb, fps), composition: {id: 'JourneyVideo', props: {storyboard: sb, fps, startYear: 2026}}});
qa.issues.forEach((i) => console.log(`[${i.severity}] ${i.sceneId} ${i.check}: ${i.detail}`));
console.log(`${qa.issues.length} issue(s); sheet ${qa.sheet}`);
