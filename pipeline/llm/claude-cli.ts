/**
 * Claude Code in headless mode (`claude -p`), running on the user's own
 * Claude plan. Started the way the second-brain notes recommend:
 *  - a clean environment (only HOME, USER, PATH, TMPDIR, LANG), so no API
 *    key or desktop-app variables leak in and the plan login is used;
 *  - --safe-mode: no hooks, plugins, skills, MCP servers or CLAUDE.md;
 *  - no tools at all (or only web search/fetch for fact-checking);
 *  - no saved session transcript; a neutral working folder; a time limit.
 * For unattended runs a long-lived token from `claude setup-token` can be
 * saved in ~/.config/outrun_physics/claude-token; it is passed as
 * CLAUDE_CODE_OAUTH_TOKEN and never printed.
 */
import {spawn} from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import {WORK_DIR} from '../util/paths';
import {loadConfig} from '../util/config';
import {LlmAuthError, type RawAsk} from './index';

const TOKEN_FILE = path.join(os.homedir(), '.config', 'outrun_physics', 'claude-token');

export const findClaude = () => {
	const cfg = loadConfig();
	const onPath = (process.env.PATH ?? '').split(path.delimiter).filter(Boolean).map((d) => path.join(d, 'claude'));
	const candidates = [process.env.CLAUDE_PATH, cfg.llm.claudePath, path.join(os.homedir(), '.local', 'bin', 'claude'), '/opt/homebrew/bin/claude', '/usr/local/bin/claude', ...onPath].filter(Boolean) as string[];
	const hit = candidates.find((c) => fs.existsSync(c));
	if (!hit) throw new Error('Could not find the `claude` command. Set llm.claudePath in config/outrun_physics.config.json.');
	return hit;
};

const cleanEnv = () => {
	const env: Record<string, string> = {
		HOME: os.homedir(),
		USER: os.userInfo().username,
		PATH: [path.dirname(process.execPath), path.join(os.homedir(), '.local', 'bin'), '/opt/homebrew/bin', '/usr/local/bin', '/usr/bin', '/bin'].join(':'),
		TMPDIR: os.tmpdir(),
		LANG: process.env.LANG || 'en_US.UTF-8',
	};
	// In the cloud the token comes from a GitHub secret
	if (process.env.CLAUDE_CODE_OAUTH_TOKEN) env.CLAUDE_CODE_OAUTH_TOKEN = process.env.CLAUDE_CODE_OAUTH_TOKEN;
	else if (fs.existsSync(TOKEN_FILE)) {
		const token = fs.readFileSync(TOKEN_FILE, 'utf8').trim();
		if (token) env.CLAUDE_CODE_OAUTH_TOKEN = token;
	}
	return env;
};

const AUTH_HINTS = /authenticat|log ?in|login|oauth|credential|setup-token|unauthori[sz]ed/i;

export const askClaudeCli = (o: RawAsk): Promise<unknown> =>
	new Promise((resolve, reject) => {
		const cwd = path.join(WORK_DIR, 'claude-sandbox');
		fs.mkdirSync(cwd, {recursive: true});
		const args = [
			'-p',
			'--safe-mode',
			'--no-session-persistence',
			'--output-format',
			'json',
			'--json-schema',
			JSON.stringify(o.jsonSchema),
			'--model',
			o.model,
			'--effort',
			o.effort,
			'--system-prompt',
			o.system,
			'--disallowedTools',
			'mcp__*',
		];
		const tools = [...(o.web ? ['WebSearch', 'WebFetch'] : []), ...(o.files.length ? ['Read'] : [])];
		if (tools.length) {
			args.push('--tools', tools.join(','), '--allowedTools', ...tools, '--max-turns', '40');
			for (const d of o.files) args.push('--add-dir', d);
		} else {
			args.push('--tools', '');
		}
		const child = spawn(findClaude(), args, {cwd, env: cleanEnv(), stdio: ['pipe', 'pipe', 'pipe']});
		let out = '';
		let err = '';
		const timer = setTimeout(() => {
			child.kill('SIGTERM');
			reject(new Error(`claude -p timed out after ${Math.round(o.timeoutMs / 60000)} min (${o.name})`));
		}, o.timeoutMs);
		child.stdout.on('data', (d) => (out += d.toString()));
		child.stderr.on('data', (d) => (err += d.toString()));
		child.on('error', (e) => {
			clearTimeout(timer);
			reject(e);
		});
		child.on('close', () => {
			clearTimeout(timer);
			let res: Record<string, unknown>;
			try {
				res = JSON.parse(out);
			} catch {
				const msg = (out + err).trim().slice(0, 600);
				return reject(AUTH_HINTS.test(msg) ? new LlmAuthError(msg) : new Error(`claude -p returned no JSON: ${msg}`));
			}
			if (res.is_error) {
				const msg = String(res.result ?? res.subtype ?? 'unknown error');
				return reject(AUTH_HINTS.test(msg) ? new LlmAuthError(msg) : new Error(`claude -p error (${o.name}): ${msg.slice(0, 600)}`));
			}
			if (res.structured_output !== undefined && res.structured_output !== null) return resolve(res.structured_output);
			// Fall back to JSON inside the text answer
			const text = String(res.result ?? '');
			const m = text.match(/\{[\s\S]*\}|\[[\s\S]*\]/);
			if (m) {
				try {
					return resolve(JSON.parse(m[0]));
				} catch {
					/* fall through */
				}
			}
			reject(new Error(`claude -p gave no structured output (${o.name}): ${text.slice(0, 400)}`));
		});
		child.stdin.write(o.prompt);
		child.stdin.end();
	});

/** Quick check used before a run: is the CLI logged in? */
export const claudeCliReady = async (): Promise<{ok: boolean; message: string}> => {
	try {
		const r = (await askClaudeCli({
			name: 'ping',
			system: 'Reply with JSON only.',
			prompt: 'Return {"ok": true}.',
			jsonSchema: {type: 'object', properties: {ok: {type: 'boolean'}}, required: ['ok']},
			web: false,
			files: [],
			effort: 'low',
			model: loadConfig().llm.model,
			timeoutMs: 120_000,
		})) as {ok?: boolean};
		return {ok: r?.ok === true, message: 'ok'};
	} catch (e) {
		return {ok: false, message: (e as Error).message};
	}
};
