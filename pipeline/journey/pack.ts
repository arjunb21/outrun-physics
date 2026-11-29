/** Titles, description and tags for a journey video, plus its chapters. */
import {z} from 'zod';
import {askJson} from '../llm';
import type {JourneyStoryboard} from '../../src/journey/schema';
import {planOf} from '../../src/journey/plan';
import type {UploadMetadata} from '../idea/metadata';
import {mergeChapters} from '../pack/upload-pack';
import {jMetadataSystem} from './prompts';
import BRAND_SETTINGS from '../../src/brand.json';

const jMetaSchema = z.object({
	titles: z.array(z.string().min(10).max(100)).length(3),
	opening: z.string().min(80).max(700).describe('The first paragraph of the description'),
	tags: z.array(z.string().min(2).max(40)).min(10).max(30),
	hashtags: z.array(z.string().regex(/^#[A-Za-z0-9]+$/)).min(2).max(4),
});

export const journeyChapters = (sb: JourneyStoryboard) => {
	const plan = planOf(sb);
	const rows = [{t: 0, label: 'The hook'}, ...plan.chapters.slice(1, -1).map((c) => ({t: c.t, label: c.title})), {t: plan.lastPass + 1, label: 'The end'}];
	return mergeChapters(rows, plan.totalSec);
};

const describe = (sb: JourneyStoryboard, opening: string, hashtags: string[]) => {
	const j = sb.journey;
	return [
		...(sb.askedBy ? [`Today's question was asked by ${sb.askedBy.name}: "${sb.askedBy.question}" Thank you! Ask the next one in the comments, starting with "What if".`] : []),
		...(j.bet ? [`QUICK BET before you watch: ${j.bet.question}\nA) ${j.bet.options[0]}\nB) ${j.bet.options[1]}\nC) ${j.bet.options[2]}\nLock in your guess in the comments. The answer is at the very end.`] : []),
		opening.trim(),
		`The numbers are real: ${j.realNotes.trim()}`,
		`Some of it is not real: ${j.notRealNotes.trim()}`,
		j.closingLine.trim(),
		`${BRAND_SETTINGS.name}: ${BRAND_SETTINGS.line.toLowerCase().replace(/^\w/, (c) => c)} Every Reality Check is real physics. ${BRAND_SETTINGS.catchphrase}\nWhat should we never stop doing next? Tell us in the comments.`,
		hashtags.join(' '),
	].join('\n\n');
};

export const writeJourneyMetadata = async (sb: JourneyStoryboard): Promise<UploadMetadata> => {
	const j = sb.journey;
	const m = await askJson({
		name: 'metadata',
		system: jMetadataSystem,
		prompt: `Video: ${sb.meta.title}
Summary: ${sb.meta.summary}
Landmarks passed: ${j.landmarks.map((l) => l.name).join(' -> ')}
Closing line: ${j.closingLine}

Write:
1. titles: 3 options under 60 characters: the main "What if...?" question plus two other angles (all honest, no clickbait lies).
2. opening: the first paragraph of the description, 2-3 sentences in second person, deadpan and intriguing, describing the trip without spoiling the ending.
3. tags: 15-25 search tags, lowercase, no '#'.
4. hashtags: 2-4 hashtags like #whatif #science.`,
		schema: jMetaSchema,
	});
	return {titles: m.titles, description: describe(sb, m.opening, m.hashtags), tags: m.tags};
};

export const fallbackJourneyMetadata = (sb: JourneyStoryboard): UploadMetadata => ({
	titles: [sb.meta.title, `${sb.meta.title.replace(/\?$/, '')}? Every number is real`, sb.meta.thumbnailText],
	description: describe(sb, sb.meta.summary, ['#whatif', '#science']),
	tags: ['what if', 'hypothetical', 'science', 'space', 'physics', 'scale', 'journey', 'outrun physics', 'thought experiment', 'animation'],
});
