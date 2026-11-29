/**
 * Dev helper: render a storyboard to MP4 quickly.
 *   npx tsx scripts/dev-render.ts <storyboard.json> <out.mp4> [scale=0.5] [fps=30]
 */
import fs from 'node:fs';
import {video} from '../pipeline/render/remotion';

const [sbPath, out, scale = '0.5', fps = '30'] = process.argv.slice(2);
const storyboard = JSON.parse(fs.readFileSync(sbPath, 'utf8'));
const t0 = Date.now();
let last = -1;
const {composition} = await video({
	compositionId: 'OutrunPhysicsVideo',
	inputProps: {storyboard, audioSrc: null, hideText: false, audit: false, fps: Number(fps)},
	output: out,
	scale: Number(scale),
	isProduction: false,
	onProgress: (p) => {
		const pc = Math.floor(p * 10);
		if (pc !== last) {
			last = pc;
			console.log(`${pc * 10}%`);
		}
	},
});
const secs = (Date.now() - t0) / 1000;
console.log(`rendered ${composition.durationInFrames} frames in ${secs.toFixed(1)}s = ${(composition.durationInFrames / secs).toFixed(1)} fps`);
