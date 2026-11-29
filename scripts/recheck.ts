/** Re-run the final checks on a finished video. npx tsx scripts/recheck.ts <runDir> <video.mp4> */
import fs from 'node:fs';
import path from 'node:path';
import {checkFinalVideo} from '../pipeline/qa/final';
import {storyboardSchema} from '../src/storyboard/schema';
import {buildTimeline} from '../src/storyboard/timeline';
const [runDir, video] = process.argv.slice(2);
const sb = storyboardSchema.parse(JSON.parse(fs.readFileSync(path.join(runDir, 'storyboard.resolved.json'), 'utf8')));
const qaDir = ['qa-2', 'qa-1'].map((d) => path.join(runDir, d)).find((d) => fs.existsSync(path.join(d, 'qa-report.json')))!;
const qa = JSON.parse(fs.readFileSync(path.join(qaDir, 'qa-report.json'), 'utf8'));
const tl = buildTimeline(sb, 60);
const r = checkFinalVideo({file: video, expectedFrames: tl.totalFrames, fps: 60, qaFrames: qa.frames, workDir: runDir, targetLufs: -14, transitions: tl.items.filter((i) => i.transitionInFrames > 0).map((i) => ({from: i.from, frames: i.transitionInFrames}))});
console.log(JSON.stringify({ok: r.ok, problems: r.problems, probe: r.probe, loudness: r.loudness}, null, 1));
