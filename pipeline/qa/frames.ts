/**
 * Automatic frame QA before the long render:
 *  - picks ~12 moments spread across the video (65% into a scene, when its
 *    captions are on screen);
 *  - renders each twice: normally (with a DOM text audit) and with all text
 *    hidden (to measure the real background behind the text);
 *  - checks: text cut off at the frame edge, text overflowing its box, text
 *    overlapping other text, contrast against the background, captions too
 *    small, empty/black/broken frames;
 *  - writes a contact sheet for a human-style design review.
 */
import fs from 'node:fs';
import path from 'node:path';
import type {Storyboard} from '../../src/storyboard/schema';
import {buildTimeline, type TimelineScene} from '../../src/storyboard/timeline';
import {contrastRatio, hexToRgb, luminance} from '../../src/storyboard/palette';
import {stills} from '../render/remotion';
import {contactSheet, readPng, regionStats} from './image';

export type AuditText = {kind: string; color: string; text: string; x: number; y: number; w: number; h: number; fontSize: number; opacity: number; overflowX: boolean; overflowY: boolean};
export type QaIssue = {frame: number; sceneId: string; check: string; detail: string; severity: 'error' | 'warning'};
export type QaReport = {frames: {frame: number; sceneId: string; file: string; type: string}[]; issues: QaIssue[]; sheet: string};

const parseColor = (c: string): [number, number, number] => {
	if (c.startsWith('#')) return hexToRgb(c);
	const m = c.match(/rgba?\(([^)]+)\)/);
	if (m) {
		const [r, g, b] = m[1].split(',').map((x) => Number(x.trim()) / 255);
		return [r, g, b];
	}
	return [1, 1, 1];
};

/** Choose ~n frames spread over the story (not on transitions). */
export const pickQaFrames = (sb: Storyboard, fps: number, n = 12) => {
	const tl = buildTimeline(sb, fps);
	const scenes = tl.items.filter((i): i is TimelineScene => i.kind === 'scene');
	const picks: {frame: number; sceneId: string; type: string}[] = [];
	const step = scenes.length / n;
	for (let k = 0; k < n && k * step < scenes.length; k++) {
		// prefer a scene with captions near the even spot
		const base = Math.floor(k * step);
		const cand = [base, base + 1, base - 1].map((i) => scenes[i]).filter(Boolean);
		const it = cand.find((c) => c.captions.length > 0) ?? cand[0];
		const cap = it.captions[it.captions.length - 1];
		const frame = cap ? it.from + Math.round((cap.startFrame + cap.endFrame) / 2) : it.from + Math.round(it.durationInFrames * 0.65);
		if (!picks.some((p) => p.sceneId === it.scene.id)) picks.push({frame, sceneId: it.scene.id, type: it.scene.type});
	}
	const sting = tl.items.find((i) => i.kind === 'sting')!;
	picks.push({frame: sting.from + Math.round(sting.durationInFrames * 0.7), sceneId: 'sting', type: 'sting'});
	return picks;
};

const intersect = (a: AuditText, b: AuditText) => {
	const x = Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x));
	const y = Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
	return x * y;
};

