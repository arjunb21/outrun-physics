/**
 * Settings live in config/outrun_physics.config.json. Anything missing there
 * falls back to the defaults below, so the file only needs what you change.
 */
import fs from 'node:fs';
import path from 'node:path';
import {ROOT} from './paths';

export const DEFAULT_CONFIG = {
	/** "journey" (one continuous escalating trip, ~9 min) or "documentary" (chapters of scenes, ~15 min) */
	format: 'rotation' as 'rotation' | 'race' | 'life' | 'character' | 'viewer' | 'journey' | 'documentary',
	/** Daily rotation of series when format is "rotation" (viewer days are skipped while the questions inbox is empty) */
	rotation: ['race', 'character', 'viewer'] as string[],
	journey: {
		/** Target length in seconds (the landmarks are spaced to fit) */
		targetSeconds: 540,
		/** Year shown by the home clock at the start */
		startYear: 2026,
	},
	llm: {
		/** "claude-cli" (Claude Code headless on your plan) or "anthropic-api" */
		provider: 'claude-cli',
		/** Model alias for claude -p ("opus", "sonnet") or a full model id */
		model: 'opus',
		/**
		 * Optional model per step (matched by step-name prefix), e.g.
		 * {"contest": "sonnet", "storyboard": "sonnet"}. Steps: pitch-topic, contest, judge,
		 * research, script, rewrite, critic, factcheck, factfix, storyboard, design-review, metadata.
		 */
		stepModels: {} as Record<string, string>,
		/** Thinking effort for claude -p (low, medium, high, xhigh, max); Claude Code's own default is very high and slow */
		effort: 'high',
		/** Optional effort per step (prefix match), e.g. bulk writing steps can use "medium" */
		stepEffort: {contest: 'medium', 'pitch-topic': 'medium', storyboard: 'medium', metadata: 'low', judge: 'medium'} as Record<string, string>,
		timeoutMinutes: 40,
		claudePath: null as string | null,
		/** Let the fact-checker use web search (part of your Claude plan, no extra cost) */
		webFactCheck: true,
	},
	idea: {
		contestSize: 30,
		/** Critic score a script must reach */
		criticThreshold: 8,
		maxRewrites: 3,
		/** How many topics to try before giving up */
		maxTopics: 3,
		targetMinutes: 15,
		/** Reject topics this similar (0..1) to a past video */
		similarityThreshold: 0.34,
	},
	render: {
		/** Parallel browser processes (each renders ~10 fps on this Mac) */
		workers: 8,
		concurrencyPerWorker: 1,
		crf: 18,
		chunkSeconds: 20,
	},
	audio: {
		targetLufs: -14,
		truePeakDb: -1,
		/**
		 * Music: the race beat, the synth chords under every video, and tracks from
		 * assets/music. Off since 2026-11-30 (I found it goofy); sound effects and
		 * ambience (wind, space, whooshes, booms) stay.
		 */
		music: false,
		/** Loudness of the music bed relative to the ambience (0..1) */
		musicLevel: 0.6,
		sfxLevel: 0.85,
	},
	notify: {
		macos: true,
		openFolder: true,
		/** Set a private ntfy topic name to get phone notifications (https://ntfy.sh) */
		ntfyTopic: '',
		ntfyServer: 'https://ntfy.sh',
	},
	/** Race videos: about 6.5 minutes, tight and packed (the 9-minute version had dead stretches) */
	race: {targetSeconds: 390},
	/** The LIFE series (narrated stickman day): Kokoro voice mix and speed */
	life: {
		/** Kokoro voice mix: fenrir-led for expression (was am_michael*0.6+am_fenrir*0.4 until 2026-12-01) */
		voice: 'am_fenrir*0.7+am_liam*0.3',
		speed: 1.05,
		/** Render the rooms as real 3D sets with Blender when it is installed (2026-12-02: Blender for every video) */
		blender: true,
		/** Light background music that follows each scene's mood (the LIFE series only) */
		music: true,
		/** Music level under the narration (0..1) */
		musicLevel: 0.18,
	},
	/** Vertical Shorts made from each race: 'full' (the whole race in ~50 s) and 'tease' (stops before the finish) */
	shorts: {
		/** Also cut every race video into extra Shorts (off: the plan is one Short and one big video a day; make cut-downs by hand with npm run make-shorts) */
		enabled: false,
		variants: ['full', 'tease'] as ('full' | 'tease' | 'solo')[],
		/** The Shorts agent's own daily race Short (a fresh race made only as a Short) */
		daily: true,
		/** Budget for the daily Short's race: topics tried and critic rewrites (a Short needs less than a 9-minute video) */
		dailyContest: 15,
		dailyTopics: 2,
		dailyRewrites: 1,
		/** How long the Shorts agent waits for a video run still in progress before cutting it down */
		waitForVideoHours: 4,
	},
	schedule: {hour: 3, minute: 0},
	hooks: {
		comfyui: {enabled: false, url: 'http://127.0.0.1:8188'},
		youtubeAnalytics: {enabled: false},
	},
};

export type Config = typeof DEFAULT_CONFIG;

export const CONFIG_FILE = path.join(ROOT, 'config', 'outrun_physics.config.json');
/** Private settings kept off GitHub (the ntfy topic): git ignores *.local.* files */
export const LOCAL_CONFIG_FILE = path.join(ROOT, 'config', 'outrun_physics.config.local.json');

const merge = (a: Record<string, unknown>, b: Record<string, unknown>): Record<string, unknown> => {
	const out: Record<string, unknown> = {...a};
	for (const [k, v] of Object.entries(b ?? {})) {
		out[k] = v && typeof v === 'object' && !Array.isArray(v) && a[k] && typeof a[k] === 'object' ? merge(a[k] as Record<string, unknown>, v as Record<string, unknown>) : v;
	}
	return out;
};

let cached: Config | null = null;
export const loadConfig = (): Config => {
	if (cached) return cached;
	let merged = DEFAULT_CONFIG as unknown as Record<string, unknown>;
	for (const f of [CONFIG_FILE, LOCAL_CONFIG_FILE]) if (fs.existsSync(f)) merged = merge(merged, JSON.parse(fs.readFileSync(f, 'utf8')));
	// In the cloud (GitHub Actions) settings come from the environment instead
	if (process.env.OUTRUN_CONFIG) merged = merge(merged, JSON.parse(process.env.OUTRUN_CONFIG));
	if (process.env.NTFY_TOPIC) merged = merge(merged, {notify: {ntfyTopic: process.env.NTFY_TOPIC}});
	cached = merged as unknown as Config;
	return cached;
};
