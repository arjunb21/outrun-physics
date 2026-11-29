/**
 * Runs the ffmpeg/ffprobe that ship with Remotion (no separate install).
 * Called with DYLD_LIBRARY_PATH pointing at Remotion's bundled libraries.
 */
import {execFileSync, spawnSync} from 'node:child_process';
import path from 'node:path';
import {ROOT} from './paths';

const DIR = path.join(ROOT, 'node_modules', '@remotion', 'compositor-darwin-arm64');
const env = () => ({...process.env, DYLD_LIBRARY_PATH: DIR});

export const FFMPEG = path.join(DIR, 'ffmpeg');
export const FFPROBE = path.join(DIR, 'ffprobe');

export const ffmpeg = (args: string[], opts: {maxBuffer?: number} = {}) =>
	execFileSync(FFMPEG, ['-hide_banner', '-loglevel', 'error', ...args], {env: env(), maxBuffer: opts.maxBuffer ?? 1024 * 1024 * 64});

/** ffmpeg writing to stdout (e.g. decoded PCM). Returns the raw bytes. */
export const ffmpegToBuffer = (args: string[]) =>
	execFileSync(FFMPEG, ['-hide_banner', '-loglevel', 'error', ...args], {env: env(), maxBuffer: 1024 * 1024 * 1024 * 2});

/** ffmpeg where the interesting output is on stderr (e.g. loudnorm analysis). */
export const ffmpegStderr = (args: string[]): string => {
	const r = spawnSync(FFMPEG, ['-hide_banner', ...args], {env: env(), maxBuffer: 1024 * 1024 * 64});
	return (r.stderr ?? Buffer.alloc(0)).toString();
};

export const ffprobeJson = (args: string[]) => {
	const out = execFileSync(FFPROBE, ['-v', 'error', '-of', 'json', ...args], {env: env()});
	return JSON.parse(out.toString());
};
