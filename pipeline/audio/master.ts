/**
 * Final mastering pass: ffmpeg's loudnorm in dynamic mode brings the mix to
 * the loudness target with an oversampled TRUE-peak limiter (it also catches
 * the inter-sample peaks that sharp sounds like glitches and ticks create).
 * If a peak is still a little high, a small measured trim fixes it.
 * Measured on the first video: -14.0 LUFS / -0.8 dBTP after loudnorm, then a
 * ~0.6 dB trim gives about -14.6 LUFS / -1.4 dBTP.
 */
import fs from 'node:fs';
import {ffmpeg} from '../util/ffmpeg';
import {measureLoudness} from '../qa/probe';

export const masterLoudness = (inWav: string, outWav: string, targetLufs: number, truePeakDb: number) => {
	const mid = outWav.replace(/\.wav$/, '.ln.wav');
	ffmpeg(['-y', '-i', inWav, '-af', `loudnorm=I=${targetLufs}:TP=${truePeakDb - 1}:LRA=11:linear=false`, '-ar', '48000', '-ac', '2', '-c:a', 'pcm_s16le', mid]);
	const after = measureLoudness(mid);
	const excess = after ? after.truePeakDb - (truePeakDb - 0.4) : 0;
	ffmpeg(['-y', '-i', mid, '-af', `volume=${(excess > 0 ? -excess : 0).toFixed(2)}dB`, '-c:a', 'pcm_s16le', outWav]);
	fs.rmSync(mid, {force: true});
	return outWav;
};
