// Outrun Physics agent team launcher (installed by scripts/schedule-install.sh as
// com.outrun_physics.team). launchd starts it at the daily time and then every
// hour while the Mac is awake (once on waking if it slept through). Each time:
//  - today's Short already made: done -> nothing; waiting for your OK -> if you
//    pressed "Looks good" in Agent Board, mark the day done
//  - lid closed (Mac in a bag) -> wait; it starts after the lid opens
//  - otherwise run `npm run team` (it resumes where it stopped), at most
//    MAX_TRIES times a day (a usage limit or a sleep can stop a run)
// The team never uploads anything. HYPO_DRY_RUN=1 only logs what it would do.
import {spawn, execFile, execFileSync} from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const PROJECT = '__PROJECT__';
const HOUR = Number('__HOUR__');
const MINUTE = Number('__MINUTE__');
const MAX_TRIES = 4;
const RETRY_MIN = 55;
const DRY = Boolean(process.env.HYPO_DRY_RUN);
const SUPPORT = path.join(os.homedir(), 'Library', 'Application Support', 'Outrun_Physics');
const LOCK = path.join(SUPPORT, 'team.lock');
const TRIES = path.join(SUPPORT, 'team-tries.json');
const PATH = [path.dirname(process.execPath), path.join(os.homedir(), '.local', 'bin'), '/opt/homebrew/bin', '/usr/local/bin', '/usr/bin', '/bin', '/usr/sbin', '/sbin'].join(':');
const stamp = () => new Date().toLocaleString('sv-SE');
fs.mkdirSync(path.join(PROJECT, 'logs'), {recursive: true});
const logFile = path.join(PROJECT, 'logs', 'team-agent.log');
const log = (m) => fs.appendFileSync(logFile, `[${stamp()}] ${m}\n`);
const notify = (msg) => execFile('/usr/bin/osascript', ['-e', `display notification "${msg.replace(/"/g, '\\"')}" with title "Outrun Physics team"`]);

const now = new Date();
const today = now.toLocaleDateString('sv-SE');
const start = new Date(now);
start.setHours(HOUR, MINUTE, 0, 0);
if (now < start) process.exit(0); // too early today (an hourly tick before the daily time)

const state = (() => {
	try {
		return JSON.parse(fs.readFileSync(path.join(PROJECT, '.work.nosync', 'team', today, 'state.json'), 'utf8'));
	} catch {
		return null;
	}
})();
if (state?.stage === 'done') process.exit(0);
if (state?.stage === 'your-ok') {
	// "Looks good" in Agent Board writes requests.json; the team's --revise then
	// marks the day done and adds the topic to the history (no Claude calls)
	let approved = false;
	try {
		approved = Boolean(JSON.parse(fs.readFileSync(path.join(PROJECT, '.work.nosync', 'team', today, 'requests.json'), 'utf8')).approved);
	} catch {}
	if (approved && !DRY) {
		log('your OK is in: marking today done');
		try {
			execFileSync('/usr/bin/env', ['npm', 'run', 'team', '--', '--revise'], {cwd: PROJECT, env: {...process.env, PATH}, stdio: ['ignore', fs.openSync(logFile, 'a'), fs.openSync(logFile, 'a')], timeout: 120_000});
		} catch (e) {
			log(`marking today done failed: ${e.message.split('\n')[0]}`);
		}
	}
	process.exit(0);
}

// Only when the lid is open (or the Mac runs closed on an external display).
// A closed Mac in a bag still wakes for a few seconds now and then; starting
// then would freeze the team, or worse, run Blender in a bag with no airflow.
const lidClosedNoScreen = (() => {
	try {
		const out = execFileSync('/usr/sbin/ioreg', ['-r', '-k', 'AppleClamshellState', '-d', '4'], {encoding: 'utf8', timeout: 10_000});
		return /"AppleClamshellState" = Yes/.test(out) && /"AppleClamshellCausesSleep" = Yes/.test(out);
	} catch {
		return false;
	}
})();
if (lidClosedNoScreen) {
	log('lid closed: not starting (waiting for the lid to open)');
	process.exit(0);
}
// A sleeping Mac (lid open or not) wakes for a few seconds of maintenance
// ("dark wake") with graphics off; starting then froze the 2026-12-05 run.
// Only start in a full wake, when macOS reports Graphics among its capabilities.
const darkWake = (() => {
	try {
		const out = execFileSync('/usr/bin/pmset', ['-g', 'systemstate'], {encoding: 'utf8', timeout: 10_000});
		const caps = /Current System Capabilities are:(.*)/.exec(out)?.[1] ?? '';
		return caps.trim() !== '' && !/Graphics/.test(caps);
	} catch {
		return false;
	}
})();
if (darkWake) {
	log('Mac only briefly awake (maintenance wake): not starting');
	process.exit(0);
}

let tries = {date: today, n: 0};
try {
	const t = JSON.parse(fs.readFileSync(TRIES, 'utf8'));
	if (t.date === today) tries = t;
} catch {}
if (tries.n >= MAX_TRIES) process.exit(0);
// the launcher looks every 10 minutes, but a failed try is retried only after RETRY_MIN
// (most failures are the Claude plan's usage limit, which needs time to reset)
if (tries.at && Date.now() - Date.parse(tries.at) < RETRY_MIN * 60_000) process.exit(0);

// one run at a time
try {
	const pid = Number(fs.readFileSync(LOCK, 'utf8'));
	process.kill(pid, 0);
	process.exit(0); // still running
} catch {}

// a team run started by hand or by the Agent Board app holds this lock
try {
	const pid = Number(fs.readFileSync(path.join(PROJECT, '.work.nosync', 'team', 'run.lock'), 'utf8'));
	process.kill(pid, 0);
	process.exit(0); // still running
} catch {}

// the fonts the Shorts render with (a one-time download; no-op once present)
try {
	execFileSync(process.execPath, [path.join(PROJECT, 'scripts', 'fetch-fonts.mjs')], {cwd: PROJECT, stdio: 'ignore', timeout: 60_000});
} catch {}

if (DRY) {
	log(`dry run: would start the team (try ${tries.n + 1} of ${MAX_TRIES}), stage now ${state?.stage ?? 'none'}`);
	process.exit(0);
}
fs.mkdirSync(SUPPORT, {recursive: true});
fs.writeFileSync(TRIES, JSON.stringify({date: today, n: tries.n + 1, at: new Date().toISOString()}));
log(`starting the team (try ${tries.n + 1} of ${MAX_TRIES})`);
// bring the overnight cloud work (approved script) first, if there is any
try {
	execFileSync(process.execPath, [path.join(PROJECT, 'scripts', 'fetch-team.mjs')], {cwd: PROJECT, env: {...process.env, PATH}, stdio: ['ignore', fs.openSync(logFile, 'a'), fs.openSync(logFile, 'a')], timeout: 300_000});
} catch (e) {
	log(`fetching the overnight work failed: ${e.message.split('\n')[0]}`);
}
const child = spawn('/usr/bin/caffeinate', ['-i', 'npm', 'run', 'team'], {cwd: PROJECT, env: {...process.env, PATH}, stdio: ['ignore', fs.openSync(logFile, 'a'), fs.openSync(logFile, 'a')]});
fs.writeFileSync(LOCK, String(child.pid));
child.on('close', (code) => {
	fs.rmSync(LOCK, {force: true});
	log(`team run finished with exit code ${code}`);
	if (code === 1 && tries.n + 1 >= MAX_TRIES) notify('The agent team could not finish today. See logs/team-agent.log.');
});
