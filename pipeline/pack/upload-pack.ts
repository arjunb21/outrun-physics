/**
 * The ready-to-upload folder: video, thumbnail, upload-info.md (titles,
 * description, chapters, tags, disclosure note), storyboard.json and a
 * short summary of the idea and how it was checked. Nothing is uploaded.
 */
import fs from 'node:fs';
import path from 'node:path';
import type {Storyboard} from '../../src/storyboard/schema';
import {buildTimeline} from '../../src/storyboard/timeline';
import type {UploadMetadata} from '../idea/metadata';

export const ytTime = (sec: number) => {
	const s = Math.floor(sec);
	const h = Math.floor(s / 3600);
	const m = Math.floor((s % 3600) / 60);
	const ss = String(s % 60).padStart(2, '0');
	return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
};

/** YouTube chapters: first at 0:00, at least 3, each at least 10 s long. */
export const chapterLines = (sb: Storyboard) => {
	const fps = 60;
	const tl = buildTimeline(sb, fps);
	const end = tl.totalFrames / fps;
	const rows = tl.chapters.map((c) => ({t: c.startFrame / fps, label: c.index === 0 ? 'Cold open' : `${c.title}${c.timeLabel ? ` (${c.timeLabel})` : ''}`}));
	if (rows.length === 0 || rows[0].t > 0) rows.unshift({t: 0, label: 'Intro'});
	rows[0].t = 0;
	const endCard = tl.items.find((i) => i.kind === 'endCard');
	if (endCard && end - endCard.from / fps >= 10) rows.push({t: endCard.from / fps, label: 'Outro'});
	return mergeChapters(rows, end);
};

/** YouTube ignores chapters shorter than 10 s: merge short ones into a neighbour. */
export const mergeChapters = (rows: {t: number; label: string}[], end: number) => {
	const merged = rows.map((r) => ({...r}));
	if (merged.length) merged[0].t = 0;
	for (let i = 0; i < merged.length; i++) {
		const next = merged[i + 1]?.t ?? end;
		if (next - merged[i].t < 10 && merged.length > 1) {
			if (i === 0) {
				merged[0] = {t: 0, label: merged[1].label};
				merged.splice(1, 1);
			} else merged.splice(i, 1);
			i = -1;
		}
	}
	return merged.map((r) => `${ytTime(r.t)} ${r.label}`);
};

export const DISCLOSURE = `**AI / synthetic content disclosure:** Not required for YouTube's "Altered or synthetic content" setting — this is clearly animated, non-photorealistic content that does not depict real people, real places as if filmed, or real events. The description already says it is an animated hypothetical scenario written with AI assistance. Leave the setting on "No" unless YouTube's policy changes.`;

export const writeUploadPack = (o: {folder: string; sb: Storyboard; meta: UploadMetadata; summary: string}) =>
	writePack({
		folder: o.folder,
		title: o.sb.meta.title,
		storyboard: o.sb,
		chapters: chapterLines(o.sb),
		meta: o.meta,
		summary: o.summary,
		after: 'This is an animated hypothetical scenario. Script and storyboard written with AI assistance; every number is calculated from real scientific data and fact-checked.',
	});

/** Writes upload-info.md, storyboard.json and summary.md for any format. */
export const writePack = (o: {folder: string; title: string; storyboard: unknown; chapters: string[]; meta: UploadMetadata; summary: string; after: string}) => {
	const chapters = o.chapters;
	const description = `${o.meta.description.trim()}\n\nCHAPTERS\n${chapters.join('\n')}\n\n${o.after}`;
	const md = `# Upload info — ${o.title}

## Title options
${o.meta.titles.map((t, i) => `${i + 1}. ${t}`).join('\n')}

## Description (copy everything in the box)
\`\`\`text
${description}
\`\`\`

## Chapter timestamps
\`\`\`text
${chapters.join('\n')}
\`\`\`

## Tags
\`\`\`text
${o.meta.tags.join(', ')}
\`\`\`

## Disclosure
${DISCLOSURE}

## Checklist before publishing
- [ ] Watch the video once in full.
- [ ] Upload \`video.mp4\`, set \`thumbnail.png\` as the custom thumbnail.
- [ ] Paste title, description and tags. Chapters appear automatically from the timestamps.
- [ ] Add an end screen over the last 12 seconds (the end card leaves space for a video box on the left and a subscribe circle on the right).
- [ ] Audience: "No, it's not made for kids" (general science audience) unless you decide otherwise.
`;
	fs.writeFileSync(path.join(o.folder, 'upload-info.md'), md);
	fs.writeFileSync(path.join(o.folder, 'storyboard.json'), JSON.stringify(o.storyboard, null, 2));
	fs.writeFileSync(path.join(o.folder, 'summary.md'), o.summary);
	return {chapters};
};
