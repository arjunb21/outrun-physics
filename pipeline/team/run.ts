/**
 * npm run team [-- --kind pov|explainer] [--stage think|produce|all] [--revise] [--date YYYY-MM-DD]
 *
 * The agent team makes today's Short:
 *   think:   researcher -> writer -> story editor -> judge (pass = 9 or 10; under 9 goes
 *            back to the editor, at most 3 rounds; then the researcher's next idea)
 *   produce: producer renders the approved spec (voice, Blender or the plane, music),
 *            checks frames, writes the upload info, and asks the owner for their OK.
 *   --revise: reads the owner's requests from the Agent Board (requests.json):
 *            "approved" marks the day done; each change request is applied, added
 *            to config/team-checklist.md as a rule, and the Short is rebuilt.
 * Every step is saved in .work.nosync/team/<date>/, so a run that stops (usage
 * limit, Mac asleep) picks up where it left off. Nothing is ever uploaded.
 */
import {spawn} from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import {TEAM_DIR, Team} from './state';
import {checkFrames, edit, fixFrames, judge, pack, research, revise, specProblems, write, type Idea, type Judgement, type Kind, type Pack, type Research} from './agents';
import {CHECKLIST_FILE} from './prompts';
import type {ShortSpec} from '../../src/shorts/spec';
import {addToHistory} from '../idea/history';
import {macNotify, ntfy} from '../pack/notify';
import {ffmpeg, ffprobeJson} from '../util/ffmpeg';
import {log, startLogFile} from '../util/log';
import {OUTPUT_DIR, ROOT, WORK_DIR} from '../util/paths';

const PASS = 9;
const MAX_ROUNDS = 3;
const MAX_IDEAS = 2;

