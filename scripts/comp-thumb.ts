/** Dev helper: npx tsx scripts/journey-thumb.ts <journey.json> <outDir> [landmarkIndex] */
import fs from 'node:fs';
import {stills} from '../pipeline/render/remotion';

const [sbPath, outDir, lm] = process.argv.slice(2);
const storyboard = JSON.parse(fs.readFileSync(sbPath, 'utf8'));
const r = await stills({compositionId: process.env.COMP || 'JourneyThumbnail', inputProps: {storyboard, landmark: lm ? Number(lm) : null}, frames: [0], outDir, prefix: 'thumb'});
console.log(r.files[0]);
