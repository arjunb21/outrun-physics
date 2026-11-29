/** Dev helper: npx tsx scripts/journey-audio.ts <journey.json> <out.wav> */
import fs from 'node:fs';
import {journeyStoryboardSchema} from '../src/journey/schema';
import {buildJourneySoundtrack} from '../pipeline/journey/audio';

const [sbPath, out] = process.argv.slice(2);
const sb = journeyStoryboardSchema.parse(JSON.parse(fs.readFileSync(sbPath, 'utf8')));
const t0 = Date.now();
const r = buildJourneySoundtrack(sb, out);
console.log(JSON.stringify(r), `${((Date.now() - t0) / 1000).toFixed(0)} s`);
