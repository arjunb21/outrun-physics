/**
 * Renders the LIFE episode's places as real 3D rooms with Blender
 * (blender/life_sets.py): one Cycles still per place and time of day, into
 * public/plates/<run>/ so the video can draw the stickmen and captions on top.
 * Returns undefined when Blender isn't installed (e.g. in the cloud): the
 * video then draws the rooms itself, as before.
 */
import {execFileSync} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import type {LifeStoryboard} from '../../src/life/schema';
import {plateKey} from '../../src/life/Settings';
import {ROOT} from '../util/paths';
import {log} from '../util/log';

export const findBlender = () =>
	[process.env.BLENDER, '/opt/homebrew/bin/blender', '/Applications/Blender.app/Contents/MacOS/Blender'].find((p): p is string => Boolean(p && fs.existsSync(p)));

export const renderPlates = (sb: LifeStoryboard, runId: string, samples = 48): Record<string, string> | undefined => {
	const blender = findBlender();
	if (!blender) {
		log.warn('Blender is not installed here: drawing the rooms in 2D instead');
		return undefined;
	}
	const rel = path.join('plates', runId);
	const outDir = path.join(ROOT, 'public', rel);
	fs.mkdirSync(outDir, {recursive: true});
	const seen = new Map<string, {id: string; setting: string; clock?: string}>();
	for (const s of sb.life.scenes) {
		const key = plateKey(s.setting, s.clock);
		if (!seen.has(key)) seen.set(key, {id: key, setting: s.setting, clock: s.clock});
	}
	const job = path.join(outDir, 'job.json');
	fs.writeFileSync(job, JSON.stringify({outDir, samples, plates: [...seen.values()]}));
	const t0 = Date.now();
	execFileSync(blender, ['-b', '--python', path.join(ROOT, 'blender', 'life_sets.py'), '--', job], {stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 1024 * 1024 * 256, timeout: 60 * 60_000});
	const plates: Record<string, string> = {};
	for (const key of seen.keys()) if (fs.existsSync(path.join(outDir, `${key}.png`))) plates[key] = `${rel}/${key}.png`;
	log.ok(`Blender: ${Object.keys(plates).length} 3D room(s) rendered in ${Math.round((Date.now() - t0) / 1000)} s`);
	return plates;
};

/** Removes a run's plates from public/ once the video is done (they would be copied into every later bundle). */
export const cleanPlates = (runId: string) => fs.rmSync(path.join(ROOT, 'public', 'plates', runId), {recursive: true, force: true});
