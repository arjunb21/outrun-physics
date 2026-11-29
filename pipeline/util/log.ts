/**
 * Logging to the terminal and to logs/<run>.log at the same time, so the
 * daily scheduled runs leave a complete record.
 */
import fs from 'node:fs';
import path from 'node:path';
import {LOGS_DIR} from './paths';

let logFile: string | null = null;

export const startLogFile = (name: string) => {
	fs.mkdirSync(LOGS_DIR, {recursive: true});
	logFile = path.join(LOGS_DIR, name);
	return logFile;
};

const stamp = () => {
	// local time, so log times match the clock on the Mac
	const d = new Date();
	const p = (n: number) => String(n).padStart(2, '0');
	return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}:${p(d.getSeconds())}`;
};

const write = (level: string, msg: string) => {
	const line = `[${stamp()}] ${level} ${msg}`;
	if (level === 'ERROR') console.error(line);
	else console.log(line);
	if (logFile) fs.appendFileSync(logFile, line + '\n');
};

export const log = {
	info: (m: string) => write('INFO ', m),
	step: (m: string) => write('STEP ', '== ' + m),
	warn: (m: string) => write('WARN ', m),
	error: (m: string) => write('ERROR', m),
	ok: (m: string) => write('OK   ', m),
};
