/**
 * The SHORTS AGENT: everything vertical, on its own schedule (launchd runs it
 * every day at 10:00, next to the video agent that runs make-video).
 *
 *   npm run daily-shorts [-- --scheduled] [--topic "..."] [--no-daily] [--no-cutdowns]
 *
 *  1. Daily race Short: a fresh race made only as a Short (its own topic
 *     contest, numbers, simulation, commentary and fact-check), rendered as a
 *     stand-alone vertical Short. So there is a new Short every day, even on
 *     days the video agent makes a Newt or viewer-question episode.
 *  2. Cut-downs: every race video in output/ that has no Shorts yet gets its
 *     two Shorts (the whole race, and a cliffhanger). If the video agent is
 *     still working, this waits for it first, so today's race is included.
 *
 * Its own lock, log and history (shorts-history.json); it never touches the
 * video agent's run. Nothing is uploaded anywhere.
 */
import fs from 'node:fs';
import path from 'node:path';
import {parseArgs} from 'node:util';
import {raceStoryboardSchema} from '../src/race/schema';
import {runRaceEngine} from './race/engine';
import {makeRaceShorts, type ShortResult} from './race/short';
import {LlmAuthError, setTranscriptDir} from './llm';
import {claudeCliReady} from './llm/claude-cli';
import {relFolder, type HistoryEntry} from './idea/history';
import {announce} from './pack/notify';
import {loadConfig} from './util/config';
import {log, startLogFile} from './util/log';
import {OUTPUT_DIR, ROOT, WORK_DIR, ensureDirs} from './util/paths';

const {values: args} = parseArgs({
	options: {
		scheduled: {type: 'boolean', default: false},
		topic: {type: 'string'},
		'no-daily': {type: 'boolean', default: false},
		'no-cutdowns': {type: 'boolean', default: false},
	},
	allowPositionals: true,
});

const SHORTS_HISTORY = path.join(ROOT, 'shorts-history.json');
const LOCK = path.join(WORK_DIR, 'make-shorts.lock');
const VIDEO_LOCK = path.join(WORK_DIR, 'make-video.lock');
type ShortsEntry = HistoryEntry & {kind: 'solo' | 'cutdown'};

const today = () => {
	const d = new Date();
	return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const stamp = () => {
	const d = new Date();
	const p = (n: number) => String(n).padStart(2, '0');
	return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}-${p(d.getHours())}-${p(d.getMinutes())}-${p(d.getSeconds())}`;
};
const loadShortsHistory = (): ShortsEntry[] => (fs.existsSync(SHORTS_HISTORY) ? JSON.parse(fs.readFileSync(SHORTS_HISTORY, 'utf8')) : []);
const addShortsHistory = (e: ShortsEntry) => {
	e = {...e, folder: relFolder(e.folder)};
	const h = loadShortsHistory().filter((x) => !(x.folder === e.folder && x.kind === e.kind));
	h.push(e);
	fs.writeFileSync(SHORTS_HISTORY, JSON.stringify(h, null, 2) + '\n');
};

const pidAlive = (file: string) => {
	if (!fs.existsSync(file)) return false;
	const pid = Number(fs.readFileSync(file, 'utf8'));
	try {
		process.kill(pid, 0);
		return true;
	} catch (e) {
		return (e as NodeJS.ErrnoException).code !== 'ESRCH';
	}
};

const takeLock = () => {
	if (pidAlive(LOCK)) throw new Error(`Another Shorts run is in progress (pid ${fs.readFileSync(LOCK, 'utf8')}).`);
	fs.writeFileSync(LOCK, String(process.pid));
	const release = () => fs.existsSync(LOCK) && Number(fs.readFileSync(LOCK, 'utf8')) === process.pid && fs.rmSync(LOCK);
	process.on('exit', release);
	process.on('SIGINT', () => process.exit(130));
	process.on('SIGTERM', () => process.exit(143));
};

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Race folders in output/ that have a finished video but no Shorts yet. */
const racesWithoutShorts = () =>
	fs
		.readdirSync(OUTPUT_DIR)
		.map((d) => path.join(OUTPUT_DIR, d))
		.filter((f) => {
			try {
				if (!fs.statSync(f).isDirectory() || !fs.existsSync(path.join(f, 'video.mp4')) || !fs.existsSync(path.join(f, 'storyboard.json'))) return false;
				if (fs.readdirSync(f).some((x) => /^short-.*\.mp4$/.test(x))) return false;
				return JSON.parse(fs.readFileSync(path.join(f, 'storyboard.json'), 'utf8')).format === 'race';
			} catch {
				return false;
			}
		})
		.sort();

const dailyShort = async (): Promise<string | null> => {
	const cfg = loadConfig();
	const history = loadShortsHistory();
	if (args.scheduled && history.some((h) => h.kind === 'solo' && h.date === today())) {
		log.info("Today's daily Short is already made.");
		return null;
	}
	const ready = await claudeCliReady();
	if (!ready.ok && cfg.llm.provider === 'claude-cli') throw new LlmAuthError(`Claude Code (claude -p) is not ready: ${ready.message}`);
	const id = stamp();
	const runDir = path.join(WORK_DIR, 'shorts-runs', id);
	fs.mkdirSync(runDir, {recursive: true});
	setTranscriptDir(path.join(runDir, 'claude'));
	log.step('Daily race Short: finding a race');
	const idea = await runRaceEngine({topic: args.topic, runDir, seed: Number(id.replace(/\D/g, '').slice(-6)) || 1, maxTopics: cfg.shorts.dailyTopics, contestSize: cfg.shorts.dailyContest, maxRewrites: cfg.shorts.dailyRewrites, extraHistory: history});
	const sb = idea.storyboard;
	let folder = path.join(OUTPUT_DIR, `${today()}-short-${sb.meta.slug}`);
	for (let i = 2; fs.existsSync(path.join(folder, 'storyboard.json')); i++) folder = path.join(OUTPUT_DIR, `${today()}-short-${sb.meta.slug}-${i}`);
	fs.mkdirSync(folder, {recursive: true});
	fs.writeFileSync(path.join(folder, 'storyboard.json'), JSON.stringify(sb, null, 2));
	const episode = history.filter((h) => h.kind === 'solo').length + 1;
	const res = await makeRaceShorts({sb, folder, workDir: path.join(runDir, 'shorts'), variants: ['solo'], episode});
	addShortsHistory({date: today(), title: sb.meta.title, slug: sb.meta.slug, keywords: idea.pitch.keywords, folder, kind: 'solo'});
	const bad = res.flatMap((r) => r.problems);
	return `Daily Race #${episode}: ${sb.meta.title}${bad.length ? ` (check: ${bad.join('; ')})` : ''}`;
};

