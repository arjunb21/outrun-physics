/**
 * The one place that talks to Claude. Every idea-engine step calls
 * `askJson()`; which backend answers is a setting:
 *
 *   provider "claude-cli"     (default) Claude Code in headless mode, `claude -p`,
 *                             on your existing Claude plan.
 *   provider "anthropic-api"  The Anthropic API with ANTHROPIC_API_KEY (billed per token).
 *
 * Switch with config/outrun_physics.config.json -> llm.provider, or the
 * environment variable HYPO_LLM_PROVIDER.
 */
import fs from 'node:fs';
import path from 'node:path';
import {z} from 'zod';
import {loadConfig} from '../util/config';
import {log} from '../util/log';
import {askClaudeCli} from './claude-cli';
import {askAnthropicApi} from './anthropic-api';

export type AskOptions<T> = {
	/** Short name used in logs and saved transcripts, e.g. "contest" */
	name: string;
	system: string;
	prompt: string;
	schema: z.ZodType<T>;
	/** Let Claude use web search/fetch (fact-checking). Only the CLI provider supports it today. */
	web?: boolean;
	/** Folders Claude may read files (e.g. images) from. CLI provider only. */
	files?: string[];
	model?: string;
	timeoutMs?: number;
};

export type RawAsk = {
	name: string;
	system: string;
	prompt: string;
	jsonSchema: Record<string, unknown>;
	web: boolean;
	files: string[];
	model: string;
	effort: string;
	timeoutMs: number;
};

export class LlmAuthError extends Error {
	override name = "LlmAuthError";
}

let transcriptDir: string | null = null;
let counter = 0;

/** Save every prompt and answer of this run (useful to see why a topic was picked). */
export const setTranscriptDir = (dir: string) => {
	fs.mkdirSync(dir, {recursive: true});
	transcriptDir = dir;
	// continue numbering after earlier (resumed) runs instead of overwriting them
	counter = Math.max(0, ...fs.readdirSync(dir).map((f) => parseInt(f, 10)).filter(Number.isFinite));
};

const save = (name: string, kind: string, content: string) => {
	if (!transcriptDir) return;
	const n = String(++counter).padStart(2, '0');
	fs.writeFileSync(path.join(transcriptDir, `${n}-${name}.${kind}`), content);
};

const NETWORK = /ENOTFOUND|ECONNRESET|ECONNREFUSED|ETIMEDOUT|EAI_AGAIN|Can't reach|reach the API|network|socket hang up|overloaded|529|503|502|rate.?limit|429/i;

/**
 * Wifi drops and API hiccups should not kill a long run: wait and retry
 * for up to ~25 minutes (30 s, 1, 2, 4, 8, 10 min) before giving up.
 */
const withNetworkRetry = async <T>(name: string, fn: () => Promise<T>): Promise<T> => {
	const waits = [30, 60, 120, 240, 480, 600];
	for (let i = 0; ; i++) {
		try {
			return await fn();
		} catch (e) {
			const msg = (e as Error).message ?? '';
			if (e instanceof LlmAuthError || !NETWORK.test(msg) || i >= waits.length) throw e;
			log.warn(`claude[${name}] network problem (${msg.slice(0, 120)}); retrying in ${waits[i]} s`);
			await new Promise((r) => setTimeout(r, waits[i] * 1000));
		}
	}
};

/** JSON Schema for the model; zod stays the source of truth for validation. */
export const toJsonSchema = (schema: z.ZodType) => {
	// Claude Code validates --json-schema as draft-07, so emit that and drop the $schema key
	const js = z.toJSONSchema(schema, {io: 'input', unrepresentable: 'any', target: 'draft-7'}) as Record<string, unknown>;
	delete js.$schema;
	return js;
};

const formatIssues = (e: z.ZodError) =>
	e.issues
		.slice(0, 40)
		.map((i) => `- ${i.path.join('.') || '(root)'}: ${i.message}`)
		.join('\n');

/**
 * Ask Claude for JSON matching `schema`. If the answer does not validate,
 * the errors are sent back and Claude fixes its own answer (up to 3 times).
 */
export const askJson = async <T>(o: AskOptions<T>): Promise<T> => {
	const cfg = loadConfig();
	const provider = process.env.HYPO_LLM_PROVIDER || cfg.llm.provider;
	const jsonSchema = toJsonSchema(o.schema);
	let prompt = o.prompt;
	for (let attempt = 1; attempt <= 4; attempt++) {
		const raw: RawAsk = {
			name: o.name,
			system: o.system,
			prompt,
			jsonSchema,
			web: Boolean(o.web),
			files: o.files ?? [],
			model: o.model ?? Object.entries(cfg.llm.stepModels ?? {}).find(([k]) => o.name.startsWith(k))?.[1] ?? cfg.llm.model,
			effort: Object.entries(cfg.llm.stepEffort ?? {}).find(([k]) => o.name.startsWith(k))?.[1] ?? cfg.llm.effort,
			timeoutMs: o.timeoutMs ?? cfg.llm.timeoutMinutes * 60_000,
		};
		save(o.name, 'prompt.md', `# system\n\n${o.system}\n\n# prompt\n\n${prompt}`);
		const t0 = Date.now();
		const answer = await withNetworkRetry(o.name, () => (provider === 'anthropic-api' ? askAnthropicApi(raw) : askClaudeCli(raw)));
		log.info(`claude[${o.name}] answered in ${((Date.now() - t0) / 1000).toFixed(0)}s`);
		save(o.name, 'answer.json', JSON.stringify(answer, null, 2));
		const parsed = o.schema.safeParse(answer);
		if (parsed.success) return parsed.data;
		log.warn(`claude[${o.name}] answer failed validation (attempt ${attempt}); asking for a fix`);
		prompt =
			`${o.prompt}\n\n---\nYour previous answer did not match the required schema. Here it is:\n` +
			'```json\n' +
			JSON.stringify(answer).slice(0, 60000) +
			'\n```\n' +
			`Problems:\n${formatIssues(parsed.error)}\n\nReturn the complete corrected answer.`;
	}
	throw new Error(`Claude could not produce a valid "${o.name}" answer after 4 attempts`);
};
