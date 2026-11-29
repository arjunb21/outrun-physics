/**
 * Checks on the finished MP4 before you are told it is ready:
 * resolution, exactly 60 fps, H.264 + AAC stereo, length matches the
 * storyboard, loudness about -14 LUFS with true peak <= -1 dBTP, and a
 * dozen frames pulled from the actual file are not black or broken and
 * match the approved QA stills.
 */
import path from 'node:path';
import fs from 'node:fs';
import {ffmpeg} from '../util/ffmpeg';
import {measureLoudness, probeVideo} from './probe';
import {readPng, regionStats, type Img} from './image';

export type FinalCheck = {ok: boolean; problems: string[]; probe: ReturnType<typeof probeVideo>; loudness: ReturnType<typeof measureLoudness>; badFrames: number[]};

const meanAbsDiff = (a: Img, b: Img) => {
	// compare on a coarse grid; images may differ in size slightly
	let sum = 0;
	let n = 0;
	for (let y = 0; y < 60; y++) {
		for (let x = 0; x < 100; x++) {
			const ia = (Math.floor((y / 60) * a.height) * a.width + Math.floor((x / 100) * a.width)) * 4;
			const ib = (Math.floor((y / 60) * b.height) * b.width + Math.floor((x / 100) * b.width)) * 4;
			for (let c = 0; c < 3; c++) sum += Math.abs(a.data[ia + c] - b.data[ib + c]);
			n += 3;
		}
	}
	return sum / n / 255;
};

/**
 * Every transition must stay visible: a frame a quarter of the way into it
 * may not go (nearly) black when the scenes on both sides are not black.
 */
const checkTransitions = (file: string, fps: number, transitions: {from: number; frames: number}[], dir: string) => {
	const grab = (frame: number, name: string) => {
		const out = path.join(dir, name);
		ffmpeg(['-y', '-ss', (frame / fps).toFixed(4), '-i', file, '-frames:v', '1', '-vf', 'scale=240:-1', out]);
		const img = readPng(out);
		return regionStats(img, 0, 0, img.width, img.height).mean;
	};
	const bad: number[] = [];
	for (const tr of transitions) {
		const before = grab(Math.max(0, tr.from - 8), 'tb.png');
		const mid = grab(tr.from + Math.round(tr.frames * 0.25), 'tm.png');
		const after = grab(tr.from + tr.frames + 8, 'ta.png');
		const ref = Math.min(before, after);
		if (ref > 0.006 && mid < ref * 0.15) bad.push(tr.from + Math.round(tr.frames * 0.25));
	}
	return bad;
};

export const checkFinalVideo = (o: {file: string; expectedFrames: number; fps: number; qaFrames: {frame: number; file: string}[]; workDir: string; targetLufs: number; transitions?: {from: number; frames: number}[]}): FinalCheck => {
	const problems: string[] = [];
	const p = probeVideo(o.file);
	if (p.width !== 1920 || p.height !== 1080) problems.push(`Resolution is ${p.width}x${p.height}, expected 1920x1080`);
	if (Math.abs(p.fps - 60) > 0.001) problems.push(`Frame rate is ${p.fps}, expected exactly 60`);
	if (p.videoCodec !== 'h264') problems.push(`Video codec is ${p.videoCodec}, expected h264`);
	if (p.pixFmt !== 'yuv420p') problems.push(`Pixel format is ${p.pixFmt}, expected yuv420p`);
	if (Math.abs(p.frames - o.expectedFrames) > 1) problems.push(`Video has ${p.frames} frames, expected ${o.expectedFrames}`);
	if (p.audioCodec !== 'aac' || p.audioChannels !== 2 || p.audioRate !== 48000) problems.push(`Audio is ${p.audioCodec} ${p.audioChannels}ch ${p.audioRate} Hz, expected AAC stereo 48 kHz`);
	const loud = measureLoudness(o.file);
	if (!loud) problems.push('Could not measure loudness');
	else {
		if (Math.abs(loud.lufs - o.targetLufs) > 1) problems.push(`Loudness ${loud.lufs} LUFS, expected ${o.targetLufs} ±1`);
		if (loud.truePeakDb > -0.9) problems.push(`True peak ${loud.truePeakDb} dBTP, expected <= -1`);
	}
	// Frames from the real file
	const dir = path.join(o.workDir, 'final-frames');
	fs.mkdirSync(dir, {recursive: true});
	const badFrames: number[] = [];
	for (const q of o.qaFrames) {
		const out = path.join(dir, `f-${q.frame}.png`);
		try {
			ffmpeg(['-y', '-ss', (q.frame / o.fps).toFixed(4), '-i', o.file, '-frames:v', '1', '-vf', 'scale=960:-1', out]);
			const img = readPng(out);
			const st = regionStats(img, 0, 0, img.width, img.height);
			if (st.mean < 0.002 && st.sd < 0.002) {
				problems.push(`Frame ${q.frame} of the final video is black`);
				badFrames.push(q.frame);
				continue;
			}
			if (fs.existsSync(q.file)) {
				const d = meanAbsDiff(img, readPng(q.file));
				// grain and encoding noise give small differences; a broken chunk gives large ones
				if (d > 0.12) {
					problems.push(`Frame ${q.frame} differs from the approved still (diff ${d.toFixed(3)})`);
					badFrames.push(q.frame);
				}
			}
		} catch (e) {
			problems.push(`Could not read frame ${q.frame}: ${(e as Error).message.split('\n')[0]}`);
			badFrames.push(q.frame);
		}
	}
	if (o.transitions?.length) {
		const black = checkTransitions(o.file, o.fps, o.transitions, dir);
		black.forEach((f) => {
			problems.push(`Transition near frame ${f} goes black`);
			badFrames.push(f);
		});
	}
	return {ok: problems.length === 0, problems, probe: p, loudness: loud, badFrames};
};
