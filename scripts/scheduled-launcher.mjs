// Outrun Physics daily launcher: the Mac's BACKUP for the cloud runs.
// The installer copies this file twice to ~/Library/Application Support/Outrun_Physics/
// (outside the protected Documents folder), once per agent:
//  - the video agent runs pipeline/make-video.ts --scheduled
//  - the Shorts agent runs pipeline/make-shorts.ts --scheduled
//
// The videos are normally made in the cloud (GitHub Actions, .github/workflows/daily.yml).
// launchd starts this launcher at the daily time and then every hour while the
// Mac is awake (once on waking if it slept through). Each time it asks GitHub
// how today's cloud run for this agent is doing:
//  - made it, or still making it      -> the Mac does nothing
//  - failed, or never started by the deadline (daily time + 2 h) -> the Mac
//    makes it itself, the same way it did before the cloud
//  - GitHub can't be reached          -> it waits for the deadline, then makes it itself
// Each agent settles once per day: after the cloud has made it or the Mac has
// made it, the hourly checks do nothing until tomorrow. If the Mac's own run
// fails (most often the Claude plan's usage limit, which resets after a few
// hours), the next hourly check tries again, up to MAX_TRIES times a day.
// When the Mac makes it, it first pulls the topic history from GitHub (so it
// doesn't repeat the cloud's topics) and pushes its own history back afterwards.
//
// Also: keeps the Mac awake while working (caffeinate), and if macOS blocks
// access to the project folder it says so with a notification.
// HYPO_DRY_RUN=1 only logs what it would do (used by npm run schedule:test).
import {spawn, execFile, execFileSync} from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const PROJECT = '__PROJECT__';
const SCRIPT = '__SCRIPT__';
const NAME = '__NAME__';
const HOUR = Number('__HOUR__');
const MINUTE = Number('__MINUTE__');
const MAX_TRIES = 4;
const DEADLINE_MIN = 120; // how long after the daily time the cloud gets to start (it starts at 10:23, retries at 10:53)
const AGENT = NAME.startsWith('video') ? 'video' : 'shorts';
const DRY = Boolean(process.env.HYPO_DRY_RUN);

const LOGDIR = path.join(os.homedir(), 'Library', 'Logs', 'Outrun_Physics');
const SUPPORT = path.join(os.homedir(), 'Library', 'Application Support', 'Outrun_Physics');
const STATE_FILE = path.join(SUPPORT, `state-${NAME}.json`);
fs.mkdirSync(LOGDIR, {recursive: true});
const fallbackLog = path.join(LOGDIR, `${NAME}.log`);
const stamp = () => new Date().toLocaleString('sv-SE');
const notify = (msg) => execFile('/usr/bin/osascript', ['-e', `display notification "${msg.replace(/"/g, '\\"')}" with title "Outrun Physics"`]);
const PATH = [path.dirname(process.execPath), path.join(os.homedir(), '.local', 'bin'), '/opt/homebrew/bin', '/usr/local/bin', '/usr/bin', '/bin', '/usr/sbin', '/sbin'].join(':');
const env = {...process.env, PATH};

let logFile = fallbackLog;
try {
	fs.accessSync(PROJECT, fs.constants.R_OK | fs.constants.W_OK);
	fs.readdirSync(PROJECT);
	fs.mkdirSync(path.join(PROJECT, 'logs'), {recursive: true});
	logFile = path.join(PROJECT, 'logs', `${NAME}.log`);
} catch (e) {
	fs.appendFileSync(fallbackLog, `[${stamp()}] Cannot access ${PROJECT}: ${e.message}\n`);
	notify('Daily run blocked: macOS did not allow access to the project folder. See README, "Daily schedule".');
	process.exit(1);
}
const log = (m) => fs.appendFileSync(logFile, `[${stamp()}] ${m}\n`);

// ---- what day is it, and has this agent already decided today?
const now = new Date();
const today = now.toLocaleDateString('sv-SE'); // YYYY-MM-DD, local time
const start = new Date(now);
start.setHours(HOUR, MINUTE, 0, 0);
const deadline = new Date(start.getTime() + DEADLINE_MIN * 60_000);
const midnight = new Date(now);
midnight.setHours(0, 0, 0, 0);

const readState = () => {
	try {
		return JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'));
	} catch {
		return {};
	}
};
const writeState = (decided, tries = 0) => fs.writeFileSync(STATE_FILE, JSON.stringify({date: today, decided, tries, at: stamp()}));

if (now < start && !DRY) process.exit(0); // an hourly check before the daily time: nothing to do yet
const state = readState();
const triesToday = state.date === today ? (state.tries ?? (state.decided === 'mac' ? 1 : 0)) : 0;
const settled = state.date === today && (state.decided === 'cloud' || state.decided === 'mac-made' || (state.decided === 'mac-failed' && triesToday >= MAX_TRIES) || state.decided === 'mac');
if (settled && !DRY) process.exit(0); // already settled today (quietly, so the log isn't spammed every hour)

// ---- ask GitHub how today's cloud run is doing
const gh = (...args) => execFileSync('gh', args, {cwd: PROJECT, env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 60_000});

