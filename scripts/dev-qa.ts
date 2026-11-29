/** Dev: run the frame QA and render the thumbnail for a storyboard. */
import fs from 'node:fs';
import path from 'node:path';
import {storyboardSchema} from '../src/storyboard/schema';
import {runFrameQa} from '../pipeline/qa/frames';
import {stills} from '../pipeline/render/remotion';

const [sbPath, outDir] = process.argv.slice(2);
const storyboard = storyboardSchema.parse(JSON.parse(fs.readFileSync(sbPath, 'utf8')));
const t0 = Date.now();
const r = await runFrameQa({storyboard, outDir});
console.log(`QA in ${((Date.now() - t0) / 1000).toFixed(0)}s; ${r.issues.length} issue(s):`);
r.issues.forEach((i) => console.log(` [${i.severity}] ${i.sceneId} ${i.check}: ${i.detail}`));
const th = await stills({compositionId: 'Thumbnail', inputProps: {storyboard, sceneId: null, at: 0.6}, frames: [0], outDir, prefix: 'thumb'});
fs.renameSync(th.files[0], path.join(outDir, 'thumbnail.png'));
console.log('sheet:', r.sheet);
