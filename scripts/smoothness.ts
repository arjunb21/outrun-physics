/**
 * Motion smoothness check on a rendered 60 fps file: frame-to-frame change
 * should vary gently. Flags duplicate frames inside motion (stutter) and
 * sudden spikes that are not scene cuts.
 *   npx tsx scripts/smoothness.ts <video.mp4> <workdir> [startSec] [seconds]
 */
import fs from 'node:fs';
import path from 'node:path';
import {ffmpeg} from '../pipeline/util/ffmpeg';
import {readPng} from '../pipeline/qa/image';

const [file, work, start = '0', secs = '4'] = process.argv.slice(2);
const dir = path.join(work, 'smooth');
fs.rmSync(dir, {recursive: true, force: true});
fs.mkdirSync(dir, {recursive: true});
ffmpeg(['-ss', start, '-i', file, '-t', secs, '-vf', 'scale=480:-1', path.join(dir, 'f%04d.png')]);
const files = fs.readdirSync(dir).sort();
const diffs: number[] = [];
let prev = readPng(path.join(dir, files[0]));
for (const f of files.slice(1)) {
	const cur = readPng(path.join(dir, f));
	let s = 0;
	for (let i = 0; i < cur.data.length; i += 16) s += Math.abs(cur.data[i] - prev.data[i]) + Math.abs(cur.data[i + 1] - prev.data[i + 1]);
	diffs.push(s / (cur.data.length / 16) / 2);
	prev = cur;
}
const sorted = [...diffs].sort((a, b) => a - b);
const med = sorted[Math.floor(sorted.length / 2)];
const dup = diffs.filter((d) => d < med * 0.15).length;
const spikes = diffs.filter((d) => d > med * 4).length;
console.log(`frames ${files.length}, median change ${med.toFixed(3)}, near-duplicate frames ${dup}, spikes ${spikes}`);
console.log(diffs.map((d) => d.toFixed(2)).join(' '));
