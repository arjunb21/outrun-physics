/**
 * Dev helper: render stills of a storyboard at given seconds, small and fast.
 *   npx tsx scripts/dev-stills.ts <storyboard.json> <outDir> <sec,sec,...> [scale]
 */
import fs from 'node:fs';
import {stills} from '../pipeline/render/remotion';

const [sbPath, outDir, secs, scale = '0.5', fps = '30'] = process.argv.slice(2);
const storyboard = JSON.parse(fs.readFileSync(sbPath, 'utf8'));
const f = Number(fps);
const frames = secs.split(',').map((s) => Math.round(Number(s) * f));
const res = await stills({
	compositionId: 'OutrunPhysicsVideo',
	inputProps: {storyboard, audioSrc: null, hideText: false, audit: false, fps: f},
	frames,
	outDir,
	scale: Number(scale),
	imageFormat: 'png',
});
console.log('duration (s):', (res.composition.durationInFrames / res.composition.fps).toFixed(2));
console.log(res.files.join('\n'));
const {contactSheet} = await import('../pipeline/qa/image');
console.log('sheet:', contactSheet(res.files, `${outDir}/sheet.png`, 3, 2));