/** @returns {'made'|'working'|'failed'|'none'|'unknown'} */
const cloudStatus = () => {
	let runs;
	try {
		runs = JSON.parse(gh('run', 'list', '--workflow', 'daily.yml', '--limit', '30', '--json', 'databaseId,createdAt,status'));
	} catch (e) {
		log(`could not ask GitHub (${String(e.stderr || e.message).trim().split('\n')[0]})`);
		return 'unknown';
	}
	const todays = runs.filter((r) => new Date(r.createdAt) >= midnight).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
	// look at every run today: one that made it counts, even if a later one failed
	const seen = [];
	for (const r of todays) {
		let jobs;
		try {
			jobs = JSON.parse(gh('run', 'view', String(r.databaseId), '--json', 'jobs')).jobs;
		} catch {
			return 'unknown';
		}
		const job = jobs.find((j) => j.name === `make (${AGENT})`);
		if (!job) {
			if (r.status === 'completed') continue; // ended before the agents (e.g. the gate failed)
			seen.push('working'); // the gate hasn't started this agent's job yet
			continue;
		}
		const step = (job.steps || []).find((s) => s.name === `Make the ${AGENT}`);
		if (job.status !== 'completed') {
			if (step && step.status === 'completed' && step.conclusion === 'skipped') continue;
			seen.push(step && step.status === 'completed' ? (step.conclusion === 'success' ? 'made' : 'failed') : 'working');
			continue;
		}
		if (!step || step.conclusion === 'skipped') {
			// The job ended without running the agent: either this run wasn't for
			// this agent (skip it), or setup failed (count that as a failure).
			const skipCheck = (job.steps || []).find((s) => s.name === 'Skip check');
			const install = (job.steps || []).find((s) => s.name === 'Install');
			if (install && install.conclusion === 'failure') seen.push('failed');
			else if (job.conclusion === 'cancelled' && skipCheck?.conclusion !== 'success') seen.push('failed');
			continue;
		}
		seen.push(step.conclusion === 'success' ? 'made' : 'failed');
	}
	for (const v of ['made', 'working', 'failed']) if (seen.includes(v)) return v;
	return 'none';
};

// "cloud": {"video": false} in the config: the big video is made on the Mac (with Blender), not in the cloud
let cloudOff = false;
try {
	const cfgFile = JSON.parse(fs.readFileSync(path.join(PROJECT, 'config', 'outrun_physics.config.json'), 'utf8'));
	cloudOff = cfgFile.cloud?.[AGENT] === false;
} catch {}
const status = cloudOff ? 'off' : cloudStatus();
const pastDeadline = now >= deadline;
let decision;
if (status === 'made') decision = 'cloud-made';
else if (status === 'working') decision = 'wait';
else if (status === 'failed' || status === 'off') decision = 'make-here';
else decision = pastDeadline ? 'make-here' : 'wait'; // 'none' or 'unknown'

if (DRY) {
	log(`dry run: today's cloud ${AGENT} is "${status}"; the Mac would ${decision === 'make-here' ? 'make it itself' : decision === 'wait' ? 'wait and check again in an hour' : 'do nothing (the cloud made it)'}`);
	console.log(`${AGENT}: cloud says "${status}" -> ${decision}`);
	process.exit(status === 'unknown' ? 2 : 0);
}
if (decision === 'wait') {
	log(`today's cloud ${AGENT}: ${status}; checking again in an hour`);
	process.exit(0);
}
if (decision === 'cloud-made') {
	log(`today's cloud ${AGENT} was made in the cloud; nothing to do on the Mac (fetch it with: npm run fetch-videos)`);
	writeState('cloud');
	process.exit(0);
}

// ---- the cloud didn't make it: make it here
writeState('mac-running', triesToday + 1);
log(`today's cloud ${AGENT}: ${status}${status === 'none' || status === 'unknown' ? ` by ${deadline.toLocaleTimeString('sv-SE').slice(0, 5)}` : ''}; making it on the Mac instead (try ${triesToday + 1} of ${MAX_TRIES})`);
const git = (...args) => execFileSync('git', args, {cwd: PROJECT, env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], timeout: 120_000});
const HISTORY = ['topics-history.json', 'shorts-history.json'];
try {
	git('pull', '-q', '--rebase', '--autostash');
	log('pulled the latest topic history from GitHub');
} catch (e) {
	log(`could not pull from GitHub (${String(e.stderr || e.message).trim().split('\n')[0]}); going on with the history on the Mac`);
}

const caff = spawn('/usr/bin/caffeinate', ['-i', '-w', String(process.pid)], {stdio: 'ignore'});
const out = fs.openSync(logFile, 'a');
const child = spawn(process.execPath, [path.join(PROJECT, 'node_modules', 'tsx', 'dist', 'cli.mjs'), SCRIPT, '--scheduled'], {cwd: PROJECT, env, stdio: ['ignore', out, out]});
child.on('close', (code) => {
	log(`scheduled ${NAME} run finished with exit code ${code}`);
	writeState(code === 0 ? 'mac-made' : 'mac-failed', triesToday + 1);
	if (code !== 0 && triesToday + 1 < MAX_TRIES) log('it will try again at the next hourly check');
	if (code === 0) {
		try {
			git('add', ...HISTORY);
			let changed = true;
			try {
				git('diff', '--cached', '--quiet', '--', ...HISTORY);
				changed = false;
			} catch {}
			if (changed) {
				git('commit', '-q', '-m', `History: ${AGENT} for ${today} (made on the Mac)`, '--', ...HISTORY);
				for (let i = 0; i < 3; i++) {
					try {
						git('pull', '-q', '--rebase', '--autostash');
						git('push', '-q');
						log('pushed the topic history to GitHub');
						break;
					} catch (e) {
						if (i === 2) log(`could not push the topic history (${String(e.stderr || e.message).trim().split('\n')[0]}); it will go up with the next push`);
					}
				}
			}
		} catch (e) {
			log(`could not save the topic history to git (${String(e.stderr || e.message).trim().split('\n')[0]})`);
		}
	}
	caff.kill();
	process.exit(code ?? 1);
});
