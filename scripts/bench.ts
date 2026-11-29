/** Benchmark render speed per timeline item at full 1080p60. */
import fs from 'node:fs';
import {video} from '../pipeline/render/remotion';
import {storyboardSchema} from '../src/storyboard/schema';
import {buildTimeline} from '../src/storyboard/timeline';

const [sbPath, outDir, conc = '8', n = '60'] = process.argv.slice(2);
const raw = JSON.parse(fs.readFileSync(sbPath, 'utf8'));
const tl = buildTimeline(storyboardSchema.parse(raw), 60);
for (const it of tl.items) {
	const from = it.from + Math.floor(it.durationInFrames / 3);
	const range: [number, number] = [from, from + Number(n) - 1];
	const t0 = Date.now();
	await video({compositionId: 'OutrunPhysicsVideo', inputProps: {storyboard: raw, audioSrc: null, hideText: false, audit: false, fps: 60}, output: `${outDir}/bench.mp4`, frameRange: range, concurrency: Number(conc), isProduction: false});
	const s = (Date.now() - t0) / 1000;
	console.log(`${it.kind === 'scene' ? it.scene.type + ' ' + it.scene.id : it.kind}: ${(Number(n) / s).toFixed(1)} fps`);
}
