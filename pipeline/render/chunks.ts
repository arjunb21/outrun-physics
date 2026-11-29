/**
 * Parallel chunked rendering.
 *
 * On this Mac each Chrome instance captures about 10 frames per second no
 * matter how simple the frame is, but separate browser processes scale
 * almost linearly. So the video is split into chunks (~20 s each) that a
 * pool of workers renders at the same time, each with its own browser.
 * Chunks are joined losslessly with ffmpeg's concat demuxer.
 *
 * Side benefits: a crashed or broken chunk can be re-rendered on its own,
 * and an interrupted run resumes where it stopped.
 */
import fs from 'node:fs';
import path from 'node:path';
import {video} from './remotion';
import {ffmpeg, ffprobeJson} from '../util/ffmpeg';
import {log} from '../util/log';

export type Chunk = {index: number; from: number; to: number; file: string};

export const planChunks = (totalFrames: number, dir: string, chunkFrames = 1200): Chunk[] => {
	const out: Chunk[] = [];
	for (let from = 0, i = 0; from < totalFrames; from += chunkFrames, i++) {
		const to = Math.min(totalFrames - 1, from + chunkFrames - 1);
		out.push({index: i, from, to, file: path.join(dir, `chunk-${String(i).padStart(3, '0')}.mp4`)});
	}
	return out;
};

/** A chunk file is valid if it exists and has exactly the expected number of frames. */
export const chunkIsValid = (c: Chunk) => {
	if (!fs.existsSync(c.file)) return false;
	try {
		const p = ffprobeJson(['-count_packets', '-select_streams', 'v:0', '-show_entries', 'stream=nb_read_packets', c.file]);
		const n = Number(p.streams?.[0]?.nb_read_packets ?? 0);
		return n === c.to - c.from + 1;
	} catch {
		return false;
	}
};

export const renderChunks = async (o: {
	compositionId: string;
	inputProps: Record<string, unknown>;
	chunks: Chunk[];
	workers: number;
	concurrencyPerWorker: number;
	scale?: number;
	isProduction?: boolean;
	force?: boolean;
}) => {
	const queue = o.chunks.filter((c) => o.force || !chunkIsValid(c));
	const skipped = o.chunks.length - queue.length;
	if (skipped > 0) log.info(`Reusing ${skipped} already-rendered chunk(s)`);
	const total = queue.reduce((s, c) => s + c.to - c.from + 1, 0);
	let done = 0;
	const t0 = Date.now();
	let lastReport = 0;
	const worker = async (id: number) => {
		while (queue.length) {
			const c = queue.shift()!;
			const frames = c.to - c.from + 1;
			for (let attempt = 1; attempt <= 3; attempt++) {
				try {
					await video({
						compositionId: o.compositionId,
						inputProps: o.inputProps,
						output: c.file,
						frameRange: [c.from, c.to],
						concurrency: o.concurrencyPerWorker,
						scale: o.scale,
						muted: true,
						isProduction: o.isProduction,
					});
					if (!chunkIsValid(c)) throw new Error('chunk has the wrong frame count');
					break;
				} catch (e) {
					log.warn(`worker ${id}: chunk ${c.index} attempt ${attempt} failed: ${(e as Error).message.split('\n')[0]}`);
					if (attempt === 3) throw e;
				}
			}
			done += frames;
			const now = Date.now();
			if (now - lastReport > 30000 || queue.length === 0) {
				lastReport = now;
				const fps = done / ((now - t0) / 1000);
				const eta = (total - done) / Math.max(1, fps);
				log.info(`render ${((done / total) * 100).toFixed(0)}%  ${fps.toFixed(1)} fps  ~${Math.ceil(eta / 60)} min left`);
			}
		}
	};
	await Promise.all(Array.from({length: Math.max(1, o.workers)}, (_, i) => worker(i)));
	return {renderedFrames: total, seconds: (Date.now() - t0) / 1000};
};

/** Join chunks without re-encoding. */
export const concatChunks = (chunks: Chunk[], out: string) => {
	const list = path.join(path.dirname(chunks[0].file), 'concat.txt');
	fs.writeFileSync(list, chunks.map((c) => `file '${path.resolve(c.file).replace(/'/g, "'\\''")}'`).join('\n') + '\n');
	ffmpeg(['-y', '-f', 'concat', '-safe', '0', '-i', list, '-c', 'copy', '-movflags', '+faststart', out]);
	return out;
};

/** Mux the finished audio (WAV) into the video as AAC 320k. */
export const muxAudio = (videoFile: string, audioWav: string, out: string) => {
	ffmpeg(['-y', '-i', videoFile, '-i', audioWav, '-map', '0:v:0', '-map', '1:a:0', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '320k', '-ar', '48000', '-shortest', '-movflags', '+faststart', out]);
	return out;
};

