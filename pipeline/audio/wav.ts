/** WAV reading (via the bundled ffmpeg, any input format) and writing (PCM 16-bit). */
import fs from 'node:fs';
import {ffmpegToBuffer} from '../util/ffmpeg';
import {SR, type Stereo} from './dsp';

/** Decode any audio file to 48 kHz stereo float. */
export const decodeAudio = (file: string): Stereo => {
	const raw = ffmpegToBuffer(['-i', file, '-vn', '-ac', '2', '-ar', String(SR), '-f', 'wav', '-acodec', 'pcm_s16le', 'pipe:1']);
	// find the "data" chunk
	let off = 12;
	while (off < raw.length - 8) {
		const id = raw.toString('ascii', off, off + 4);
		const size = raw.readUInt32LE(off + 4);
		if (id === 'data') {
			off += 8;
			const len = Math.min(size === 0xffffffff || size === 0 ? raw.length - off : size, raw.length - off);
			const n = Math.floor(len / 4);
			const L = new Float32Array(n);
			const R = new Float32Array(n);
			for (let i = 0; i < n; i++) {
				L[i] = raw.readInt16LE(off + i * 4) / 32768;
				R[i] = raw.readInt16LE(off + i * 4 + 2) / 32768;
			}
			return {L, R};
		}
		off += 8 + size + (size % 2);
	}
	throw new Error(`No audio data in ${file}`);
};

export const writeWav = (file: string, s: Stereo) => {
	const n = s.L.length;
	const buf = Buffer.alloc(44 + n * 4);
	buf.write('RIFF', 0);
	buf.writeUInt32LE(36 + n * 4, 4);
	buf.write('WAVE', 8);
	buf.write('fmt ', 12);
	buf.writeUInt32LE(16, 16);
	buf.writeUInt16LE(1, 20);
	buf.writeUInt16LE(2, 22);
	buf.writeUInt32LE(SR, 24);
	buf.writeUInt32LE(SR * 4, 28);
	buf.writeUInt16LE(4, 32);
	buf.writeUInt16LE(16, 34);
	buf.write('data', 36);
	buf.writeUInt32LE(n * 4, 40);
	// TPDF dither to 16-bit
	let seed = 1;
	const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296);
	for (let i = 0; i < n; i++) {
		for (let c = 0; c < 2; c++) {
			const x = (c ? s.R[i] : s.L[i]) * 32767 + (rnd() - rnd());
			buf.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(x))), 44 + i * 4 + c * 2);
		}
	}
	fs.writeFileSync(file, buf);
};
