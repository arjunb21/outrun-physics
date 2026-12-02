/**
 * npx tsx scripts/rerender-life.ts <runId> <video.mp4>
 *
 * Re-render the picture of a finished LIFE video (for example after a caption or
 * drawing fix) and keep its audio: reads the run's life.json, renders the 3D
 * rooms again, renders every chunk at 60 fps, then joins them and copies the
 * audio track of the existing video. The old file is kept as video.old.mp4
 * until the new one is written.
 */
import fs from 'node:fs';
import path from 'node:path';
import {lifeStoryboardSchema} from '../src/life/schema';
import {planLife} from '../src/life/plan';
import {cleanPlates, renderPlates} from '../pipeline/life/blender';
import {planChunks, renderChunks, concatChunks} from '../pipeline/render/chunks';
import {ffmpeg, ffprobeJson} from '../pipeline/util/ffmpeg';
import {loadConfig} from '../pipeline/util/config';
import {WORK_DIR} from '../pipeline/util/paths';

const [runId, video] = process.argv.slice(2);
if (!runId || !video) throw new Error('usage: rerender-life.ts <runId> <video.mp4>');
const runDir = path.join(WORK_DIR, 'runs', runId);
const sb = lifeStoryboardSchema.parse(JSON.parse(fs.readFileSync(path.join(runDir, 'life.json'), 'utf8')));
const cfg = loadConfig();
const fps = 60;
const plan = planLife(sb);
const totalFrames = Math.round(plan.totalSec * fps);
const plates = cfg.life.blender ? renderPlates(sb, runId) : undefined;
const props = {storyboard: sb, audioSrc: null, hideText: false, audit: false, fps, plates};
const chunkDir = path.join(runDir, 'chunks-rerender');
fs.rmSync(chunkDir, {recursive: true, force: true});
fs.mkdirSync(chunkDir, {recursive: true});
const chunks = planChunks(totalFrames, chunkDir, cfg.render.chunkSeconds * fps);
console.log(`Rendering ${totalFrames} frames in ${chunks.length} chunks`);
const rr = await renderChunks({compositionId: 'LifeVideo', inputProps: props, chunks, workers: cfg.render.workers, concurrencyPerWorker: cfg.render.concurrencyPerWorker, scale: 1, isProduction: true});
console.log(`Rendered at ${(rr.renderedFrames / Math.max(1, rr.seconds)).toFixed(1)} fps`);
const silent = path.join(runDir, 'video-silent.mp4');
concatChunks(chunks, silent);
const old = video.replace(/\.mp4$/, '.old.mp4');
fs.renameSync(video, old);
ffmpeg(['-y', '-i', silent, '-i', old, '-map', '0:v:0', '-map', '1:a:0', '-c', 'copy', '-movflags', '+faststart', video]);
const p = ffprobeJson(['-show_entries', 'format=duration:stream=codec_type,nb_frames', video]);
console.log('Output:', video, JSON.stringify(p.format), JSON.stringify(p.streams));
fs.rmSync(old);
for (const f of [chunkDir, silent]) fs.rmSync(f, {recursive: true, force: true});
if (plates) cleanPlates(runId);
console.log('Done');
