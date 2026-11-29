/** Benchmark full-res chunked rendering with different worker setups. */
import fs from 'node:fs';
import path from 'node:path';
import {planChunks, renderChunks} from '../pipeline/render/chunks';
import {storyboardSchema} from '../src/storyboard/schema';
import {buildTimeline} from '../src/storyboard/timeline';
const [sbPath, outDir] = process.argv.slice(2);
const raw = storyboardSchema.parse(JSON.parse(fs.readFileSync(sbPath, 'utf8')));
const tl = buildTimeline(raw, 60);
const frames = Math.min(tl.totalFrames, 3600);
for (const [workers, conc] of [[5, 2], [8, 1], [6, 2]]) {
	const dir = path.join(outDir, `w${workers}c${conc}`);
	fs.rmSync(dir, {recursive: true, force: true});
	const chunks = planChunks(frames, dir, 600);
	const r = await renderChunks({compositionId: 'OutrunPhysicsVideo', inputProps: {storyboard: raw, audioSrc: null, hideText: false, audit: false, fps: 60}, chunks, workers, concurrencyPerWorker: conc, isProduction: false});
	console.log(`BENCH workers=${workers} conc=${conc}: ${(r.renderedFrames / r.seconds).toFixed(1)} fps`);
}
