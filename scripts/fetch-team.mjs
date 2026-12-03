#!/usr/bin/env node
/**
 * Brings today's overnight team work (research, scripts, judge scores, the
 * approved script) from the cloud to this Mac:  node scripts/fetch-team.mjs
 * Puts it in .work.nosync/team/<today>/ unless the Mac already has an approved
 * script for today. Needs `gh` (signed in) and the password file used by
 * fetch-videos. Exits 0 quietly when there is nothing to fetch.
 */
import {execFileSync} from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const today = new Date().toLocaleDateString('sv-SE');
const DAY = path.join(ROOT, '.work.nosync', 'team', today);
const PASSWORD_FILE = path.join(os.homedir(), '.config', 'outrun_physics', 'output-password');
const gh = (...args) => execFileSync('gh', args, {cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe']});

if (fs.existsSync(path.join(DAY, 'approved.json'))) process.exit(0);
if (!fs.existsSync(PASSWORD_FILE)) process.exit(0);
try {
	const repo = gh('repo', 'view', '--json', 'nameWithOwner', '-q', '.nameWithOwner').trim();
	const a = JSON.parse(gh('api', `repos/${repo}/actions/artifacts?per_page=50&name=team-${today}`)).artifacts.find((x) => !x.expired);
	if (!a) {
		console.log('No overnight team work in the cloud for today.');
		process.exit(0);
	}
	const work = path.join(ROOT, '.work.nosync', 'fetch-team');
	fs.rmSync(work, {recursive: true, force: true});
	fs.mkdirSync(work, {recursive: true});
	gh('run', 'download', String(a.workflow_run.id), '-n', a.name, '-D', work);
	execFileSync(process.execPath, [path.join(ROOT, 'scripts', 'vault.mjs'), 'unlock', path.join(work, `${a.name}.opv`), path.join(work, 'open')], {
		env: {...process.env, OUTRUN_VAULT_PASSWORD: fs.readFileSync(PASSWORD_FILE, 'utf8').trim()},
		stdio: 'inherit',
	});
	const from = path.join(work, 'open', 'team');
	if (fs.existsSync(path.join(from, 'approved.json'))) {
		fs.mkdirSync(DAY, {recursive: true});
		fs.cpSync(from, DAY, {recursive: true});
		console.log(`Fetched today's approved script into ${DAY}`);
	} else console.log('The cloud team ran but approved nothing today; the Mac will try itself.');
	for (const f of fs.existsSync(path.join(work, 'open', 'logs')) ? fs.readdirSync(path.join(work, 'open', 'logs')) : []) fs.cpSync(path.join(work, 'open', 'logs', f), path.join(ROOT, 'logs', f));
	fs.rmSync(work, {recursive: true, force: true});
} catch (e) {
	console.log(`Could not fetch the overnight team work (${e.message.split('\n')[0]}); the Mac will do it itself.`);
}
