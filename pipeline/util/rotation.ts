/**
 * The daily rotation between series (config "rotation"), e.g. race -> life ->
 * race ... Today's series comes from the DATE (days since 2026-12-02, which is
 * the first entry), so the cloud and the Mac always agree on it without
 * sharing any state. rotation-state.json only keeps a record of what was made.
 * A day whose series can't be made (a viewer day with an empty inbox) moves on
 * to the next series in the list.
 */
import fs from 'node:fs';
import path from 'node:path';
import {ROOT} from './paths';
import {loadConfig} from './config';

export type SeriesName = 'race' | 'life' | 'character' | 'viewer' | 'journey' | 'documentary';
const FILE = path.join(ROOT, 'rotation-state.json');
/** Day 0 of the rotation: this date makes the first series in the list. */
const ANCHOR = Date.UTC(2026, 11, 2);

const read = (): {next: number; history: {date: string; series: string}[]} => (fs.existsSync(FILE) ? JSON.parse(fs.readFileSync(FILE, 'utf8')) : {next: 0, history: []});

/** Days since the anchor for a local date (YYYY-MM-DD, default today). */
export const rotationDay = (date?: string) => {
	const d = date ? new Date(`${date}T12:00:00`) : new Date();
	return Math.round((Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) - ANCHOR) / 86_400_000);
};

/** The series in rotation order, starting from today's. */
export const rotationOrder = (date?: string): SeriesName[] => {
	const list = loadConfig().rotation as SeriesName[];
	const n = list.length;
	const start = ((rotationDay(date) % n) + n) % n;
	return list.map((_, k) => list[(start + k) % n]);
};

export const advanceRotation = (made: SeriesName, date: string) => {
	const list = loadConfig().rotation as SeriesName[];
	const s = read();
	const idx = list.indexOf(made);
	s.next = ((idx >= 0 ? idx : s.next) + 1) % list.length;
	s.history.push({date, series: made});
	fs.writeFileSync(FILE, JSON.stringify(s, null, 2) + '\n');
};