export const runFrameQa = async (o: {
	storyboard: Storyboard | null;
	outDir: string;
	fps?: number;
	frames?: {frame: number; sceneId: string; type: string}[];
	/** Another composition to check (e.g. the journey format); needs explicit frames */
	composition?: {id: string; props: Record<string, unknown>};
}): Promise<QaReport> => {
	const fps = o.fps ?? 60;
	fs.mkdirSync(o.outDir, {recursive: true});
	const picks = o.frames ?? pickQaFrames(o.storyboard!, fps);
	const compositionId = o.composition?.id ?? 'OutrunPhysicsVideo';
	const audits = new Map<number, AuditText[]>();
	const base = o.composition ? {...o.composition.props, audioSrc: null, fps} : {storyboard: o.storyboard, audioSrc: null, fps};
	const onBrowserLog = (l: {text: string}) => {
		if (!l.text.startsWith('HYPO_AUDIT ')) return;
		const j = JSON.parse(l.text.slice('HYPO_AUDIT '.length));
		audits.set(j.frame, j.texts);
	};
	const shown = await stills({compositionId, inputProps: {...base, hideText: false, audit: true}, frames: picks.map((p) => p.frame), outDir: o.outDir, prefix: 'qa', onBrowserLog});
	const bare = await stills({compositionId, inputProps: {...base, hideText: true, audit: false}, frames: picks.map((p) => p.frame), outDir: path.join(o.outDir, 'notext'), prefix: 'bg'});
	const issues: QaIssue[] = [];
	picks.forEach((p, i) => {
		const img = readPng(shown.files[i]);
		const bg = readPng(bare.files[i]);
		const W = img.width;
		const H = img.height;
		const all = regionStats(img, 0, 0, W, H);
		if (all.mean < 0.002 && all.sd < 0.002) issues.push({frame: p.frame, sceneId: p.sceneId, check: 'empty', detail: 'Frame is black/empty', severity: 'error'});
		else if (all.sd < 0.0015) issues.push({frame: p.frame, sceneId: p.sceneId, check: 'flat', detail: 'Frame has almost no detail', severity: 'warning'});
		const texts = (audits.get(p.frame) ?? []).filter((t) => t.opacity > 0.5);
		if (!audits.has(p.frame)) issues.push({frame: p.frame, sceneId: p.sceneId, check: 'audit', detail: 'No text audit received for this frame', severity: 'warning'});
		const margin = 24;
		for (const t of texts) {
			if (t.x < -2 || t.y < -2 || t.x + t.w > W + 2 || t.y + t.h > H + 2) issues.push({frame: p.frame, sceneId: p.sceneId, check: 'cutoff', detail: `"${t.text}" (${t.kind}) runs off the frame`, severity: 'error'});
			else if (t.x < margin || t.y < margin || t.x + t.w > W - margin || t.y + t.h > H - margin) issues.push({frame: p.frame, sceneId: p.sceneId, check: 'edge', detail: `"${t.text}" (${t.kind}) is very close to the frame edge`, severity: 'warning'});
			if (t.overflowX || t.overflowY) issues.push({frame: p.frame, sceneId: p.sceneId, check: 'overflow', detail: `"${t.text}" overflows its box`, severity: 'error'});
			if (t.kind.startsWith('caption') && t.fontSize < 34) issues.push({frame: p.frame, sceneId: p.sceneId, check: 'small', detail: `Caption font ${t.fontSize}px is too small`, severity: 'warning'});
			// Contrast: text colour against the brighter parts of the real background
			const st = regionStats(bg, t.x, t.y, t.w, t.h);
			const lt = luminance(parseColor(t.color));
			const cr = contrastRatio(lt, st.p90);
			const need = t.fontSize >= 40 ? 3 : 4.5;
			if (cr < need) issues.push({frame: p.frame, sceneId: p.sceneId, check: 'contrast', detail: `"${t.text}" contrast ${cr.toFixed(1)}:1 (needs ${need}:1)`, severity: cr < need * 0.75 ? 'error' : 'warning'});
		}
		for (let a = 0; a < texts.length; a++) {
			for (let b = a + 1; b < texts.length; b++) {
				const A = texts[a];
				const B = texts[b];
				// nested elements (e.g. a label inside a box) are not overlaps
				const inside = (u: AuditText, v: AuditText) => u.x >= v.x - 1 && u.y >= v.y - 1 && u.x + u.w <= v.x + v.w + 1 && u.y + u.h <= v.y + v.h + 1;
				if (inside(A, B) || inside(B, A)) continue;
				const ov = intersect(A, B);
				if (ov > 0.12 * Math.min(A.w * A.h, B.w * B.h)) issues.push({frame: p.frame, sceneId: p.sceneId, check: 'overlap', detail: `"${A.text}" overlaps "${B.text}"`, severity: 'error'});
			}
		}
	});
	const sheet = contactSheet(shown.files, path.join(o.outDir, 'contact-sheet.png'), 3, 3);
	const report: QaReport = {frames: picks.map((p, i) => ({...p, file: shown.files[i]})), issues, sheet};
	fs.writeFileSync(path.join(o.outDir, 'qa-report.json'), JSON.stringify(report, null, 2));
	return report;
};
