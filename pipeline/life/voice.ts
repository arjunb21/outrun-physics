/**
 * Reads the LIFE narration aloud with Kokoro (scripts/tts_kokoro.py, a free
 * voice model that runs on this machine) and writes each line's length back
 * into the storyboard, so the pictures follow the voice.
 * Python: $KOKORO_PYTHON, else the project's .venv.nosync, else python3.
 * Model files: ~/.cache/kokoro-onnx (or $KOKORO_DIR).
 */
import {execFileSync} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import type {Delivery, LifeStoryboard} from '../../src/life/schema';
import {planLife} from '../../src/life/plan';
import {loadConfig} from '../util/config';
import {ROOT} from '../util/paths';
import {log} from '../util/log';

export const kokoroPython = () => {
	if (process.env.KOKORO_PYTHON) return process.env.KOKORO_PYTHON;
	const venv = path.join(ROOT, '.venv.nosync', 'bin', 'python');
	return fs.existsSync(venv) ? venv : 'python3';
};

/** Speed of each delivery, relative to the configured speed */
export const DELIVERY_SPEED: Record<Delivery, number> = {normal: 1, excited: 1.1, fast: 1.17, dramatic: 0.88, slow: 0.85, deadpan: 0.95, question: 1};

export const recordNarration = (sb: LifeStoryboard, voiceDir: string): LifeStoryboard => {
	const cfg = loadConfig();
	const plan = planLife(sb);
	fs.mkdirSync(voiceDir, {recursive: true});
	const job = path.join(voiceDir, 'job.json');
	fs.writeFileSync(job, JSON.stringify({outDir: voiceDir, voice: cfg.life.voice, speed: cfg.life.speed, modelDir: process.env.KOKORO_DIR, items: plan.narration.map((n) => ({id: n.id, text: n.text, speed: +(cfg.life.speed * DELIVERY_SPEED[n.delivery]).toFixed(3)}))}));
	const t0 = Date.now();
	const out = execFileSync(kokoroPython(), [path.join(ROOT, 'scripts', 'tts_kokoro.py'), job], {encoding: 'utf8', maxBuffer: 1024 * 1024 * 16, stdio: ['ignore', 'pipe', 'pipe']});
	const {durations} = JSON.parse(out.trim().split('\n').pop()!) as {durations: Record<string, number>};
	const need = plan.narration.filter((n) => !(n.id in durations));
	if (need.length) throw new Error(`Narration missing for ${need.map((n) => n.id).join(', ')}`);
	const next: LifeStoryboard = JSON.parse(JSON.stringify(sb));
	next.life.hookDur = durations.hook;
	next.life.askDur = durations.ask;
	next.life.scenes.forEach((s, si) => s.beats.forEach((b, bi) => (b.dur = durations[`s${String(si).padStart(2, '0')}b${String(bi).padStart(2, '0')}`])));
	const total = Object.values(durations).reduce((a, b) => a + b, 0);
	log.ok(`Narration: ${plan.narration.length} lines, ${(total / 60).toFixed(1)} min of voice, recorded in ${Math.round((Date.now() - t0) / 1000)} s`);
	return next;
};