const arg = (name: string) => {
	const i = process.argv.indexOf(`--${name}`);
	return i >= 0 ? process.argv[i + 1] : undefined;
};
const today = () => {
	const d = new Date();
	return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
/** Alternate the two kinds: 2026-12-03 was an explainer (P vs NP), so 2026-12-04 is a POV. */
export const kindFor = (date: string): Kind => {
	const days = Math.round((Date.parse(`${date}T12:00:00Z`) - Date.parse('2026-12-04T12:00:00Z')) / 86_400_000);
	return ((days % 2) + 2) % 2 === 0 ? 'explainer' : 'pov';
};

// ---------------- think ----------------
const think = async (t: Team, kind: Kind): Promise<{spec: ShortSpec; idea: Idea} | null> => {
	const done = t.read<{spec: ShortSpec; idea: Idea}>('approved.json');
	if (done) return done;
	t.s.kind = kind;
	t.stage('research');
	let res = t.read<Research>('research.json');
	if (!res) {
		res = await t.step('researcher', `Looking for today's ${kind === 'pov' ? 'POV story' : 'explainer'}`, () => research(kind, t.s.date));
		t.write('research.json', res);
	}
	t.event('researcher', 'finish', `Top idea: ${res.ideas[0].title}`);
	for (let i = 0; i < Math.min(MAX_IDEAS, res.ideas.length); i++) {
		const idea = res.ideas[i];
		t.s.idea = idea.title;
		t.stage('write');
		let spec = t.read<ShortSpec>(`idea${i + 1}-draft.json`);
		if (!spec) {
			spec = await t.step('writer', `Writing "${idea.title}"`, () => write(kind, idea));
			t.write(`idea${i + 1}-draft.json`, spec);
		}
		// resume after the last finished round (a stopped run, or a raised round limit)
		let prev: {judgement: Judgement; changes: string[]} | undefined;
		let first = 1;
		for (let r = 1; t.read(`idea${i + 1}-judge${r}.json`); r++) {
			const ed = t.read<{spec: ShortSpec; changes: string[]}>(`idea${i + 1}-round${r}.json`)!;
			spec = ed.spec;
			const old = t.read<Judgement & {fixes?: string[]}>(`idea${i + 1}-judge${r}.json`)!;
			prev = {judgement: {...old, blocking: old.blocking ?? old.fixes ?? [], polish: old.polish ?? []}, changes: ed.changes};
			first = r + 1;
		}
		const rounds = i === 0 ? MAX_ROUNDS + 1 : MAX_ROUNDS; // the top idea gets one extra round
		for (let round = first; round <= rounds; round++) {
			t.stage('edit');
			const notes = prev ? [...(prev.judgement.blocking ?? []), ...(prev.judgement.polish ?? []).map((p) => `(polish) ${p}`)] : [];
			const ed = await t.step('editor', round === 1 ? 'Making it flow and grip' : `Fixing the judge's notes (round ${round})`, () => edit(kind, spec!, notes, specProblems(spec!)));
			spec = ed.spec;
			t.write(`idea${i + 1}-round${round}.json`, ed);
			const still = specProblems(spec);
			t.stage('judge');
			const j: Judgement = await t.step('judge', `Scoring round ${round}`, () => judge(spec!, idea, prev));
			t.write(`idea${i + 1}-judge${round}.json`, j);
			// broken specs can't pass, whatever the score
			const score = still.length ? Math.min(j.overall, 8) : j.overall;
			if (score >= PASS) {
				t.s.rounds.push({round, score, verdict: 'pass', why: j.why.slice(0, 200)});
				t.event('judge', 'ladder', `${score}/10: approved`);
				t.agent('judge', 'done', `${score}/10`);
				const out = {spec, idea};
				t.write('approved.json', out);
				return out;
			}
			const last = round === rounds;
			t.s.rounds.push({round, score, verdict: last ? 'drop' : 'rewrite', why: j.why.slice(0, 200)});
			t.event('judge', 'snake', `${score}/10: ${last ? 'dropped, next idea' : 'back to the editor'}`);
			prev = {judgement: {...j, blocking: [...j.blocking, ...still]}, changes: ed.changes};
		}
	}
	t.event('team', 'error', `No script reached ${PASS}/10 today`);
	return null;
};

// ---------------- produce ----------------
const runRenderer = (t: Team, kind: Kind, specFile: string, outDir: string) =>
	new Promise<string>((resolve, reject) => {
		const script = kind === 'pov' ? 'scripts/render-pov-short.ts' : 'scripts/render-plane-short.ts';
		// the renderers print progress on stderr and the mp4 path as the last stdout line
		const p = spawn('npx', ['tsx', script, specFile, outDir], {cwd: ROOT, stdio: ['ignore', 'pipe', 'pipe']});
		let last = '';
		let shown = 0;
		const progress = (line: string) => {
			log.info(`  producer: ${line.slice(0, 160)}`);
			if (/blender/i.test(line) && kind === 'pov' && t.s.stage === 'voice') t.stage('blender');
			else if (/render|chunk|bundl/i.test(line) && !/blender/i.test(line) && (t.s.stage === 'voice' || t.s.stage === 'blender')) t.stage('render');
			// a short live note for the Agent Board's speech bubble, at most every 5 s
			if (Date.now() - shown > 5000) {
				shown = Date.now();
				t.agent('producer', 'working', line.slice(0, 120));
			}
		};
		p.stdout.on('data', (b: Buffer) => {
			for (const line of b.toString().split('\n').map((l) => l.trim()).filter(Boolean)) {
				last = line;
				progress(line);
			}
		});
		p.stderr.on('data', (b: Buffer) => {
			for (const line of b.toString().split('\n').map((l) => l.trim()).filter(Boolean)) progress(line);
		});
		p.on('close', (code) => (code === 0 && last.endsWith('.mp4') && fs.existsSync(last) ? resolve(last) : reject(new Error(`renderer exited with ${code}: ${last.slice(0, 200)}`))));
	});

const infoMarkdown = (spec: ShortSpec, p: Pack, seconds: number) => `# Short: ${spec.title}

## YouTube
**Title:** ${p.youtube.title}

\`\`\`text
${p.youtube.description}
\`\`\`

**Tags:** ${p.youtube.tags.join(', ')}

## TikTok
\`\`\`text
${p.tiktok}
\`\`\`

## Instagram
\`\`\`text
${p.instagram}
\`\`\`

## Notes
- ${seconds.toFixed(1)} s, 1080x1920. Made by the agent team; not made for kids; AI question "No" (animated, no real people).
- Nothing has been uploaded. You publish it.
`;

/**
 * The owner's rule: keep the work files of the video being made and delete
 * every other video's leftovers (render folders, Blender clips, old frame
 * checks). Finished videos in output/ and the team's scripts are kept.
 */
const cleanLeftovers = (t: Team, slug: string) => {
	const gone: string[] = [];
	const rm = (p: string) => {
		fs.rmSync(p, {recursive: true, force: true});
		gone.push(path.relative(ROOT, p));
	};
	for (const f of fs.existsSync(WORK_DIR) ? fs.readdirSync(WORK_DIR) : [])
		if (/^(povspec|plane)-/.test(f) && f !== `povspec-${slug}` && f !== `plane-${slug}`) rm(path.join(WORK_DIR, f));
	const clips = path.join(ROOT, 'public', 'povspec');
	for (const f of fs.existsSync(clips) ? fs.readdirSync(clips) : []) if (f !== slug) rm(path.join(clips, f));
	for (const day of fs.readdirSync(TEAM_DIR)) {
		const frames = path.join(TEAM_DIR, day, 'frames');
		if (day !== t.s.date && fs.existsSync(frames)) rm(frames);
	}
	if (gone.length) log.info(`Deleted old leftovers: ${gone.join(', ')}`);
};

/** How many times the team fixes and re-renders a Short its own frame check failed, before showing it to the owner. */
const FRAME_FIXES = 1;

const produce = async (t: Team, kind: Kind, spec: ShortSpec, idea: Idea, fixRound = 0): Promise<void> => {
	cleanLeftovers(t, spec.slug);
	const folder = path.join(OUTPUT_DIR, `${t.s.date}-short-${spec.slug}`);
	fs.mkdirSync(folder, {recursive: true});
	const specFile = path.join(t.dir, 'spec.json');
	t.write('spec.json', spec);
	t.stage('voice');
	const video = await t.step('producer', kind === 'pov' ? 'Voice, Blender and render' : 'Voice and the plane', () => runRenderer(t, kind, specFile, folder), 0);
	// check a few frames
	t.stage('check');
	const dur = Number(ffprobeJson(['-show_entries', 'format=duration', video]).format.duration);
	const frameDir = path.join(t.dir, 'frames');
	fs.rmSync(frameDir, {recursive: true, force: true});
	fs.mkdirSync(frameDir, {recursive: true});
	const files = [0.08, 0.27, 0.46, 0.65, 0.84].map((f, i) => {
		const out = path.join(frameDir, `f${i + 1}.png`);
		ffmpeg(['-y', '-ss', (dur * f).toFixed(2), '-i', video, '-frames:v', '1', out]);
		return out;
	});
	const chk = await t.step('producer', 'Checking the frames', () => checkFrames(frameDir, files));
	t.write('check.json', chk);
	const major = chk.problems.filter((p) => p.severity === 'major');
	if (major.length) t.event('producer', 'note', `Frame check: ${major.map((p) => p.problem).join('; ').slice(0, 200)}`);
	// a failed frame check goes back to the editor once, then the Short is rendered again
	if (major.length && fixRound < FRAME_FIXES) {
		t.stage('edit');
		const problems = chk.problems.map((p) => `${p.frame} (${p.severity}): ${p.problem}`);
		const fixed = await t.step('editor', 'Fixing what the frame check saw', () => fixFrames(kind, spec, problems));
		const left = specProblems(fixed.spec);
		if (left.length) log.warn(`The frame fix left spec problems (${left.join('; ').slice(0, 300)}); rendering it anyway`);
		t.write('approved.json', {spec: fixed.spec, idea});
		t.event('editor', 'ladder', `Fixed: ${fixed.changes.join('; ').slice(0, 200)}`);
		return produce(t, kind, fixed.spec, idea, fixRound + 1);
	}
	const p = await t.step('producer', 'Writing the upload info', () => pack(spec, idea));
	const info = path.join(folder, 'shorts-info.md');
	fs.writeFileSync(info, infoMarkdown(spec, p, dur));
	t.s.output = {video, folder, info};
	t.s.waitingForYou = true;
	t.stage('your-ok');
	t.event('team', 'ask', `Ready for you: ${spec.title} (${Math.round(dur)} s)`);
	const msg = `Your Short is ready: ${spec.title}. Watch it in Agent Board, then publish it or ask for changes.${major.length ? ' (The frame check flagged something.)' : ''}`;
	if (process.platform === 'darwin') await macNotify('Outrun Physics team', msg);
	await ntfy('Outrun Physics team', msg, 'white_check_mark,clapper');
};

// ---------------- revise ----------------
type Requests = {approved?: {at: string} | boolean; changes?: {at: string; text: string; done?: boolean}[]};

const addRule = (rule: string) => {
	const s = fs.readFileSync(CHECKLIST_FILE, 'utf8');
	if (!s.includes(rule)) fs.writeFileSync(CHECKLIST_FILE, s.trimEnd() + `\n- ${rule}\n`);
};

const reviseRun = async (t: Team) => {
	const reqFile = path.join(t.dir, 'requests.json');
	const req: Requests = fs.existsSync(reqFile) ? JSON.parse(fs.readFileSync(reqFile, 'utf8')) : {};
	const ap = t.read<{spec: ShortSpec; idea: Idea}>('approved.json');
	if (!ap) throw new Error('Nothing to revise today');
	const kind = ap.spec.kind === 'pov' ? 'pov' : 'explainer';
	if (req.approved) {
		t.s.waitingForYou = false;
		t.stage('done');
		t.event('you', 'finish', 'Approved');
		addToHistory({date: t.s.date, title: ap.spec.title, slug: ap.spec.slug, keywords: ap.idea.keywords, folder: t.s.output?.folder ?? ''});
		return;
	}
	const todo = (req.changes ?? []).filter((c) => !c.done);
	if (!todo.length) return log.info('No new change requests.');
	let spec = ap.spec;
	t.s.waitingForYou = false;
	for (const c of todo) {
		t.event('you', 'change', c.text.slice(0, 200));
		t.stage('edit');
		const r = await t.step('editor', 'Applying your change', () => revise(kind, spec, c.text));
		spec = r.spec;
		addRule(r.rule);
		c.done = true;
	}
	fs.writeFileSync(reqFile, JSON.stringify(req, null, 2));
	t.write('approved.json', {spec, idea: ap.idea});
	await produce(t, kind, spec, ap.idea);
};

/** One team run at a time (the launcher, a manual run and the app's revise all share it). */
const RUN_LOCK = path.join(TEAM_DIR, 'run.lock');
const takeLock = (): boolean => {
	try {
		const pid = Number(fs.readFileSync(RUN_LOCK, 'utf8'));
		if (pid && pid !== process.pid) {
			process.kill(pid, 0); // throws if that run has ended
			return false;
		}
	} catch {
		/* no lock, or a stale one */
	}
	fs.mkdirSync(TEAM_DIR, {recursive: true});
	fs.writeFileSync(RUN_LOCK, String(process.pid));
	process.on('exit', () => {
		try {
			if (Number(fs.readFileSync(RUN_LOCK, 'utf8')) === process.pid) fs.rmSync(RUN_LOCK);
		} catch {}
	});
	return true;
};

const main = async () => {
	startLogFile('team');
	if (!takeLock()) return log.info('Another team run is still going; leaving it alone.');
	const date = arg('date') ?? today();
	const t = new Team(date);
	try {
		if (process.argv.includes('--revise')) return await reviseRun(t);
		const kind = (arg('kind') as Kind | undefined) ?? t.s.kind ?? kindFor(date);
		const stage = arg('stage') ?? 'all';
		if (t.s.stage === 'your-ok' || t.s.stage === 'done') return log.info(`Today's Short is already made (${t.s.stage}).`);
		const ok = await think(t, kind);
		if (!ok) {
			await ntfy('Outrun Physics team', `No script reached ${PASS}/10 today, so nothing was built. Open Agent Board to see the scores.`, 'warning');
			process.exitCode = 2;
			return;
		}
		if (stage === 'think') return;
		await produce(t, kind, ok.spec, ok.idea);
		log.info(`Done: ${t.s.output?.video}. Claude: ${t.s.usage.calls} calls, ${Math.round(t.s.usage.seconds / 60)} min.`);
	} catch (e) {
		log.error((e as Error).stack ?? String(e));
		t.event('team', 'error', (e as Error).message.slice(0, 200));
		process.exitCode = 1;
	}
};

main();
