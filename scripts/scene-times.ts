/** Print a time (s) ~70% into every scene of a storyboard, for review stills. */
import fs from 'node:fs';
import {storyboardSchema} from '../src/storyboard/schema';
import {buildTimeline} from '../src/storyboard/timeline';
const sb = storyboardSchema.parse(JSON.parse(fs.readFileSync(process.argv[2], 'utf8')));
const k = Number(process.argv[3] ?? 0.7);
const tl = buildTimeline(sb, 30);
console.log(tl.items.map((it) => ((it.from + it.durationInFrames * k) / 30).toFixed(2)).join(','));
