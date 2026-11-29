/** Dev: build the soundtrack for a storyboard and verify loudness with ffmpeg. npx tsx scripts/dev-audio.ts <sb.json> <out.wav> */
import fs from 'node:fs';
import {storyboardSchema} from '../src/storyboard/schema';
import {buildSoundtrack} from '../pipeline/audio/mixer';
import {measureLoudness} from '../pipeline/qa/probe';

const [sbPath, out] = process.argv.slice(2);
const sb = storyboardSchema.parse(JSON.parse(fs.readFileSync(sbPath, 'utf8')));
const t0 = Date.now();
const r = buildSoundtrack(sb, out);
console.log(JSON.stringify({...r, buildSeconds: (Date.now() - t0) / 1000}, null, 1));
console.log('ffmpeg loudnorm check:', measureLoudness(out));
