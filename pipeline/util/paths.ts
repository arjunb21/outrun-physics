import path from 'node:path';
import {fileURLToPath} from 'node:url';

/** Project root (the folder that holds package.json). */
export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
/** output/ is a link to output.nosync/ so big videos stay on this Mac and out of iCloud. */
export const OUTPUT_DIR = path.join(ROOT, 'output');
export const LOGS_DIR = path.join(ROOT, 'logs');
/** Scratch space for runs (chunks, stills, transcripts); never synced to iCloud. */
export const WORK_DIR = path.join(ROOT, '.work.nosync');
export const ASSETS_DIR = path.join(ROOT, 'assets');
export const PUBLIC_DIR = path.join(ROOT, 'public');
export const BRANDING_DIR = path.join(ROOT, 'branding');
export const HISTORY_FILE = path.join(ROOT, 'topics-history.json');

import fs from 'node:fs';

/** Create the local-only folders (and the output -> output.nosync link) if missing. */
export const ensureDirs = () => {
	const real = path.join(ROOT, 'output.nosync');
	fs.mkdirSync(real, {recursive: true});
	if (!fs.existsSync(OUTPUT_DIR)) fs.symlinkSync('output.nosync', OUTPUT_DIR);
	for (const d of [WORK_DIR, LOGS_DIR, path.join(ASSETS_DIR, 'sfx'), path.join(ASSETS_DIR, 'music')]) fs.mkdirSync(d, {recursive: true});
};