const cutdowns = async (): Promise<string[]> => {
	const cfg = loadConfig();
	if (pidAlive(VIDEO_LOCK)) {
		log.info('The video agent is still working; waiting for it so its race can be cut into Shorts too.');
		const until = Date.now() + cfg.shorts.waitForVideoHours * 3600e3;
		while (pidAlive(VIDEO_LOCK) && Date.now() < until) await sleep(60e3);
		if (pidAlive(VIDEO_LOCK)) log.warn(`Stopped waiting after ${cfg.shorts.waitForVideoHours} h; its Shorts will be made on the next run.`);
	}
	const out: string[] = [];
	for (const folder of racesWithoutShorts()) {
		const sb = raceStoryboardSchema.parse(JSON.parse(fs.readFileSync(path.join(folder, 'storyboard.json'), 'utf8')));
		log.step(`Cutting "${sb.meta.title}" into Shorts`);
		const res: ShortResult[] = await makeRaceShorts({sb, folder, workDir: path.join(WORK_DIR, 'shorts', sb.meta.slug)});
		addShortsHistory({date: today(), title: sb.meta.title, slug: sb.meta.slug, keywords: [], folder, kind: 'cutdown'});
		const bad = res.flatMap((r) => r.problems);
		out.push(`${res.length} Shorts from "${sb.meta.title}"${bad.length ? ` (check: ${bad.join('; ')})` : ''}`);
	}
	return out;
};

const main = async () => {
	const t0 = Date.now();
	ensureDirs();
	const logFile = startLogFile(`make-shorts-${stamp()}.log`);
	log.step(`Outrun Physics Shorts agent (log: ${logFile})`);
	takeLock();
	const cfg = loadConfig();
	const lines: string[] = [];
	let firstFolder: string | undefined;
	if (cfg.shorts.daily && !args['no-daily']) {
		const l = await dailyShort();
		if (l) {
			lines.push(l);
			firstFolder = loadShortsHistory().filter((h) => h.kind === 'solo').pop()?.folder;
		}
	}
	if (cfg.shorts.enabled && !args['no-cutdowns']) lines.push(...(await cutdowns()));
	if (!lines.length) {
		log.info('Nothing to do.');
		return;
	}
	log.ok(`Shorts agent done in ${Math.round((Date.now() - t0) / 60000)} min:\n  ${lines.join('\n  ')}`);
	await announce({ok: true, kind: 'shorts', title: lines.join(' · ').slice(0, 300), folder: firstFolder});
};

main().catch(async (e) => {
	const msg = e instanceof LlmAuthError ? 'Claude needs you to sign in again: run "claude auth login".' : (e as Error).message;
	log.error(`Shorts agent failed: ${msg}`);
	await announce({ok: false, kind: 'shorts', title: msg.slice(0, 120)});
	process.exit(1);
});
