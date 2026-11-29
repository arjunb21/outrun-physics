/** Debug: list what the page contains at a frame (text audit + element counts). */
import fs from 'node:fs';
import {stills} from '../pipeline/render/remotion';
const [sbFile, frame, out] = process.argv.slice(2);
const storyboard = JSON.parse(fs.readFileSync(sbFile, 'utf8'));
await stills({compositionId: 'OutrunPhysicsVideo', inputProps: {storyboard, audioSrc: null, hideText: false, audit: true, fps: 60}, frames: [Number(frame)], outDir: out, prefix: 'probe', scale: 0.25, onBrowserLog: (l) => {
	if (l.text.startsWith('HYPO_AUDIT')) {
		const j = JSON.parse(l.text.slice(11));
		console.log('texts:', j.texts.map((t: {text: string; opacity: number}) => `${t.text.slice(0, 30)}@${t.opacity.toFixed(2)}`).join(' | '));
	} else console.log('log:', l.text.slice(0, 200));
}});
