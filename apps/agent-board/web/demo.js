/* Demo mode: plays a scripted fake run through every square, with one snake
 * (score 7, rewrite) and one ladder (score 9), ending with the team waiting for
 * you. Nothing is written and no command is run while the demo plays. */
'use strict';

const Demo = (() => {
	let timers = [];
	let s = null;
	let meta = {demo: true};

	const now = () => new Date().toISOString();
	const today = () => {
		const d = new Date();
		return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
	};
	const agent = (status, note = '') => ({status, note, since: now()});
	function ev(who, kind, text) { s.events.push({at: now(), agent: who, kind, text}); }
	function set(id, status, note) { s.agents[id] = agent(status, note); }
	function use(calls, seconds) { s.usage = {calls, seconds}; }
	function push() {
		s.updatedAt = now();
		board.setState(JSON.parse(JSON.stringify(s)), meta);
	}
	function at(ms, fn) { timers.push(setTimeout(() => { fn(); push(); }, ms)); }

	function fresh() {
		return {
			version: 1, date: today(), kind: 'pov', stage: 'research', idea: null,
			agents: {
				researcher: agent('working', 'Scanning what is trending in Shorts'),
				writer: agent('idle'), editor: agent('idle'), judge: agent('idle'), producer: agent('idle'),
			},
			rounds: [], events: [], usage: {calls: 0, seconds: 0}, output: null, waitingForYou: false, updatedAt: now(),
		};
	}

	function output() {
		return {
			video: meta.video || 'output/demo/short-demo.mp4',
			folder: meta.folderPath || 'output/demo',
			info: meta.infoText || 'Title: POV: you find a pattern in the market that should not exist\n\n#shorts #quant #physics\n\n(Demo upload info. The real one comes from the producer.)',
		};
	}

	function play(m) {
		stop(true);
		meta = Object.assign({demo: true}, m || {});
		board.reset();
		s = fresh();
		ev('team', 'start', 'Run started: POV day');
		ev('researcher', 'start', 'Looking for today\'s idea');
		push();

		at(1800, () => {
			s.agents.researcher.note = 'Ranking 3 ideas against the history';
			ev('researcher', 'note', 'Found 14 sources across quant, finance and physics');
			use(1, 74);
		});
		at(3800, () => {
			s.idea = 'POV: you are a quant who finds a pattern that should not exist';
			set('researcher', 'done', '3 ideas ranked');
			ev('researcher', 'finish', 'Picked: the impossible pattern');
			s.stage = 'write';
			set('writer', 'working', 'Drafting the POV script, v1');
			ev('writer', 'start', 'Writing spec v1');
			use(2, 150);
		});
		at(7800, () => {
			set('writer', 'done', 'spec-v1.json');
			ev('writer', 'finish', 'Spec v1 written: 9 scenes');
			s.stage = 'edit';
			set('editor', 'working', 'Hook in line 1, one story, a twist');
			ev('editor', 'start', 'Editing for flow and grip');
			use(3, 262);
		});
		at(11600, () => {
			set('editor', 'done', 'v1 edited');
			ev('editor', 'finish', 'Cut the list of one-liners into one story');
			s.stage = 'judge';
			set('judge', 'working', 'Scoring v1, blind');
			ev('judge', 'start', 'Judging round 1');
			use(4, 385);
		});
		at(15200, () => {
			s.rounds.push({round: 1, score: 7, verdict: 'rewrite', why: 'The twist lands late and the middle sags.'});
			ev('judge', 'snake', 'Round 1: 7/10, back to the editor');
			set('judge', 'idle', '');
			s.stage = 'edit';
			set('editor', 'working', 'Round 2: moving the twist earlier');
			use(5, 470);
		});
		at(21000, () => {
			set('editor', 'done', 'v2 edited');
			ev('editor', 'finish', 'Twist moved to second 18; loop ending added');
			s.stage = 'judge';
			set('judge', 'working', 'Scoring v2, blind');
			ev('judge', 'start', 'Judging round 2');
			use(6, 566);
		});
		at(24600, () => {
			s.rounds.push({round: 2, score: 9, verdict: 'pass', why: 'Gripping hook, the loop ending lands.'});
			ev('judge', 'ladder', 'Round 2: 9/10, up the ladder');
			set('judge', 'done', 'Passed at 9');
			s.stage = 'voice';
			set('producer', 'working', 'Recording the voice with Kokoro');
			ev('producer', 'start', 'Voice, take 1');
			use(7, 702);
		});
		at(30000, () => {
			s.stage = 'blender';
			s.agents.producer.note = 'Blender: lighting the trading floor';
			ev('producer', 'note', 'Voice done (41 s). Building the Blender set');
		});
		at(34200, () => {
			s.stage = 'render';
			s.agents.producer.note = 'Rendering 1,230 frames';
			ev('producer', 'note', 'Set lit. Rendering with Remotion');
		});
		at(38400, () => {
			s.stage = 'check';
			s.agents.producer.note = 'Checking frames for glitches';
			ev('producer', 'note', 'Render done. Final frame check');
		});
		at(42000, () => {
			s.stage = 'your-ok';
			s.agents.producer = agent('waiting', 'Your turn: watch it and decide');
			ev('producer', 'finish', 'Upload info written for YouTube, TikTok, Instagram');
			ev('producer', 'ask', 'The Short is ready for your OK');
			s.output = output();
			s.waitingForYou = true;
		});
	}

	function afterApprove() {
		if (!s) return;
		at(1200, () => {
			ev('you', 'finish', 'Approved');
			ev('team', 'finish', 'Done for today. Upload it yourself whenever you like.');
			s.waitingForYou = false;
			s.stage = 'done';
			s.agents.producer = agent('done', 'Done');
		});
	}

	function afterChanges(text) {
		if (!s) return;
		const t0 = 1600;
		at(t0, () => {
			ev('you', 'change', text || 'Asked for changes');
			s.waitingForYou = false;
			s.stage = 'edit';
			set('producer', 'idle', '');
			set('judge', 'idle', '');
			set('editor', 'working', 'Applying your notes');
			use(8, 790);
		});
		at(t0 + 4200, () => {
			set('editor', 'done', 'v3 edited');
			s.stage = 'judge';
			set('judge', 'working', 'Scoring v3, blind');
			use(9, 880);
		});
		at(t0 + 7600, () => {
			s.rounds.push({round: 3, score: 9, verdict: 'pass', why: 'Your notes made the ending hit harder.'});
			ev('judge', 'ladder', 'Round 3: 9/10, up the ladder');
			set('judge', 'done', 'Passed at 9');
			s.stage = 'voice';
			set('producer', 'working', 'Re-recording the last line');
		});
		at(t0 + 12600, () => {
			s.stage = 'render';
			s.agents.producer.note = 'Re-rendering';
		});
		at(t0 + 16600, () => {
			s.stage = 'your-ok';
			s.agents.producer = agent('waiting', 'Your turn again');
			ev('producer', 'ask', 'Changes made: ready for your OK');
			s.waitingForYou = true;
		});
	}

	function stop(keep) {
		timers.forEach(clearTimeout);
		timers = [];
		if (!keep) { s = null; board.reset(); }
	}

	return {play, stop, afterApprove, afterChanges};
})();
window.Demo = Demo;
