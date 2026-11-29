/**
 * Replace every calc reference with its computed value:
 *   "calc:key" in a number field  -> the number
 *   "{calc:key}" inside any text  -> the number written for humans
 * Unknown keys are reported so Claude can fix them.
 */
import {formatForCaption} from '../../src/storyboard/format';
import type {CalcTable} from './calc';

export const resolveRefs = <T>(value: T, table: CalcTable, where = ''): {value: T; errors: string[]} => {
	const errors: string[] = [];
	const walk = (v: unknown, path: string): unknown => {
		if (typeof v === 'string') {
			const m = v.match(/^calc:([a-zA-Z][a-zA-Z0-9_]*)$/);
			if (m) {
				if (!table[m[1]]) {
					errors.push(`${path}: unknown calc key "${m[1]}"`);
					return 0;
				}
				return table[m[1]].value;
			}
			return v.replace(/\{calc:([a-zA-Z][a-zA-Z0-9_]*)\}/g, (_all, k: string) => {
				if (!table[k]) {
					errors.push(`${path}: unknown calc key "${k}" in text`);
					return '?';
				}
				return formatForCaption(table[k].value);
			});
		}
		if (Array.isArray(v)) return v.map((x, i) => walk(x, `${path}[${i}]`));
		if (v && typeof v === 'object') {
			const o: Record<string, unknown> = {};
			for (const [k, x] of Object.entries(v)) o[k] = walk(x, path ? `${path}.${k}` : k);
			return o;
		}
		return v;
	};
	return {value: walk(value, where) as T, errors};
};
