/**
 * Runs the ffmpeg/ffprobe that ship with Remotion (no separate install), from
 * Remotion's package for this machine: compositor-darwin-arm64 on the Mac,
 * compositor-linux-x64-gnu in the cloud (GitHub Actions). They are called with
 * the library path pointing at that package's bundled libraries.
 */
import {execFileSync, spawnSync} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {ROOT} from './paths';

const PLATFORM_PACKAGES: Record<string, string[]> = {
	'darwin-arm64': ['compositor-darwin-arm64'],
	'darwin-x64': ['compositor-darwin-x64'],
	'linux-x64': ['compositor-linux-x64-gnu', 'compositor-linux-x64-musl'],
	'linux-arm64': ['compositor-linux-arm64-gnu', 'compositor-linux-arm64-musl'],
	'win32-x64': ['compositor-win32-x64-msvc'],
};
const candidates = (PLATFORM_PACKAGES[`${process.platform}-${process.arch}`] ?? []).map((p) => path.join(ROOT, 'node_modules', '@remotion', p));
const DIR = candidates.find((d) => fs.existsSync(d)) ?? candidates[0] ?? path.join(ROOT, 'node_modules', '@remotion', 'compositor-darwin-arm64');
const LIB_VAR = process.platform === 'darwin' ? 'DYLD_LIBRARY_PATH' : 'LD_LIBRARY_PATH';
const env = () => ({...process.env, [LIB_VAR]: DIR});

const EXE = process.platform === 'win32' ? '.exe' : '';
export const FFMPEG = path.join(DIR, `ffmpeg${EXE}`);
export const FFPROBE = path.join(DIR, `ffprobe${EXE}`);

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
