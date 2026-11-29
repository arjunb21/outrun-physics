/**
 * Make the vertical Shorts for a race that is already finished.
 *   npm run make-shorts -- output/<folder> [full|tease]
 * Reads <folder>/storyboard.json and writes short-*.mp4 + shorts-info.md there.
 */
import fs from 'node:fs';
import path from 'node:path';
import {raceStoryboardSchema} from '../src/race/schema';
import {makeRaceShorts} from '../pipeline/race/short';
import {WORK_DIR} from '../pipeline/util/paths';

const [folderArg, only] = process.argv.slice(2);
if (!folderArg) {
	console.error('Usage: npm run make-shorts -- output/<folder> [full|tease]');
	process.exit(1);
}
const folder = path.resolve(folderArg);
const raw = JSON.parse(fs.readFileSync(path.join(folder, 'storyboard.json'), 'utf8'));
if (raw.format !== 'race') {
	console.error('Shorts are made for races only for now (this storyboard is not a race).');
	process.exit(1);
}
const sb = raceStoryboardSchema.parse(raw);
const res = await makeRaceShorts({sb, folder, workDir: path.join(WORK_DIR, 'shorts', sb.meta.slug), variants: only ? [only as 'full' | 'tease' | 'solo'] : undefined});
console.log(res.map((r) => `${path.basename(r.file)}: ${r.seconds.toFixed(1)} s${r.problems.length ? ` (${r.problems.join('; ')})` : ''}`).join('\n'));
