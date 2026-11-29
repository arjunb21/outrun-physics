/** Brightness at the quarter-point of every transition in a finished video, grouped by type. */
import fs from 'node:fs';
import path from 'node:path';
import {storyboardSchema} from '../src/storyboard/schema';
import {buildTimeline} from '../src/storyboard/timeline';
import {ffmpeg} from '../pipeline/util/ffmpeg';
import {readPng, regionStats} from '../pipeline/qa/image';
const [sbFile, video, work] = process.argv.slice(2);
const sb = storyboardSchema.parse(JSON.parse(fs.readFileSync(sbFile, 'utf8')));
const tl = buildTimeline(sb, 60);
fs.mkdirSync(work, {recursive: true});
const by: Record<string, number[]> = {};
const seen: Record<string, number> = {};
for (const it of tl.items) {
	if (!it.transitionInFrames) continue;
	seen[it.transitionIn] = (seen[it.transitionIn] ?? 0) + 1;
	if (seen[it.transitionIn] > 3) continue;
	const t = (it.from + it.transitionInFrames * 0.25) / 60;
	const out = path.join(work, `t-${it.transitionIn}-${t.toFixed(2)}.png`);
	ffmpeg(['-y', '-ss', t.toFixed(3), '-i', video, '-frames:v', '1', '-vf', 'scale=320:-1', out]);
	const i = readPng(out);
	(by[it.transitionIn] ??= []).push(+regionStats(i, 0, 0, i.width, i.height).mean.toFixed(4));
}
console.log(JSON.stringify(by), JSON.stringify(seen));
