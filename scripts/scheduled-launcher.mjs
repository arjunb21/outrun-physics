// Outrun Physics daily launcher. The installer copies this file twice to
// ~/Library/Application Support/Outrun_Physics/ (outside the protected
// Documents folder), once per agent, and launchd runs each copy once a day:
//  - the video agent runs pipeline/make-video.ts --scheduled
//  - the Shorts agent runs pipeline/make-shorts.ts --scheduled
//  - keeps the Mac awake while working (caffeinate)
//  - if macOS blocks access to the project folder, it tells you with a
//    notification instead of failing silently
import {spawn, execFile} from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const PROJECT = '__PROJECT__';
const SCRIPT = '__SCRIPT__';
const NAME = '__NAME__';
const LOGDIR = path.join(os.homedir(), 'Library', 'Logs', 'Outrun_Physics');
fs.mkdirSync(LOGDIR, {recursive: true});
const fallbackLog = path.join(LOGDIR, `${NAME}.log`);
const stamp = () => new Date().toLocaleString('sv-SE');
const notify = (msg) => execFile('/usr/bin/osascript', ['-e', `display notification "${msg.replace(/"/g, '\\"')}" with title "Outrun Physics"`]);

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
log(`scheduled ${NAME} run starting (node ${process.version})`);
if (process.env.HYPO_DRY_RUN) {
	log(`dry run: project folder is accessible; would now run ${SCRIPT} --scheduled`);
	process.exit(0);
}
const caff = spawn('/usr/bin/caffeinate', ['-i', '-w', String(process.pid)], {stdio: 'ignore'});
const env = {...process.env, PATH: [path.dirname(process.execPath), path.join(os.homedir(), '.local', 'bin'), '/opt/homebrew/bin', '/usr/local/bin', '/usr/bin', '/bin', '/usr/sbin', '/sbin'].join(':')};
const out = fs.openSync(logFile, 'a');
const child = spawn(process.execPath, [path.join(PROJECT, 'node_modules', 'tsx', 'dist', 'cli.mjs'), SCRIPT, '--scheduled'], {cwd: PROJECT, env, stdio: ['ignore', out, out]});
child.on('close', (code) => {
	log(`scheduled ${NAME} run finished with exit code ${code}`);
	caff.kill();
	process.exit(code ?? 1);
});
