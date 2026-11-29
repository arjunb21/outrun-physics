/**
 * "Do the maths in code, not by guessing." Claude supplies named inputs
 * (real constants, with sources) and formulas; this file evaluates every
 * formula with mathjs in dependency order. Only the values computed here
 * ever reach the screen.
 */
import {create, all} from 'mathjs';
import {z} from 'zod';
import {formatForCaption} from '../../src/storyboard/format';

const math = create(all, {number: 'number'});
// Keep the real evaluator, then switch off the functions a formula could
// use to define new things or evaluate strings.
const evaluate = math.evaluate.bind(math);
math.import(
	{
		import: () => {
			throw new Error('disabled');
		},
		createUnit: () => {
			throw new Error('disabled');
		},
		evaluate: () => {
			throw new Error('disabled');
		},
		parse: () => {
			throw new Error('disabled');
		},
	},
	{override: true},
);

const key = z.string().regex(/^[a-zA-Z][a-zA-Z0-9_]*$/, 'keys are letters, digits and _');

export const researchSchema = z.object({
	inputs: z
		.array(
			z.object({
				key,
				value: z.number(),
				unit: z.string().max(40),
				description: z.string().max(200),
				source: z.string().max(200).describe('Where this value comes from (agency, textbook constant, measurement)'),
			}),
		)
		.min(3)
		.max(60),
	calcs: z
		.array(
			z.object({
				key,
				expr: z.string().max(400).describe('mathjs expression using input keys and earlier calc keys, plain numbers only (no units inside the expression)'),
				unit: z.string().max(40),
				description: z.string().max(200),
			}),
		)
		.min(3)
		.max(80),
	facts: z
		.array(z.object({fact: z.string().max(300), source: z.string().max(200)}))
		.max(40)
		.default([]),
});

export type Research = z.infer<typeof researchSchema>;

export type CalcTable = Record<string, {value: number; unit: string; description: string; kind: 'input' | 'calc'; expr?: string}>;

export const evaluateResearch = (r: Research): {table: CalcTable; errors: string[]} => {
	const table: CalcTable = {};
	const errors: string[] = [];
	const scope: Record<string, number> = {};
	for (const i of r.inputs) {
		if (scope[i.key] !== undefined) errors.push(`Duplicate key "${i.key}".`);
		scope[i.key] = i.value;
		table[i.key] = {value: i.value, unit: i.unit, description: i.description, kind: 'input'};
	}
	// Evaluate in dependency order: repeat passes until nothing new resolves
	const pending = new Map(r.calcs.map((c) => [c.key, c]));
	let progress = true;
	while (pending.size && progress) {
		progress = false;
		for (const [k, c] of pending) {
			try {
				const v = evaluate(c.expr, {...scope});
				const n = typeof v === 'number' ? v : Number(v);
				if (!Number.isFinite(n)) throw new Error(`result is ${String(v)}`);
				scope[k] = n;
				table[k] = {value: n, unit: c.unit, description: c.description, kind: 'calc', expr: c.expr};
				pending.delete(k);
				progress = true;
			} catch (e) {
				const msg = (e as Error).message;
				if (!/Undefined symbol/.test(msg)) {
					errors.push(`calc "${k}" (${c.expr}): ${msg}`);
					pending.delete(k);
				}
			}
		}
	}
	for (const [k, c] of pending) errors.push(`calc "${k}" (${c.expr}) uses an unknown name. Every name must be an input key or another calc key.`);
	return {table, errors};
};

/** The calc table as text for prompts, showing how each value reads on screen. */
export const describeTable = (t: CalcTable) =>
	Object.entries(t)
		.map(([k, v]) => `- ${k} = ${v.value} ${v.unit}  (on screen: "${formatForCaption(v.value)}")  — ${v.description}${v.expr ? `  [= ${v.expr}]` : ''}`)
		.join('\n');
