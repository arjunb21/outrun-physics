/**
 * Dev helper: stills of a journey storyboard at given seconds.
 *   npx tsx scripts/journey-stills.ts <journey.json> <outDir> <sec,sec,...> [scale] [fps]
 */
import fs from 'node:fs';
import {stills} from '../pipeline/render/remotion';

const [sbPath, outDir, secs, scale = '0.5', fps = '30'] = process.argv.slice(2);
const storyboard = JSON.parse(fs.readFileSync(sbPath, 'utf8'));
const f = Number(fps);
const frames = secs.split(',').map((s) => Math.round(Number(s) * f));
const res = await stills({
	compositionId: process.env.COMP || 'JourneyVideo',
	inputProps: {storyboard, audioSrc: null, hideText: false, audit: false, fps: f, startYear: 2026},
	frames,
	outDir,
	scale: Number(scale),
	imageFormat: 'png',
});
console.log('duration (s):', (res.composition.durationInFrames / res.composition.fps).toFixed(2));
const {contactSheet} = await import('../pipeline/qa/image');
console.log('sheet:', contactSheet(res.files, `${outDir}/sheet.png`, 3, 2));
