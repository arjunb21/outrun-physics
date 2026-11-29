/**
 * Checks a storyboard beyond its schema: pacing, variety, readability,
 * surprise spacing, chapter structure. Every problem is written as a clear
 * instruction, because the list is sent straight back to Claude to fix.
 */
import type {Scene, Storyboard} from './schema';
import {SCENE_TYPES} from './visuals';
import {SCENE_CATALOG} from './catalog';
import {buildTimeline, TRANSITION_SEC, minSceneSecForCaptions} from './timeline';

export type Problem = {where: string; problem: string};

/** Keys of `visual` that make a scene change over time. */
const ANIMATED_KEYS = /End$/;
const SELF_ANIMATED: Scene['type'][] = ['timelineCounter', 'bigNumber', 'chart', 'scaleCompare', 'ending'];

/** Checks that apply to any run of scenes (one chapter or the whole video). */
export const checkScenes = (scenes: Scene[]): Problem[] => {
	const out: Problem[] = [];
	const ids = new Set<string>();
	scenes.forEach((s, i) => {
		if (ids.has(s.id)) out.push({where: s.id, problem: `Duplicate scene id "${s.id}". Every id must be unique.`});
		ids.add(s.id);
		const animated = Object.keys(s.visual).some((k) => ANIMATED_KEYS.test(k)) || SELF_ANIMATED.includes(s.type);
		if (s.durationSec > 7 && (s.captions?.length ?? 0) < 2 && !animated) {
			out.push({
				where: s.id,
				problem: `${s.durationSec}s is too long for a static picture. Either shorten it to 6s or less, add a second caption, or animate it (e.g. an "...End" parameter).`,
			});
		}
		const need = minSceneSecForCaptions(s, TRANSITION_SEC[s.transitionIn], 0.8);
		if (need > 14) {
			out.push({where: s.id, problem: `Its captions need ${need.toFixed(1)}s to read but a scene can be at most 14s. Cut words or move a caption to another scene.`});
		}
		for (const c of s.captions ?? []) {
			const words = c.text.trim().split(/\s+/).length;
			if (words > 14) out.push({where: s.id, problem: `Caption "${c.text}" has ${words} words; keep captions to 12 words or fewer.`});
			if (c.emphasis && !c.text.toLowerCase().includes(c.emphasis.toLowerCase())) {
				out.push({where: s.id, problem: `emphasis "${c.emphasis}" does not appear in caption "${c.text}".`});
			}
		}
		if (i >= 2 && scenes[i - 1].type === s.type && scenes[i - 2].type === s.type) {
			out.push({where: s.id, problem: `Three "${s.type}" scenes in a row. Vary the scene types so the picture keeps changing.`});
		}
	});
	return out;
};

export const checkStoryboard = (sb: Storyboard, targetMinutes: number): Problem[] => {
	const out = checkScenes(sb.scenes);
	const chapters = new Map(sb.meta.chapters.map((c) => [c.index, c]));
	const fps = 30;
	const tl = buildTimeline(sb, fps);
	tl.warnings.forEach((w) => out.push({where: 'timing', problem: w}));

	// Scene types must exist in the engine and in the catalog
	for (const t of SCENE_TYPES) if (!SCENE_CATALOG[t]) out.push({where: 'engine', problem: `Scene type ${t} has no catalog entry.`});

	// Chapters
	let lastChapter = 0;
	for (const s of sb.scenes) {
		if (s.chapter !== 0 && !chapters.has(s.chapter)) out.push({where: s.id, problem: `Chapter ${s.chapter} is not listed in meta.chapters.`});
		if (s.chapter < lastChapter) out.push({where: s.id, problem: `Scenes must be in chapter order; chapter ${s.chapter} comes after chapter ${lastChapter}.`});
		lastChapter = s.chapter;
	}
	for (const ch of sb.meta.chapters) {
		const scenes = sb.scenes.filter((s) => s.chapter === ch.index);
		if (scenes.length < 4) out.push({where: `chapter ${ch.index}`, problem: `Chapter ${ch.index} has only ${scenes.length} scenes; it needs at least 4.`});
		if (scenes[0] && !['titleCard', 'timelineCounter'].includes(scenes[0].type)) {
			out.push({where: scenes[0].id, problem: `Chapter ${ch.index} must open with a titleCard or a timelineCounter.`});
		}
	}

	// Cold open: 8-22 s flash-forward with a reveal
	const cold = sb.scenes.filter((s) => s.chapter === 0);
	const coldSec = cold.reduce((a, s) => a + s.durationSec, 0);
	if (cold.length === 0) out.push({where: 'cold open', problem: 'There is no cold open (chapter 0). Start with a flash-forward to the most dramatic moment.'});
	else {
		if (coldSec > 22) out.push({where: 'cold open', problem: `The cold open lasts ${coldSec}s; keep it to 20s or less.`});
		if (coldSec < 8) out.push({where: 'cold open', problem: `The cold open lasts only ${coldSec}s; make it 12-20s.`});
		if (!cold.some((s) => s.reveal)) out.push({where: 'cold open', problem: 'Mark the most dramatic cold-open scene with reveal: true.'});
	}

	// Surprise spacing in the story
	const reveals = tl.items.filter((it) => it.kind === 'scene' && it.scene.chapter > 0 && it.scene.reveal).map((it) => it.from / fps);
	const storyStart = tl.items.find((it) => it.kind === 'scene' && it.scene.chapter > 0)?.from ?? 0;
	const end = tl.items.find((it) => it.kind === 'endCard')?.from ?? tl.totalFrames;
	const marks = [storyStart / fps, ...reveals, end / fps];
	for (let i = 1; i < marks.length; i++) {
		if (marks[i] - marks[i - 1] > 95) {
			const a = marks[i - 1];
			const near = sb.scenes.find((s) => {
				const it = tl.items.find((x) => x.kind === 'scene' && x.scene.id === s.id);
				return it && it.from / fps > a + 45;
			});
			out.push({
				where: near?.id ?? 'pacing',
				problem: `No surprise for ${Math.round(marks[i] - marks[i - 1])}s (from ${Math.round(a)}s). Add a "wait, what?" moment (reveal: true) at least every 60-90s.`,
			});
		}
	}

	// Length
	const minutes = tl.totalFrames / fps / 60;
	if (minutes < targetMinutes * 0.88) out.push({where: 'length', problem: `The video is ${minutes.toFixed(1)} min; it should be about ${targetMinutes} min. Add scenes.`});
	if (minutes > targetMinutes * 1.12) out.push({where: 'length', problem: `The video is ${minutes.toFixed(1)} min; it should be about ${targetMinutes} min. Remove scenes.`});
	return out;
};
