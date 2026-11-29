/** Dev: chunked parallel render of a storyboard. npx tsx scripts/dev-chunked.ts <sb.json> <outDir> [workers] [scale] [fps] */
import fs from 'node:fs';
import path from 'node:path';
import {planChunks, renderChunks, concatChunks} from '../pipeline/render/chunks';
import {storyboardSchema} from '../src/storyboard/schema';
import {buildTimeline} from '../src/storyboard/timeline';

const [sbPath, outDir, workers = '4', scale = '1', fps = '60'] = process.argv.slice(2);
const raw = JSON.parse(fs.readFileSync(sbPath, 'utf8'));
const tl = buildTimeline(storyboardSchema.parse(raw), Number(fps));
const chunks = planChunks(tl.totalFrames, path.join(outDir, 'chunks'), 600);
const r = await renderChunks({compositionId: 'OutrunPhysicsVideo', inputProps: {storyboard: raw, audioSrc: null, hideText: false, audit: false, fps: Number(fps)}, chunks, workers: Number(workers), concurrencyPerWorker: 2, scale: Number(scale), isProduction: false});
console.log(`overall ${(r.renderedFrames / r.seconds).toFixed(1)} fps`);
console.log(concatChunks(chunks, path.join(outDir, 'video.mp4')));
