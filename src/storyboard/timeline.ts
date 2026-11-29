/**
 * Turns a storyboard into exact frame timings. Used by the Remotion engine,
 * the audio mixer, the QA step and the upload pack, so picture, sound and
 * chapter timestamps always agree.
 */
import type {Caption, Scene, Storyboard, Transition} from './schema';

export const STING_SEC = 4.5;
export const END_CARD_SEC = 12;

/** Length of each transition in seconds (overlap between two scenes). */
export const TRANSITION_SEC: Record<Transition, number> = {
	cut: 0,
	fade: 0.7,
	dipToBlack: 1.0,
	flash: 0.5,
	zoomThrough: 0.8,
	slide: 0.8,
	wipe: 0.9,
	glitch: 0.45,
	rewind: 1.4,
};

/** How long a caption needs to be on screen to be read comfortably. */
export const readingSec = (text: string, style: Caption['style'] = 'line') => {
	const words = text.trim().split(/\s+/).filter(Boolean).length;
	const base = style === 'headline' ? 1.0 : 0.8;
	return Math.max(2.0, base + words / 3.0);
};

/** Pause between two captions (fade out + fade in). */
export const CAPTION_GAP_SEC = 0.35;
export const CAPTION_LEAD_SEC = 0.3;
export const CAPTION_TAIL_SEC = 0.25;

export type TimedCaption = Caption & {
	/** Frames relative to the start of the scene */
	startFrame: number;
	endFrame: number;
};

export type TimelineScene = {
	kind: 'scene';
	scene: Scene;
	from: number;
	durationInFrames: number;
	transitionIn: Transition;
	transitionInFrames: number;
	captions: TimedCaption[];
	/** Scene index among storyboard scenes */
	index: number;
};

export type TimelineSpecial = {
	kind: 'sting' | 'endCard';
	from: number;
	durationInFrames: number;
	transitionIn: Transition;
	transitionInFrames: number;
	index: number;
};

export type TimelineItem = TimelineScene | TimelineSpecial;

export type TimelineChapter = {
	index: number;
	title: string;
	timeLabel: string;
	startFrame: number;
};

export type Timeline = {
	fps: number;
	items: TimelineItem[];
	totalFrames: number;
	chapters: TimelineChapter[];
	/** Problems found while timing, e.g. captions that do not fit */
	warnings: string[];
};

/** Minimum scene length that fits its captions comfortably. */
export const minSceneSecForCaptions = (
	scene: Pick<Scene, 'captions'>,
	transInSec: number,
	transOutSec: number,
) => {
	const caps = scene.captions ?? [];
	if (caps.length === 0) return 0;
	const read = caps.reduce((s, c) => s + readingSec(c.text, c.style), 0);
	return (
		transInSec +
		CAPTION_LEAD_SEC +
		read +
		CAPTION_GAP_SEC * (caps.length - 1) +
		CAPTION_TAIL_SEC +
		transOutSec
	);
};

const timeCaptions = (
	captions: Caption[],
	durationFrames: number,
	transInFrames: number,
	transOutFrames: number,
	fps: number,
): TimedCaption[] => {
	if (captions.length === 0) return [];
	const lead = transInFrames + Math.round(CAPTION_LEAD_SEC * fps);
	const tail = transOutFrames + Math.round(CAPTION_TAIL_SEC * fps);
	const gap = Math.round(CAPTION_GAP_SEC * fps);
	const avail = Math.max(1, durationFrames - lead - tail - gap * (captions.length - 1));
	const needs = captions.map((c) => readingSec(c.text, c.style));
	const total = needs.reduce((a, b) => a + b, 0);
	let cursor = lead;
	return captions.map((c, i) => {
		const len = Math.max(1, Math.round((needs[i] / total) * avail));
		const startFrame = cursor;
		const endFrame = i === captions.length - 1 ? durationFrames - tail : cursor + len;
		cursor = endFrame + gap;
		return {...c, startFrame, endFrame};
	});
};

