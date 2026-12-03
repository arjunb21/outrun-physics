/**
 * What the agent team is doing right now, as one JSON file the Dock app reads:
 *   <project>/.work.nosync/team/state.json   (always the current run)
 *   <project>/.work.nosync/team/<date>/      (that day's research, scripts, scores, video)
 * The team writes it after every step (pipeline/team/state.ts); the app only
 * reads it, and writes requests to <date>/requests.json (watch / changes / approve).
 */
export type AgentId = 'researcher' | 'writer' | 'editor' | 'judge' | 'producer';
export type AgentStatus = 'idle' | 'working' | 'done' | 'failed' | 'waiting';

/** The squares on the board, in order. Ladders jump forward, snakes slide back. */
export const STAGES = ['research', 'write', 'edit', 'judge', 'voice', 'blender', 'render', 'check', 'your-ok', 'done'] as const;
export type Stage = (typeof STAGES)[number];

export type TeamEvent = {
	at: string; // ISO time
	agent: AgentId | 'you' | 'team';
	kind: 'start' | 'finish' | 'ladder' | 'snake' | 'note' | 'error' | 'ask' | 'change';
	text: string;
};

export type TeamState = {
	version: 1;
	date: string; // YYYY-MM-DD
	kind: 'pov' | 'explainer' | null;
	stage: Stage;
	/** Short headline of today's idea, once picked */
	idea: string | null;
	agents: Record<AgentId, {status: AgentStatus; note: string; since: string}>;
	/** One entry per judged script: round 1, 2, 3 */
	rounds: {round: number; score: number; verdict: 'pass' | 'rewrite' | 'drop'; why: string}[];
	events: TeamEvent[];
	/** Claude time spent today (seconds) and number of calls */
	usage: {calls: number; seconds: number};
	/** The finished Short, when there is one */
	output: {video: string; folder: string; info: string} | null;
	/** true while the team waits for you to watch and decide */
	waitingForYou: boolean;
	updatedAt: string;
};
