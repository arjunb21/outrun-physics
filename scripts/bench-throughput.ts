import fs from 'node:fs';
import {video} from '../pipeline/render/remotion';
const raw = JSON.parse(fs.readFileSync('src/samples/test-storyboard.json', 'utf8'));
for (const conc of [Number(process.argv[2] ?? 8)]) {
  const t0 = Date.now();
  await video({compositionId: 'OutrunPhysicsVideo', inputProps: {storyboard: raw, audioSrc: null, hideText: false, audit: false, fps: 60}, output: process.argv[3], frameRange: [Number(process.env.R0 ?? 1800), Number(process.env.R0 ?? 1800) + 719], concurrency: conc, isProduction: false});
  console.log(`conc ${conc}: ${(720 / ((Date.now() - t0) / 1000)).toFixed(1)} fps`);
}
