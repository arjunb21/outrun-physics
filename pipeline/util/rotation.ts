/**
 * The daily rotation between series (config "rotation"): race -> character
 * -> viewer -> race ... The position is kept in rotation-state.json and only
 * moves on after a video is finished.
 */
import fs from 'node:fs';
import path from 'node:path';
import {ROOT} from './paths';
import {loadConfig} from './config';

export type SeriesName = 'race' | 'character' | 'viewer' | 'journey' | 'documentary';
const FILE = path.join(ROOT, 'rotation-state.json');

const read = (): {next: number; history: {date: string; series: string}[]} => (fs.existsSync(FILE) ? JSON.parse(fs.readFileSync(FILE, 'utf8')) : {next: 0, history: []});

/** The series in rotation order, starting from today's. */
export const rotationOrder = (): SeriesName[] => {
	const list = loadConfig().rotation as SeriesName[];
	const {next} = read();
	return list.map((_, k) => list[(next + k) % list.length]);
};

export const advanceRotation = (made: SeriesName, date: string) => {
	const list = loadConfig().rotation as SeriesName[];
	const s = read();
	const idx = list.indexOf(made);
	s.next = ((idx >= 0 ? idx : s.next) + 1) % list.length;
	s.history.push({date, series: made});
	fs.writeFileSync(FILE, JSON.stringify(s, null, 2) + '\n');
};