export const buildTimeline = (sb: Storyboard, fps: number): Timeline => {
	const warnings: string[] = [];
	const items: TimelineItem[] = [];
	const f = (sec: number) => Math.round(sec * fps);

	const coldOpen = sb.scenes.filter((s) => s.chapter === 0);
	const story = sb.scenes.filter((s) => s.chapter !== 0);

	type Entry =
		| {kind: 'scene'; scene: Scene; index: number}
		| {kind: 'sting' | 'endCard'};
	const order: Entry[] = [];
	coldOpen.forEach((scene) => order.push({kind: 'scene', scene, index: sb.scenes.indexOf(scene)}));
	order.push({kind: 'sting'});
	story.forEach((scene) => order.push({kind: 'scene', scene, index: sb.scenes.indexOf(scene)}));
	order.push({kind: 'endCard'});

	const transOf = (e: Entry, i: number): Transition => {
		if (i === 0) return 'cut';
		if (e.kind === 'sting') return coldOpen.length > 0 ? 'rewind' : 'cut';
		if (e.kind === 'endCard') return 'dipToBlack';
		// The first story scene comes out of the sting
		if (order[i - 1].kind === 'sting') return 'dipToBlack';
		return e.kind === 'scene' ? e.scene.transitionIn : 'cut';
	};

	let cursor = 0;
	order.forEach((e, i) => {
		const tIn = transOf(e, i);
		const tInFrames = f(TRANSITION_SEC[tIn]);
		const next = order[i + 1];
		const tOut = next ? transOf(next, i + 1) : 'cut';
		const tOutFrames = f(TRANSITION_SEC[tOut]);
		const from = Math.max(0, cursor - tInFrames);

		if (e.kind === 'scene') {
			let durSec = e.scene.durationSec;
			const need = minSceneSecForCaptions(e.scene, TRANSITION_SEC[tIn], TRANSITION_SEC[tOut]);
			if (need > durSec) {
				if (need <= 14) {
					durSec = need;
				} else {
					warnings.push(
						`Scene ${e.scene.id}: captions need ${need.toFixed(1)}s but scenes can be at most 14s. Shorten or split the captions.`,
					);
					durSec = 14;
				}
			}
			// A scene must be longer than its two transitions together
			const minFrames = tInFrames + tOutFrames + f(1.2);
			const durationInFrames = Math.max(f(durSec), minFrames);
			items.push({
				kind: 'scene',
				scene: e.scene,
				index: e.index,
				from,
				durationInFrames,
				transitionIn: tIn,
				transitionInFrames: tInFrames,
				captions: timeCaptions(e.scene.captions ?? [], durationInFrames, tInFrames, tOutFrames, fps),
			});
			cursor = from + durationInFrames;
		} else {
			const durationInFrames = f(e.kind === 'sting' ? STING_SEC : END_CARD_SEC);
			items.push({
				kind: e.kind,
				index: -1,
				from,
				durationInFrames,
				transitionIn: tIn,
				transitionInFrames: tInFrames,
			});
			cursor = from + durationInFrames;
		}
	});

	const chapters: TimelineChapter[] = [];
	const firstScene = items.find((it) => it.kind === 'scene');
	if (coldOpen.length > 0 && firstScene) {
		chapters.push({index: 0, title: 'Cold open', timeLabel: '', startFrame: 0});
	}
	for (const ch of sb.meta.chapters) {
		const it = items.find((x) => x.kind === 'scene' && x.scene.chapter === ch.index);
		if (it) chapters.push({index: ch.index, title: ch.title, timeLabel: ch.timeLabel, startFrame: it.from});
	}

	return {fps, items, totalFrames: cursor, chapters, warnings};
};

/** Find the timeline item playing at an absolute frame. */
export const itemAt = (tl: Timeline, frame: number): TimelineItem | undefined => {
	let found: TimelineItem | undefined;
	for (const it of tl.items) {
		if (frame >= it.from && frame < it.from + it.durationInFrames) found = it;
	}
	return found;
};
