#!/usr/bin/env node
/**
 * Brings the videos made in the cloud down to this Mac:
 *   npm run fetch-videos
 * It looks at the recent "Daily videos" runs on GitHub, downloads every
 * locked bundle it hasn't fetched yet, unlocks it with the password in
 * ~/.config/outrun_physics/output-password, and puts the folders in output/
 * (and the run logs in logs/), exactly where the Mac's own runs put them.
 * Needs the GitHub CLI (`gh`), signed in.
 */
import {execFileSync} from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
import {unlock} from './vault.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUTPUT = path.join(ROOT, 'output.nosync');
const LOGS = path.join(ROOT, 'logs');
const WORK = path.join(ROOT, '.work.nosync', 'fetch');
const SEEN_FILE = path.join(ROOT, '.work.nosync', 'fetched-artifacts.json');
const PASSWORD_FILE = path.join(os.homedir(), '.config', 'outrun_physics', 'output-password');

const gh = (...args) => execFileSync('gh', args, {cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe']});

const fail = (msg) => {
	console.error(msg);
	process.exit(1);
};

try {
	gh('--version');
} catch {
	fail('The GitHub CLI is missing. Install it with: brew install gh   then sign in with: gh auth login');
}
if (!fs.existsSync(PASSWORD_FILE)) fail(`No password file at ${PASSWORD_FILE}.`);
process.env.OUTRUN_VAULT_PASSWORD = fs.readFileSync(PASSWORD_FILE, 'utf8').trim();

const seen = new Set(fs.existsSync(SEEN_FILE) ? JSON.parse(fs.readFileSync(SEEN_FILE, 'utf8')) : []);
const repo = gh('repo', 'view', '--json', 'nameWithOwner', '-q', '.nameWithOwner').trim();
const artifacts = JSON.parse(gh('api', `repos/${repo}/actions/artifacts?per_page=50`)).artifacts.filter((a) => !a.expired && /^(video|shorts)-\d{4}-\d{2}-\d{2}$/.test(a.name) && !seen.has(a.id));

if (!artifacts.length) {
	console.log('Nothing new in the cloud. (Runs start at 10:00; the big video takes a few hours.)');
	process.exit(0);
}

const brought = [];
for (const a of artifacts.sort((x, y) => x.created_at.localeCompare(y.created_at))) {
	const dir = path.join(WORK, String(a.id));
	fs.rmSync(dir, {recursive: true, force: true});
	fs.mkdirSync(dir, {recursive: true});
	process.stdout.write(`Downloading ${a.name} (${Math.round(a.size_in_bytes / 1e6)} MB)… `);
	gh('run', 'download', String(a.workflow_run.id), '-n', a.name, '-D', dir);
	const file = path.join(dir, `${a.name}.opv`);
	await unlock(file, path.join(dir, 'open'));
	for (const [from, to] of [[path.join(dir, 'open', 'output'), OUTPUT], [path.join(dir, 'open', 'logs'), LOGS]]) {
		if (!fs.existsSync(from)) continue;
		fs.mkdirSync(to, {recursive: true});
		for (const name of fs.readdirSync(from)) {
			let dest = path.join(to, name);
			for (let i = 2; fs.existsSync(dest); i++) dest = path.join(to, `${name}-cloud${i > 2 ? i - 1 : ''}`);
			fs.cpSync(path.join(from, name), dest, {recursive: true});
			if (to === OUTPUT) brought.push(path.basename(dest));
		}
	}
	fs.rmSync(dir, {recursive: true, force: true});
	seen.add(a.id);
	fs.writeFileSync(SEEN_FILE, JSON.stringify([...seen]));
	console.log('done');
}

if (brought.length) {
	console.log(`\nNew in output/:\n${brought.map((b) => `  ${b}`).join('\n')}`);
	if (process.platform === 'darwin') execFileSync('/usr/bin/open', [path.join(OUTPUT, brought[0])]);
} else {
	console.log('\nThe runs finished, but they made no video (check the newest log in logs/).');
}
