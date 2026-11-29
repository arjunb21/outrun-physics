/**
 * Repair: re-render only the chunks that contain an incoming transition of a
 * scene whose next transition is a dip to black (the old dip wrapper painted
 * black over the previous scene), then rejoin and re-mux the mastered audio.
 */
import fs from 'node:fs';
import path from 'node:path';
import {storyboardSchema} from '../src/storyboard/schema';
import {buildTimeline} from '../src/storyboard/timeline';
import {planChunks, renderChunks, concatChunks, muxAudio} from '../pipeline/render/chunks';
import {loadConfig} from '../pipeline/util/config';

const [runDir, video] = process.argv.slice(2);
const sb = storyboardSchema.parse(JSON.parse(fs.readFileSync(path.join(runDir, 'storyboard.resolved.json'), 'utf8')));
const tl = buildTimeline(sb, 60);
const chunks = planChunks(tl.totalFrames, path.join(runDir, 'chunks-60'), 20 * 60);
const bad = new Set<number>();
tl.items.forEach((it, i) => {
	const next = tl.items[i + 1];
	if (!next || next.transitionIn !== 'dipToBlack' || it.transitionInFrames === 0) return;
	for (const c of chunks) if (it.from <= c.to && it.from + it.transitionInFrames >= c.from) bad.add(c.index);
});
const todo = chunks.filter((c) => bad.has(c.index));
console.log(`re-rendering ${todo.length} of ${chunks.length} chunks: ${[...bad].join(', ')}`);
const cfg = loadConfig();
const t0 = Date.now();
await renderChunks({compositionId: 'OutrunPhysicsVideo', inputProps: {storyboard: sb, audioSrc: null, hideText: false, audit: false, fps: 60}, chunks: todo, workers: cfg.render.workers, concurrencyPerWorker: cfg.render.concurrencyPerWorker, force: true});
console.log(`rendered in ${((Date.now() - t0) / 60000).toFixed(1)} min`);
const silent = path.join(runDir, 'video-silent.mp4');
concatChunks(chunks, silent);
muxAudio(silent, path.join(runDir, 'audio.mastered.wav'), video);
console.log('re-muxed', video);
