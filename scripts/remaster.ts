/** Re-master a run's audio and re-mux it into a finished video (picture copied, not re-encoded). */
import fs from 'node:fs';
import {masterLoudness} from '../pipeline/audio/master';
import {measureLoudness} from '../pipeline/qa/probe';
import {ffmpeg} from '../pipeline/util/ffmpeg';
const [wav, video] = process.argv.slice(2);
const out = wav.replace(/\.wav$/, '.mastered.wav');
masterLoudness(wav, out, -14, -1);
console.log('mastered wav:', measureLoudness(out));
const tmp = video.replace(/\.mp4$/, '.tmp.mp4');
ffmpeg(['-y', '-i', video, '-i', out, '-map', '0:v:0', '-map', '1:a:0', '-c:v', 'copy', '-c:a', 'aac', '-b:a', '320k', '-ar', '48000', '-movflags', '+faststart', tmp]);
fs.renameSync(tmp, video);
console.log('final mp4:', measureLoudness(video));
