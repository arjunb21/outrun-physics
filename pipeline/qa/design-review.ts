/**
 * Design review: Claude looks at the QA frames like a picky motion designer
 * (readability, composition, polish) and may propose concrete fixes as new
 * parameters for specific scenes. Fixes are validated by the storyboard
 * schema before they are applied.
 */
import path from 'node:path';
import {z} from 'zod';
import {askJson} from '../llm';
import {sceneSchema, storyboardSchema, type Storyboard} from '../../src/storyboard/schema';
import {SCENE_CATALOG} from '../../src/storyboard/catalog';
import type {QaReport} from './frames';
import {log} from '../util/log';

const reviewSchema = z.object({
	score: z.number().min(1).max(10).describe('Overall visual quality 1-10'),
	notes: z.array(z.string().max(300)).max(15),
	fixes: z
		.array(
			z.object({
				sceneId: z.string(),
				problem: z.string().max(300),
				scene: z.unknown().describe('The complete replacement scene JSON (same id, same chapter), or null to leave it'),
			}),
		)
		.max(8),
});

export const designReview = async (o: {storyboard: Storyboard; report: QaReport; qaDir: string}) => {
	const frames = o.report.frames.map((f, i) => `${i + 1}. ${path.basename(f.file)} — scene ${f.sceneId} (${f.type})`).join('\n');
	const scenesJson = JSON.stringify(o.storyboard.scenes.filter((s) => o.report.frames.some((f) => f.sceneId === s.id)));
	const autoIssues = o.report.issues.map((i) => `- [${i.severity}] scene ${i.sceneId}: ${i.check}: ${i.detail}`).join('\n') || '(none)';
	const r = await askJson({
		name: 'design-review',
		system: 'You are a senior motion designer reviewing frames of a YouTube documentary made entirely of code-drawn animation. You judge readability, composition, visual polish and whether anything looks cheap, empty, broken or confusing. You are specific and practical.',
		prompt: `Open and look at the contact sheet ${path.join(o.qaDir, 'contact-sheet.png')} and, if needed, the individual frames in ${o.qaDir}:
${frames}

Automatic checks already found:
${autoIssues}

The scenes shown (JSON):
${scenesJson}

Scene types available and what they do:
${Object.entries(SCENE_CATALOG)
	.map(([k, v]) => `- ${k}: ${v.what}`)
	.join('\n')}

Score the overall visual quality 1-10. For anything that looks cheap, broken, unreadable, empty or confusing, give a fix as a complete replacement scene JSON (same id and chapter; you may change visual parameters, captions, camera or even the scene type). Only propose fixes that clearly improve the video.`,
		schema: reviewSchema,
		files: [o.qaDir],
	});
	// Apply validated fixes
	let sb = o.storyboard;
	let applied = 0;
	for (const f of r.fixes) {
		if (!f.scene) continue;
		const parsed = sceneSchema.safeParse(f.scene);
		const idx = sb.scenes.findIndex((s) => s.id === f.sceneId);
		if (!parsed.success || idx < 0 || parsed.data.id !== f.sceneId || parsed.data.chapter !== sb.scenes[idx].chapter) {
			log.warn(`Design fix for ${f.sceneId} ignored (invalid scene JSON)`);
			continue;
		}
		const scenes = [...sb.scenes];
		scenes[idx] = parsed.data;
		const next = storyboardSchema.safeParse({...sb, scenes});
		if (next.success) {
			sb = next.data;
			applied++;
			log.info(`Design fix applied to ${f.sceneId}: ${f.problem}`);
		}
	}
	return {review: r, storyboard: sb, applied};
};
