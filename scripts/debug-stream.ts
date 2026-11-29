/** Debug: run one saved prompt through claude -p with stream-json to watch what happens. */
import {spawn} from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import {toJsonSchema} from '../pipeline/llm';
import {contestSchema} from '../pipeline/idea/schemas';
import {findClaude} from '../pipeline/llm/claude-cli';
const promptFile = process.argv[2];
const model = process.argv[3] ?? 'opus';
const txt = fs.readFileSync(promptFile, 'utf8');
const system = txt.split('# prompt')[0].replace('# system', '').trim();
const prompt = txt.split('# prompt')[1].trim();
const t0 = Date.now();
const child = spawn(findClaude(), ['-p', '--safe-mode', '--no-session-persistence', '--output-format', 'stream-json', '--verbose', '--json-schema', JSON.stringify(toJsonSchema(contestSchema)), '--model', model, '--effort', process.argv[4] ?? 'medium', '--system-prompt', system, '--tools', ''], {cwd: os.tmpdir(), env: {HOME: os.homedir(), USER: os.userInfo().username, PATH: process.env.PATH!, TMPDIR: os.tmpdir(), LANG: 'en_US.UTF-8'}});
child.stdout.on('data', (d) => {
	for (const line of d.toString().split('\n').filter(Boolean)) {
		try {
			const j = JSON.parse(line);
			const t = ((Date.now() - t0) / 1000).toFixed(0);
			if (j.type === 'assistant') console.log(t + 's assistant', JSON.stringify(j.message?.content?.map((c: {type: string; name?: string}) => c.type + (c.name ? ':' + c.name : ''))), 'usage', JSON.stringify(j.message?.usage?.output_tokens));
			else if (j.type === 'result') console.log(t + 's RESULT', j.subtype, j.is_error, String(j.result).slice(0, 200), 'turns', j.num_turns, 'has structured', j.structured_output ? 'yes' : 'no');
			else console.log(t + 's', j.type, j.subtype ?? '');
		} catch {
			/* partial line */
		}
	}
});
child.stderr.on('data', (d) => console.log('ERR', d.toString().slice(0, 300)));
child.stdin.end(prompt);
