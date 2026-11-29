/** Dev helper: frame QA of a race. npx tsx scripts/race-qa.ts <race.json> <outDir> [fps] */
import fs from 'node:fs';
import {raceStoryboardSchema} from '../src/race/schema';
import {runFrameQa} from '../pipeline/qa/frames';
import {pickRaceFrames} from '../pipeline/race/run';

const [sbPath, outDir, fpsArg = '30'] = process.argv.slice(2);
const fps = Number(fpsArg);
const sb = raceStoryboardSchema.parse(JSON.parse(fs.readFileSync(sbPath, 'utf8')));
const qa = await runFrameQa({storyboard: null, outDir, fps, frames: pickRaceFrames(sb, fps), composition: {id: 'RaceVideo', props: {storyboard: sb, fps, startYear: 2026}}});
qa.issues.forEach((i) => console.log(`[${i.severity}] ${i.sceneId} ${i.check}: ${i.detail}`));
console.log(`${qa.issues.length} issue(s); sheet ${qa.sheet}`);
