/**
 * Writes the team's progress to .work.nosync/team/state.json after every step,
 * for the Agent Board Dock app (src/team/state.ts has the format), and keeps a
 * copy in that day's folder.
 */
import fs from 'node:fs';
import path from 'node:path';
import {WORK_DIR} from '../util/paths';
import type {AgentId, AgentStatus, Stage, TeamEvent, TeamState} from '../../src/team/state';

export const TEAM_DIR = path.join(WORK_DIR, 'team');
export const STATE_FILE = path.join(TEAM_DIR, 'state.json');

const now = () => new Date().toISOString();

export const dayDir = (date: string) => {
	const d = path.join(TEAM_DIR, date);
	fs.mkdirSync(d, {recursive: true});
	return d;
};

const fresh = (date: string): TeamState => ({
	version: 1,
	date,
	kind: null,
	stage: 'research',
	idea: null,
	agents: Object.fromEntries((['researcher', 'writer', 'editor', 'judge', 'producer'] as AgentId[]).map((a) => [a, {status: 'idle' as AgentStatus, note: '', since: now()}])) as TeamState['agents'],
	rounds: [],
	events: [],
	usage: {calls: 0, seconds: 0},
	output: null,
	waitingForYou: false,
	updatedAt: now(),
});

/** Today's state: continues the saved one if it is for the same date, else starts fresh. */
export const loadState = (date: string): TeamState => {
	const f = path.join(dayDir(date), 'state.json');
	if (fs.existsSync(f)) return JSON.parse(fs.readFileSync(f, 'utf8')) as TeamState;
	return fresh(date);
};

export class Team {
	s: TeamState;
	constructor(date: string) {
		this.s = loadState(date);
	}
	get dir() {
		return dayDir(this.s.date);
	}
	save() {
		this.s.updatedAt = now();
		this.s.events = this.s.events.slice(-60);
		const json = JSON.stringify(this.s, null, 2);
		fs.mkdirSync(TEAM_DIR, {recursive: true});
		// write-then-rename so the app never reads half a file
		for (const f of [path.join(this.dir, 'state.json'), STATE_FILE]) {
			fs.writeFileSync(f + '.tmp', json);
			fs.renameSync(f + '.tmp', f);
		}
	}
	event(agent: TeamEvent['agent'], kind: TeamEvent['kind'], text: string) {
		this.s.events.push({at: now(), agent, kind, text});
		this.save();
	}
	stage(stage: Stage) {
		this.s.stage = stage;
		this.save();
	}
	agent(a: AgentId, status: AgentStatus, note = '') {
		this.s.agents[a] = {status, note, since: now()};
		this.save();
	}
	/** Run one agent step: marks it working, times it, counts the Claude call(s), marks it done or failed. */
	async step<T>(a: AgentId, note: string, fn: () => Promise<T>, calls = 1): Promise<T> {
		this.agent(a, 'working', note);
		this.event(a, 'start', note);
		const t0 = Date.now();
		try {
			const r = await fn();
			this.s.usage.calls += calls;
			this.s.usage.seconds += Math.round((Date.now() - t0) / 1000);
			this.agent(a, 'done', note);
			return r;
		} catch (e) {
			this.s.usage.seconds += Math.round((Date.now() - t0) / 1000);
			this.agent(a, 'failed', (e as Error).message.slice(0, 140));
			this.event(a, 'error', (e as Error).message.slice(0, 200));
			throw e;
		}
	}
	write(name: string, data: unknown) {
		fs.writeFileSync(path.join(this.dir, name), typeof data === 'string' ? data : JSON.stringify(data, null, 2));
	}
	read<T>(name: string): T | null {
		const f = path.join(this.dir, name);
		return fs.existsSync(f) ? (JSON.parse(fs.readFileSync(f, 'utf8')) as T) : null;
	}
}
