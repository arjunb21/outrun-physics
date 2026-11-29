/**
 * Optional backend: the Anthropic API via the official SDK. Not used by
 * default (the default is `claude -p` on your Claude plan). To switch, set
 * llm.provider to "anthropic-api" and provide ANTHROPIC_API_KEY (this is
 * billed per token by Anthropic).
 *
 * Uses structured outputs (output_config.format with a JSON schema) and the
 * server-side refusal fallback (falls back to Claude Opus 4.8 if a request
 * is declined). If the API rejects the schema, it retries asking for plain
 * JSON; the result is validated with zod by the caller either way.
 */
import fs from 'node:fs';
import path from 'node:path';
import Anthropic from '@anthropic-ai/sdk';
import type {RawAsk} from './index';
import {LlmAuthError} from './index';

const MODEL_IDS: Record<string, string> = {
	opus: 'claude-opus-5-5',
	sonnet: 'claude-sonnet-5-5',
	haiku: 'claude-haiku-5-5',
	fable: 'claude-fable-5-2',
};

const extractJson = (text: string): unknown => {
	const m = text.match(/\{[\s\S]*\}|\[[\s\S]*\]/);
	if (!m) throw new Error('no JSON in answer');
	return JSON.parse(m[0]);
};

export const askAnthropicApi = async (o: RawAsk): Promise<unknown> => {
	// Images for the design review are attached directly (the API has no file tools)
	const images = o.files.flatMap((d) => (fs.existsSync(d) && fs.statSync(d).isDirectory() ? fs.readdirSync(d).filter((f) => f === 'contact-sheet.png').map((f) => path.join(d, f)) : []));
	const client = new Anthropic({timeout: o.timeoutMs});
	const model = MODEL_IDS[o.model] ?? o.model;
	const base = {
		model,
		max_tokens: 64000,
		system: o.system,
		betas: ['server-side-fallback-2026-07-01'],
		fallbacks: [{model: 'claude-opus-4-8'}],
	};
	const run = async (withSchema: boolean) => {
		const stream = client.beta.messages.stream({
			...base,
			messages: [
				{
					role: 'user',
					content: [
						...images.map((f) => ({type: 'image' as const, source: {type: 'base64' as const, media_type: 'image/png' as const, data: fs.readFileSync(f).toString('base64')}})),
						{type: 'text' as const, text: withSchema ? o.prompt : `${o.prompt}\n\nReply with only a JSON value matching this JSON Schema:\n${JSON.stringify(o.jsonSchema)}`},
					],
				},
			],
			output_config: withSchema
				? {effort: o.effort, format: {type: 'json_schema', schema: o.jsonSchema}}
				: {effort: o.effort},
		} as unknown as Parameters<typeof client.beta.messages.stream>[0]);
		const msg = await stream.finalMessage();
		if (msg.stop_reason === 'refusal') throw new Error(`Claude declined the "${o.name}" request`);
		const text = msg.content.map((b) => (b.type === 'text' ? b.text : '')).join('');
		return extractJson(text);
	};
	try {
		return await run(true);
	} catch (e) {
		if (e instanceof Anthropic.AuthenticationError) throw new LlmAuthError('Anthropic API key missing or invalid (ANTHROPIC_API_KEY).');
		if (e instanceof Anthropic.BadRequestError) return run(false);
		throw e;
	}
};
