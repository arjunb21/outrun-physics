/**
 * Makes the vertical Shorts for a finished race: renders each variant
 * (1080x1920, 60 fps), gives it its own soundtrack, checks it, and writes
 * short-*.mp4 plus shorts-info.md (titles, descriptions, how to link the
 * Short to the full video) into the video's output folder.
 *
 * Nothing is uploaded: the folder is for the person to publish by hand.
 */
import fs from 'node:fs';
import path from 'node:path';
import type {RaceStoryboard} from '../../src/race/schema';
import {planRaceShort, type ShortVariant} from '../../src/race/shortPlan';
import {buildRaceShortSoundtrack} from './shortAudio';
import {concatChunks, muxAudio, planChunks, renderChunks} from '../render/chunks';
import {runFrameQa} from '../qa/frames';
import {measureLoudness, probeVideo} from '../qa/probe';
import {loadConfig} from '../util/config';
import {log} from '../util/log';

export type ShortResult = {variant: ShortVariant; file: string; seconds: number; problems: string[]; qaIssues: number};

const titleCase = (x: string) => x.replace(/(^|\s)(\w)/g, (_, sp: string, c: string) => sp + c.toUpperCase());

const titleFor = (sb: RaceStoryboard, v: ShortVariant, episode?: number) => {
	const finish = titleCase(sb.race.finish.name);
	const names = sb.race.racers.map((r) => r.name.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase())).join(' vs ');
	const t = v !== 'tease' ? `${names}: Who Reaches ${finish} First?` : `Only One Reaches ${finish}. Pick Now.`;
	const base = t.length > 88 - (episode ? 18 : 0) ? `Who Reaches ${finish} First?` : t;
	return `${episode ? `Daily Race #${episode}: ` : ''}${base} #shorts`;
};

const descriptionFor = (sb: RaceStoryboard, v: ShortVariant) =>
	[
		v !== 'tease' ? `${sb.race.racers.length} impossible racers, one real finish line: ${sb.race.finish.name}. Did you pick the winner?` : `${sb.race.racers.length} impossible racers, one real finish line: ${sb.race.finish.name}. Who wins? Comment your pick, then watch the full race.`,
		'',
		v === 'solo' ? 'A new impossible race every day. Follow so you do not miss tomorrow’s.' : `The full race, with Reality Checks and The Big Picture, is on the channel.`,
		'Every racer follows a real physics law and the race is simulated exactly.',
		'',
		'#shorts #whatif #physics #science #race',
	].join('\n');

