/**
 * One-off recovery: build idea-checkpoint.json for a run that was cut off
 * (before checkpoints existed) from its saved Claude answers.
 *   npx tsx scripts/recover-checkpoint.ts <runDir> <research#> <script#> <critic#,critic#,...>
 */
import fs from 'node:fs';
import path from 'node:path';
import {contestSchema, criticSchema, scriptSchema} from '../pipeline/idea/schemas';
import {evaluateResearch, researchSchema} from '../pipeline/idea/calc';
import {saveCheckpoint} from '../pipeline/idea/engine';

const [runDir, rn, sn, cns] = process.argv.slice(2);
const dir = path.join(runDir, 'claude');
const file = (n: string) => path.join(dir, fs.readdirSync(dir).find((f) => f.startsWith(n.padStart(2, '0') + '-') && f.endsWith('.answer.json'))!);
const read = (n: string) => JSON.parse(fs.readFileSync(file(n), 'utf8'));
const r = researchSchema.parse(read(rn));
const {table, errors} = evaluateResearch(r);
if (errors.length) throw new Error(errors.join('; '));
const script = scriptSchema.parse(read(sn));
const critiques = cns.split(',').map((n) => criticSchema.parse(read(n)));
const {ideas} = contestSchema.parse(read('2'));
const norm = (t: string) => t.toLowerCase().replace(/[^a-z0-9]/g, '');
const pitch = ideas.find((i) => norm(i.title) === norm(script.title)) ?? ideas.find((i) => norm(script.title).includes(norm(i.title).slice(0, 20)))!;
if (!pitch) throw new Error('pitch not found');
saveCheckpoint(runDir, {pitch, r, table, script, critiques, score: Math.max(...critiques.map((c) => c.score)), final: true});
console.log(`checkpoint: "${script.title}", ${Object.keys(table).length} numbers, critic ${critiques.map((c) => c.score).join(' -> ')}`);
