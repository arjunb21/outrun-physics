/**
 * topics-history.json: every video made so far, so new topics are never
 * too close to old ones.
 */
import fs from 'node:fs';
import path from 'node:path';
import {HISTORY_FILE, ROOT} from '../util/paths';

/** Folders are kept relative to the project, so the history works on any machine. */
export const relFolder = (f: string) => (path.isAbsolute(f) ? path.relative(ROOT, f) : f);

export type HistoryEntry = {date: string; title: string; slug: string; keywords: string[]; folder: string};

export const loadHistory = (): HistoryEntry[] => (fs.existsSync(HISTORY_FILE) ? JSON.parse(fs.readFileSync(HISTORY_FILE, 'utf8')) : []);

export const addToHistory = (e: HistoryEntry) => {
	e = {...e, folder: relFolder(e.folder)};
	// A re-render of the same video replaces its entry instead of adding a duplicate
	const h = loadHistory().filter((x) => !(x.slug === e.slug && x.date === e.date));
	h.push(e);
	fs.writeFileSync(HISTORY_FILE, JSON.stringify(h, null, 2) + '\n');
};

const STOP = new Set('what if the a an of to in on and or is are was were be all every no never would could earth s it its our we you your there their into for with without from at by as suddenly'.split(' '));

const stem = (w: string) => w.replace(/(ing|ed|es|s)$/, '');

export const tokens = (text: string) =>
	new Set(
		text
			.toLowerCase()
			.replace(/[^a-z0-9 ]+/g, ' ')
			.split(/\s+/)
			.filter((w) => w.length > 2 && !STOP.has(w))
			.map(stem),
	);

/** 0..1 overlap between two topics (title + keywords), Jaccard on stems. */
export const similarity = (a: {title: string; keywords: string[]}, b: {title: string; keywords: string[]}) => {
	const A = tokens(a.title + ' ' + a.keywords.join(' '));
	const B = tokens(b.title + ' ' + b.keywords.join(' '));
	if (!A.size || !B.size) return 0;
	let inter = 0;
	A.forEach((x) => B.has(x) && inter++);
	return inter / (A.size + B.size - inter);
};

export const closestPast = (t: {title: string; keywords: string[]}, h = loadHistory()) => {
	let best: {entry: HistoryEntry; score: number} | null = null;
	for (const e of h) {
		const s = similarity(t, e);
		if (!best || s > best.score) best = {entry: e, score: s};
	}
	return best;
};
