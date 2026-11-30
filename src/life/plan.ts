/**
 * Timing for a LIFE video, driven by the recorded narration:
 *   title card (the question, with the hook read over it)
 *   -> scenes, one beat per narration line (the line's length + a short breath)
 *   -> the comment question -> the channel's end card.
 * Before the narration exists, beat lengths are estimated from the text
 * (about 2.6 words a second), so the composition still works in previews.
 */
import type {LifeBeat, LifeScene, LifeStoryboard} from './schema';
import {END_CARD_SEC} from '../journey/plan';

export const TITLE_MIN_SEC = 4.5;
export const SCENE_IN_SEC = 0.6; // the wipe into a scene, before its first line
export const BREATH_SEC = 0.35; // silence after each line
export const ASK_MIN_SEC = 5;

const words = (s: string) => s.trim().split(/\s+/).length;
export const estimateSec = (text: string) => Math.max(1.2, words(text) / 2.6 + 0.25);

export type Caption = {start: number; end: number; text: string};
export type PlannedBeat = {beat: LifeBeat; start: number; end: number; voiceAt: number; id: string; captions: Caption[]};
export type PlannedScene = {scene: LifeScene; index: number; start: number; end: number; beats: PlannedBeat[]};

/** Narration ids: "hook", "s03b01", "ask" */
export const beatId = (si: number, bi: number) => `s${String(si).padStart(2, '0')}b${String(bi).padStart(2, '0')}`;

/** Split a line into caption chunks: whole sentences, and a long sentence split
 * at a comma (or near its middle), so no caption stops mid-phrase. Each chunk is
 * at most ~78 characters (two lines on screen), timed by its length. */
const MAX_CAP = 78;
const splitLong = (s: string): string[] => {
	if (s.length <= MAX_CAP) return [s];
	const mid = s.length / 2;
	const cuts = [...s.matchAll(/[,;:—–] /g)].map((m) => m.index! + 1);
	let cut = cuts.sort((a, b) => Math.abs(a - mid) - Math.abs(b - mid))[0];
	if (cut === undefined || Math.abs(cut - mid) > s.length * 0.3) {
		const spaces = [...s.matchAll(/ /g)].map((m) => m.index!);
		cut = spaces.sort((a, b) => Math.abs(a - mid) - Math.abs(b - mid))[0] ?? Math.round(mid);
	}
	return [...splitLong(s.slice(0, cut).trim()), ...splitLong(s.slice(cut).trim())];
};
const captionChunks = (text: string, start: number, dur: number): Caption[] => {
	const sentences = text.trim().match(/[^.!?]+[.!?]+["')]*|[^.!?]+$/g) ?? [text];
	const parts = sentences.map((x) => x.trim()).filter(Boolean).flatMap(splitLong);
	const total = parts.reduce((s, p) => s + p.length, 0);
	let t = start;
	return parts.map((p) => {
		const d = (dur * p.length) / total;
		const c = {start: t, end: t + d, text: p};
		t += d;
		return c;
	});
};

export const planLife = (sb: LifeStoryboard) => {
	const L = sb.life;
	const hookDur = L.hookDur ?? estimateSec(L.hook);
	const title = {start: 0, end: Math.max(TITLE_MIN_SEC, 0.5 + hookDur + 0.7), voiceAt: 0.5};
	const narration: {id: string; at: number; text: string}[] = [{id: 'hook', at: title.voiceAt, text: L.hook}];
	const hookCaptions = captionChunks(L.hook, title.voiceAt, hookDur);
	let t = title.end;
	const scenes: PlannedScene[] = L.scenes.map((scene, si) => {
		const start = t;
		t += SCENE_IN_SEC;
		const beats = scene.beats.map((beat, bi) => {
			const d = beat.dur ?? estimateSec(beat.line);
			const id = beatId(si, bi);
			const b: PlannedBeat = {beat, start: t, end: t + d + BREATH_SEC, voiceAt: t, id, captions: captionChunks(beat.line, t, d)};
			narration.push({id, at: t, text: beat.line});
			t = b.end;
			return b;
		});
		return {scene, index: si, start, end: t, beats};
	});
	const askDur = L.askDur ?? estimateSec(L.ask);
	const ask = {start: t, end: t + Math.max(ASK_MIN_SEC, 0.4 + askDur + 1.4), voiceAt: t + 0.4};
	narration.push({id: 'ask', at: ask.voiceAt, text: L.ask});
	const endCardStart = ask.end;
	const totalSec = endCardStart + END_CARD_SEC;
	const chapters = [{t: 0, label: 'The wake-up'}, ...scenes.map((s) => ({t: s.start, label: `${s.scene.clock} · ${s.scene.title}`}))];
	const sceneAt = (x: number) => scenes.find((s) => x >= s.start && x < s.end) ?? null;
	const beatAt = (s: PlannedScene, x: number) => s.beats.find((b) => x >= b.start && x < b.end) ?? (x < s.beats[0].start ? s.beats[0] : s.beats[s.beats.length - 1]);
	const words = [L.hook, ...L.scenes.flatMap((s) => s.beats.map((b) => b.line)), L.ask].join(' ').split(/\s+/).length;
	return {title, hookCaptions, scenes, ask, askCaptions: captionChunks(L.ask, ask.voiceAt, askDur), endCardStart, totalSec, narration, chapters, sceneAt, beatAt, words};
};

export type LifePlan = ReturnType<typeof planLife>;

/** Problems Claude has to fix before a script is accepted. */
export const checkLife = (sb: LifeStoryboard): string[] => {
	const p = planLife(sb);
	const out: string[] = [];
	if (p.words < 650) out.push(`The narration is only ${p.words} words; write 750-950 so the video runs about 6 minutes.`);
	if (p.words > 1100) out.push(`The narration is ${p.words} words; cut it to 750-950.`);
	const ids = new Set<string>();
	sb.life.scenes.forEach((s) => {
		if (ids.has(s.id)) out.push(`Scene id "${s.id}" is used twice.`);
		ids.add(s.id);
	});
	const toMin = (c: string) => {
		const [h, m] = c.replace(/ (AM|PM)$/, '').split(':').map(Number);
		return ((h % 12) + (c.endsWith('PM') ? 12 : 0)) * 60 + m;
	};
	for (let i = 1; i < sb.life.scenes.length; i++) if (toMin(sb.life.scenes[i].clock) < toMin(sb.life.scenes[i - 1].clock)) out.push(`Scene "${sb.life.scenes[i].id}" (${sb.life.scenes[i].clock}) is earlier than the scene before it; the day must move forward.`);
	const lines = sb.life.scenes.flatMap((s) => s.beats);
	const long = lines.filter((b) => b.line.split(/\s+/).length > 42);
	if (long.length) out.push(`${long.length} line(s) are longer than 42 words; split them into separate beats.`);
	return out;
};
