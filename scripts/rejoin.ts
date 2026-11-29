/** Rejoin a run's chunks and re-mux its mastered audio into the output video. */
import path from 'node:path';
import fs from 'node:fs';
import {storyboardSchema} from '../src/storyboard/schema';
import {buildTimeline} from '../src/storyboard/timeline';
import {planChunks, concatChunks, muxAudio, chunkIsValid} from '../pipeline/render/chunks';
const [runDir, video] = process.argv.slice(2);
const sb = storyboardSchema.parse(JSON.parse(fs.readFileSync(path.join(runDir, 'storyboard.resolved.json'), 'utf8')));
const chunks = planChunks(buildTimeline(sb, 60).totalFrames, path.join(runDir, 'chunks-60'), 1200);
const invalid = chunks.filter((c) => !chunkIsValid(c));
if (invalid.length) throw new Error(`invalid chunks: ${invalid.map((c) => c.index).join(',')}`);
const silent = path.join(runDir, 'video-silent.mp4');
concatChunks(chunks, silent);
muxAudio(silent, path.join(runDir, 'audio.mastered.wav'), video);
console.log('rejoined', chunks.length, 'chunks ->', video);
