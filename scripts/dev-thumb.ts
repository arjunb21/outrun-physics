/** Dev: render a thumbnail. npx tsx scripts/dev-thumb.ts <sb.json> <out.png> [sceneId] [at] */
import fs from 'node:fs';
import path from 'node:path';
import {storyboardSchema} from '../src/storyboard/schema';
import {stills} from '../pipeline/render/remotion';
const [sbPath, out, sceneId = '', at = '0.6'] = process.argv.slice(2);
const storyboard = storyboardSchema.parse(JSON.parse(fs.readFileSync(sbPath, 'utf8')));
const r = await stills({compositionId: 'Thumbnail', inputProps: {storyboard, sceneId: sceneId || null, at: Number(at)}, frames: [0], outDir: path.dirname(out), prefix: 'thumbtmp', onBrowserLog: (l) => console.log('browser:', l.text)});
fs.renameSync(r.files[0], out);
console.log(out);
