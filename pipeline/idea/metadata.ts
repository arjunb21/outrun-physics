/** Titles, description and tags for the upload pack, written by Claude from the final plan. */
import {z} from 'zod';
import {askJson} from '../llm';
import type {Storyboard} from '../../src/storyboard/schema';
import {CHANNEL, RULES} from './prompts';

export const metadataSchema = z.object({
	titles: z.array(z.string().min(10).max(100)).length(3),
	description: z.string().min(200).max(4500),
	tags: z.array(z.string().min(2).max(40)).min(10).max(30),
});
export type UploadMetadata = z.infer<typeof metadataSchema>;

export const writeMetadata = (sb: Storyboard, facts: string[]) =>
	askJson({
		name: 'metadata',
		system: `You write YouTube packaging for ${CHANNEL} Honest, curious, never misleading clickbait. ${RULES}`,
		prompt: `Video: ${sb.meta.title}
Summary: ${sb.meta.summary}
Chapters: ${sb.meta.chapters.map((c) => `${c.timeLabel}: ${c.title}`).join(' | ')}
Key real facts used: ${facts.slice(0, 12).join(' | ')}

Write:
1. titles: 3 options under 70 characters each. All are "What if...?" style questions or bold hooks; each a different angle.
2. description: 3 short paragraphs (hook, what the video explores, why the science is real), then a line saying it is an Outrun Physics video ("Outrun Physics: impossible what-ifs, real physics."), then a line inviting viewers to comment their own "what if". Do NOT include chapter timestamps or hashtags blocks (added separately). Plain text, no emojis spam (max 2).
3. tags: 15-25 search tags, lowercase, no '#'.`,
		schema: metadataSchema,
	});

/** Fallback when Claude is unavailable at the end of a run. */
export const fallbackMetadata = (sb: Storyboard): UploadMetadata => ({
	titles: [sb.meta.title, `${sb.meta.title.replace(/\?$/, '')}? Here's what would happen`, `${sb.meta.thumbnailText.toLowerCase().replace(/^\w/, (c) => c.toUpperCase())}: a minute-by-minute timeline`],
	description: `${sb.meta.summary}\n\nEvery number in this video is calculated from real physics and real data.\n\nOutrun Physics: impossible what-ifs, real physics.\nWhat "what if" should we explore next? Tell us in the comments.`,
	tags: ['what if', 'hypothetical', 'science', 'space', 'earth', 'physics', 'documentary', 'outrun physics', 'thought experiment', 'animation'],
});