export const makeRaceShorts = async (o: {sb: RaceStoryboard; folder: string; workDir: string; fps?: number; variants?: ShortVariant[]; episode?: number}): Promise<ShortResult[]> => {
	const cfg = loadConfig();
	const fps = o.fps ?? 60;
	const variants = o.variants ?? cfg.shorts.variants;
	const results: ShortResult[] = [];
	fs.mkdirSync(o.workDir, {recursive: true});
	for (const [k, v] of variants.entries()) {
		const sp = planRaceShort(o.sb, v);
		const frames = Math.round(sp.totalSec * fps);
		log.step(`Short ${k + 1} (${v}): ${sp.totalSec.toFixed(1)} s, ${sp.leads.length} lead change(s)`);
		const props = {storyboard: o.sb, variant: v, episode: v === 'solo' ? o.episode : undefined, audioSrc: null, hideText: false, audit: false, fps};
		const qaFrames = [0.3, sp.hookSec - 0.3, sp.hookSec + 0.6, sp.raceStart - 0.8, sp.raceStart + 0.4, ...sp.leads.map((l) => l.t + 0.6), ...sp.captions.slice(0, 2).map((c) => c.start + 0.8), ...sp.toasts.slice(0, 1).map((c) => c.start + 0.6), v !== 'tease' ? sp.finishStart + 2.5 : sp.raceEnd - 1, sp.outroStart + 2.5].map((s, i) => ({frame: Math.round(Math.min(sp.totalSec - 0.1, s) * fps), sceneId: `short-${v}-${i}`, type: 'short'}));
		const qa = await runFrameQa({storyboard: null, outDir: path.join(o.workDir, `qa-${v}`), fps, frames: qaFrames, composition: {id: 'RaceShort', props}});
		log.info(`Short QA: ${qa.issues.length} issue(s)`);
		qa.issues.forEach((i) => log.info(`  [${i.severity}] ${i.sceneId} ${i.check}: ${i.detail}`));
		const wav = path.join(o.workDir, `short-${v}.wav`);
		const audio = buildRaceShortSoundtrack(o.sb, v, wav);
		log.ok(`Short soundtrack: ${audio.seconds.toFixed(1)} s, ${audio.lufs.toFixed(1)} LUFS, ${audio.cues} cues`);
		const chunkDir = path.join(o.workDir, `chunks-${v}`);
		fs.rmSync(chunkDir, {recursive: true, force: true});
		const chunks = planChunks(frames, chunkDir, cfg.render.chunkSeconds * fps);
		await renderChunks({compositionId: 'RaceShort', inputProps: props, chunks, workers: Math.min(cfg.render.workers, chunks.length * 2), concurrencyPerWorker: cfg.render.concurrencyPerWorker});
		const silent = path.join(o.workDir, `short-${v}-silent.mp4`);
		concatChunks(chunks, silent);
		const out = path.join(o.folder, `short-${k + 1}-${v}.mp4`);
		muxAudio(silent, wav, out);
		const p = probeVideo(out);
		const loud = measureLoudness(out);
		const problems: string[] = [];
		if (p.width !== 1080 || p.height !== 1920) problems.push(`Resolution is ${p.width}x${p.height}, expected 1080x1920`);
		if (Math.abs(p.frames - frames) > 2) problems.push(`${p.frames} frames, expected ${frames}`);
		if (p.durationSec > 60) problems.push(`${p.durationSec.toFixed(1)} s is over a minute`);
		if (!loud || Math.abs(loud.lufs - cfg.audio.targetLufs) > 1.5) problems.push(`Loudness ${loud?.lufs ?? '?'} LUFS (target ${cfg.audio.targetLufs})`);
		if (loud && loud.truePeakDb > cfg.audio.truePeakDb) problems.push(`True peak ${loud.truePeakDb} dBTP (limit ${cfg.audio.truePeakDb})`);
		if (qa.issues.some((i) => i.severity === 'error')) problems.push(`${qa.issues.filter((i) => i.severity === 'error').length} QA error(s)`);
		problems.forEach((x) => log.warn(`Short check: ${x}`));
		if (!problems.length) log.ok(`Short ${k + 1} ready: ${out} (${p.durationSec.toFixed(1)} s, ${loud?.lufs} LUFS)`);
		fs.rmSync(chunkDir, {recursive: true, force: true});
		fs.rmSync(silent, {force: true});
		fs.rmSync(wav, {force: true});
		results.push({variant: v, file: out, seconds: p.durationSec, problems, qaIssues: qa.issues.length});
	}
	const md = [
		`# Shorts for "${o.sb.meta.title}"`,
		'',
		results.every((r) => r.variant === 'solo')
			? 'A stand-alone daily race Short (there is no long video for this race). Upload it yourself as a YouTube Short if you like it.'
			: 'Upload these as YouTube Shorts yourself, AFTER the full video is up. In YouTube Studio, open each Short and set **Related video** to the full race, so viewers can jump to it.',
		'',
		...results.flatMap((r, i) => [
			`## Short ${i + 1}: ${path.basename(r.file)} (${r.variant === 'tease' ? 'cliffhanger, stops before the finish' : r.variant === 'solo' ? 'a stand-alone daily race' : 'the whole race'}, ${r.seconds.toFixed(0)} s)`,
			'',
			`**Title:** ${titleFor(o.sb, r.variant, r.variant === 'solo' ? o.episode : undefined)}`,
			'',
			'**Description:**',
			'',
			descriptionFor(o.sb, r.variant),
			'',
			`**Checks:** ${r.problems.length ? r.problems.join('; ') : 'all passed'}`,
			'',
		]),
		results.some((r) => r.variant === 'tease') ? 'Tip: post the cliffhanger Short a day after the full video, and the full-race Short a few days later.' : '',
		'',
	].join('\n');
	fs.writeFileSync(path.join(o.folder, 'shorts-info.md'), md);
	return results;
};
