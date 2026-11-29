/** One-off: rebuild storyboard-draft.json from saved per-chapter answers. npx tsx scripts/recover-draft.ts <runDir> <file,file,...> */
import fs from 'node:fs';
import path from 'node:path';
import {storyboardSchema, sceneSchema} from '../src/storyboard/schema';
import type {IdeaCheckpoint} from '../pipeline/idea/engine';
const [runDir, files] = process.argv.slice(2);
const cp: IdeaCheckpoint = JSON.parse(fs.readFileSync(path.join(runDir, 'idea-checkpoint.json'), 'utf8'));
const scenes = files.split(',').flatMap((f) => JSON.parse(fs.readFileSync(path.join(runDir, 'claude', f), 'utf8')).scenes.map((s: unknown) => sceneSchema.parse(s)));
const s = cp.script;
const seed = Number(path.basename(runDir).replace(/\D/g, '').slice(-6)) || 1;
const sb = storyboardSchema.parse({version: 1, meta: {title: s.title, slug: s.slug, summary: s.summary.slice(0, 1000), thumbnailText: s.thumbnailText.toUpperCase(), palette: {family: s.palette, accentShift: (seed % 31) - 15}, fonts: s.fonts, seed, chapters: s.chapters.map((c) => ({index: c.index, title: c.title, timeLabel: c.timeLabel}))}, scenes});
fs.writeFileSync(path.join(runDir, 'storyboard-draft.json'), JSON.stringify(sb, null, 2));
console.log(`draft: ${sb.scenes.length} scenes, chapters in script: ${s.chapters.length}, chapters in scenes: ${[...new Set(sb.scenes.map((x) => x.chapter))].join(',')}`);
