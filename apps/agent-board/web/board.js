/* Agent Board: the motherboard snakes-and-ladders view of the agent team.
 * Swift calls board.init(opts) once, then board.setState(state, meta) whenever
 * state.json changes (state follows src/team/state.ts TeamState, or null when
 * there is no run). The page posts {type: 'approve' | 'changes' | ...} back. */
'use strict';

const board = (() => {
	const NS = 'http://www.w3.org/2000/svg';
	const STAGES = ['research', 'write', 'edit', 'judge', 'voice', 'blender', 'render', 'check', 'your-ok', 'done'];
	const STAGE_LABEL = {research: 'RESEARCH', write: 'WRITE', edit: 'EDIT', judge: 'JUDGE', voice: 'VOICE', blender: 'BLENDER', render: 'RENDER', check: 'CHECK', 'your-ok': 'YOUR OK', done: 'DONE'};
	const STAGE_GLYPH = {research: '?', write: '✎', edit: '✂', judge: '★', voice: '♪', blender: '◈', render: '▶', check: '✓', 'your-ok': '◉', done: '✦'};
	const SQ = {
		research: [120, 600], write: [300, 600], edit: [480, 600], judge: [660, 600],
		check: [280, 340], render: [490, 340], blender: [650, 340], voice: [870, 340],
		'your-ok': [280, 130], done: [560, 130],
	};
	const HALF = 42;
	const AGENTS = {
		researcher: {color: '#2de2e6', name: 'RESEARCHER', seat: [118, 518], stages: ['research'], glyphs: ['?', '!', '%']},
		writer: {color: '#ff4fd8', name: 'WRITER', seat: [298, 518], stages: ['write'], glyphs: ['A', 'a', '¶']},
		editor: {color: '#ffb23f', name: 'EDITOR', seat: [478, 518], stages: ['edit'], glyphs: ['✂', '~', '✗']},
		judge: {color: '#a98bff', name: 'JUDGE', seat: [632, 518], stages: ['judge'], glyphs: ['★', '9', '?']},
		producer: {color: '#b6ff3b', name: 'PRODUCER', seat: [880, 252], stages: ['voice', 'blender', 'render', 'check', 'your-ok', 'done'], glyphs: ['♪', '▶', '◆']},
	};
	const AGENT_IDS = Object.keys(AGENTS);
	const WHO_COLOR = {...Object.fromEntries(AGENT_IDS.map((id) => [id, AGENTS[id].color])), you: '#ffffff', team: '#7d8ca3'};
	const KIND_MARK = {start: '▶', finish: '✓', ladder: '⇡', snake: '∿', note: '·', error: '!', ask: '?', change: '✎'};

	const $ = (s) => document.querySelector(s);
	const svg = $('#board');
	const L = {};
	let opts = {projectPath: '', today: ''};
	let cur = null;
	let curMeta = {};
	let first = true;
	let tokenStage = null;
	let tokenPos = [0, 0];
	const seenEvents = new Set();
	let seenRounds = 0;
	let partyFired = null;

	function el(tag, attrs, parent) {
		const e = document.createElementNS(NS, tag);
		if (attrs) for (const k in attrs) e.setAttribute(k, attrs[k]);
		if (parent) parent.appendChild(e);
		return e;
	}
	function txt(attrs, text, parent) {
		const e = el('text', attrs, parent);
		e.textContent = text;
		return e;
	}
	function post(msg) {
		try { window.webkit.messageHandlers.board.postMessage(msg); } catch (e) { console.log('post', msg); }
	}
	function rng(seed) {
		return () => {
			seed = (seed + 0x6D2B79F5) | 0;
			let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
			t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
			return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
		};
	}
	const lerp = (a, b, t) => a + (b - a) * t;
	const easeInOut = (t) => (t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);

	// ------------------------------------------------------------ frame loop

	const tickers = new Set();
	function frame(t) {
		for (const f of [...tickers]) f(t);
		requestAnimationFrame(frame);
	}
	requestAnimationFrame(frame);
	function tween(ms, fn) {
		return new Promise((resolve) => {
			// A hidden page gets no animation frames: jump to the end instead of stalling.
			if (document.hidden) { fn(1); resolve(); return; }
			const start = performance.now();
			const f = (t) => {
				const p = Math.max(0, Math.min(1, (t - start) / ms));
				fn(p);
				if (p >= 1) { tickers.delete(f); resolve(); }
			};
			tickers.add(f);
		});
	}
	const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

	/** Hops a mover along a polyline: little parabolic jumps with squash and stretch. */
	async function hopAlong(mover, pts, {hopLen = 46, hopMs = 230, height = 15, alive = () => true} = {}) {
		for (let k = 1; k < pts.length; k++) {
			const [x0, y0] = pts[k - 1];
			const [x1, y1] = pts[k];
			const d = Math.hypot(x1 - x0, y1 - y0);
			if (d < 0.5) continue;
			if (mover.face) mover.face(x1 < x0 - 2 ? -1 : 1);
			const n = Math.max(1, Math.round(d / hopLen));
			for (let h = 0; h < n; h++) {
				if (!alive()) return false;
				const a = h / n;
				const b = (h + 1) / n;
				await tween(hopMs, (p) => {
					const t = lerp(a, b, easeInOut(p));
					const lift = height * 4 * p * (1 - p);
					const sq = p < .18 ? 1 - (.18 - p) * 1.1 : p > .82 ? 1 - (p - .82) * 1.1 : 1.05;
					mover.set(lerp(x0, x1, t), lerp(y0, y1, t), lift, sq);
				});
			}
		}
		return true;
	}

	// ------------------------------------------------------------ the board art

	function buildBoard() {
		const defs = el('defs', null, svg);
		defs.innerHTML = `
			<pattern id="dots" width="20" height="20" patternUnits="userSpaceOnUse"><circle cx="10" cy="10" r="1" fill="#143326"/></pattern>
			<filter id="glow" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="3.5" result="b"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
			<filter id="softglow" x="-100%" y="-100%" width="300%" height="300%"><feGaussianBlur stdDeviation="6"/></filter>
			<radialGradient id="vignette" cx="50%" cy="48%" r="72%"><stop offset="62%" stop-color="#000" stop-opacity="0"/><stop offset="100%" stop-color="#000" stop-opacity=".6"/></radialGradient>`;
		for (const name of ['bg', 'decor', 'regions', 'chips', 'traces', 'squares', 'snakes', 'ladder', 'labels', 'seats', 'agents', 'token', 'fx']) {
			L[name] = el('g', {class: 'layer-' + name}, svg);
		}

		// PCB
		el('rect', {x: 6, y: 6, width: 988, height: 788, rx: 22, fill: '#061510', stroke: '#123526', 'stroke-width': 2}, L.bg);
		el('rect', {x: 6, y: 6, width: 988, height: 788, rx: 22, fill: 'url(#dots)'}, L.bg);
		el('rect', {x: 6, y: 6, width: 988, height: 788, rx: 22, fill: 'url(#vignette)'}, L.bg);
		for (const [x, y] of [[28, 28], [972, 28], [28, 772], [972, 772]]) {
			el('circle', {cx: x, cy: y, r: 10, fill: '#020604', stroke: '#b9853f', 'stroke-width': 3, opacity: .8}, L.bg);
		}

		buildDecor();

		// regions
		el('rect', {x: 34, y: 430, width: 728, height: 276, rx: 30, class: 'region'}, L.regions);
		const cl = el('g', {transform: 'translate(58 694) rotate(-90)'}, L.regions);
		txt({x: 0, y: 0, class: 'region-label'}, 'CLOUD', cl);
		txt({x: 74, y: -1, class: 'region-sub'}, 'overnight · writes + judges', cl);

		// chips
		chip(400, 262, 345, 160, 'GPU', {sub: 'renders on the Mac', color: '#2de2e6'});
		for (let i = 0; i < 6; i++) el('rect', {x: 412 + i * 8, y: 396, width: 4, height: 18, rx: 1, class: 'fin'}, L.chips);
		chip(806, 268, 128, 146, 'AUDIO', {color: '#b6ff3b', pins: 'lr'});
		ram(160, 284, 242, 114);
		chip(170, 40, 220, 182, 'CPU', {sub: '= YOU', color: '#ff3df2'});
		port(492, 66, 136, 128);

		// little extras: power LED, clock crystal, capacitors, silkscreen
		el('circle', {cx: 62, cy: 70, r: 6, class: 'pwr-led', filter: 'url(#glow)'}, L.chips);
		txt({x: 76, y: 74, class: 'silk'}, 'PWR', L.chips);
		txt({x: 52, y: 96, class: 'silk', 'font-size': 9}, 'MAC AWAKE', L.chips);
		el('rect', {x: 690, y: 112, width: 96, height: 30, rx: 15, fill: '#121820', stroke: '#8a96a8', 'stroke-width': 2}, L.chips);
		L.clock = txt({x: 738, y: 132, class: 'clock-text', 'text-anchor': 'middle'}, '--:--:--', L.chips);
		txt({x: 690, y: 104, class: 'silk'}, 'CLK', L.chips);
		for (const [x, y] of [[84, 196], [84, 262], [84, 328]]) {
			el('circle', {cx: x, cy: y, r: 19, class: 'cap-top'}, L.chips);
			el('path', {d: `M${x - 13} ${y - 8} A 15 15 0 0 1 ${x + 13} ${y - 8}`, class: 'cap-mark'}, L.chips);
		}
		txt({x: 690, y: 62, class: 'silk big'}, 'OUTRUN PHYSICS', L.chips);
		txt({x: 690, y: 82, class: 'silk'}, 'AGENT BOARD · REV 1.0', L.chips);

		// legend (bottom right)
		const lg = el('g', null, L.chips);
		el('rect', {x: 788, y: 578, width: 186, height: 96, rx: 10, fill: '#050c09', stroke: '#173f2e', 'stroke-width': 1.5}, lg);
		txt({x: 800, y: 600, class: 'silk legend', fill: '#ffd166'}, 'LADDER  pass, 9+', lg);
		txt({x: 800, y: 621, class: 'silk legend', fill: '#ff3df2'}, 'SNAKE   rewrite', lg);
		txt({x: 800, y: 642, class: 'silk legend', fill: '#ff6a3d'}, 'LONG    drop idea', lg);
		txt({x: 800, y: 663, class: 'silk legend'}, 'max 3 rounds', lg);
		txt({x: 968, y: 782, class: 'silk', 'text-anchor': 'end'}, 'SNAKES & LADDERS · ONE SHORT A DAY', L.chips);

		buildTraces();
		buildSquares();
		buildSnakes();
		buildLadder();
		buildSeats();
		buildToken();
		for (const id of AGENT_IDS) buildAgent(id);
	}

	function drawCloudIcon(parent, x, y) {
		el('path', {d: `M${x - 10} ${y + 2} a7 7 0 0 1 3 -13 a9 9 0 0 1 17 -2 a7 7 0 0 1 6 13 z`, fill: 'none', stroke: '#2de2e6', 'stroke-width': 2}, parent);
	}

	function buildDecor() {
		const r = rng(20261203);
		const g = L.decor;
		const dirs = [[1, 0], [0, 1], [-1, 0], [0, -1], [1, 1], [-1, 1], [1, -1], [-1, -1]];
		for (let i = 0; i < 70; i++) {
			let x = 20 + Math.round(r() * 48) * 20;
			let y = 20 + Math.round(r() * 38) * 20;
			let d = dirs[Math.floor(r() * 4)];
			const pts = [[x, y]];
			const segs = 2 + Math.floor(r() * 4);
			for (let s = 0; s < segs; s++) {
				const len = (2 + Math.floor(r() * 6)) * 20;
				x = Math.max(24, Math.min(976, x + d[0] * len));
				y = Math.max(24, Math.min(776, y + d[1] * len));
				pts.push([x, y]);
				// 45-degree bends, PCB style
				const turn = r() < .5 ? 1 : -1;
				const idx = dirs.findIndex((v) => v[0] === d[0] && v[1] === d[1]);
				const order = [0, 4, 1, 5, 2, 6, 3, 7]; // clockwise-ish ring
				const pos = order.indexOf(idx);
				d = dirs[order[(pos + turn + 8) % 8]];
			}
			const cu = r() < .3;
			el('polyline', {points: pts.map((p) => p.join(',')).join(' '), class: 'decor-trace' + (cu ? ' cu' : '')}, g);
			const [ex, ey] = pts[pts.length - 1];
			el('circle', {cx: ex, cy: ey, r: 4, class: 'via' + (cu ? ' cu' : '')}, g);
			el('circle', {cx: pts[0][0], cy: pts[0][1], r: 3.2, class: 'via' + (cu ? ' cu' : '')}, g);
		}
		// SMD resistors and caps
		for (let i = 0; i < 38; i++) {
			const x = 30 + r() * 940;
			const y = 30 + r() * 740;
			const vert = r() < .5;
			const w = vert ? 8 : 16;
			const h = vert ? 16 : 8;
			el('rect', {x: x - w / 2, y: y - h / 2, width: w, height: h, rx: 1.5, class: 'smd'}, g);
			if (vert) {
				el('rect', {x: x - 4, y: y - 8, width: 8, height: 3, class: 'smd-pad'}, g);
				el('rect', {x: x - 4, y: y + 5, width: 8, height: 3, class: 'smd-pad'}, g);
			} else {
				el('rect', {x: x - 8, y: y - 4, width: 3, height: 8, class: 'smd-pad'}, g);
				el('rect', {x: x + 5, y: y - 4, width: 3, height: 8, class: 'smd-pad'}, g);
			}
		}
	}

	function chip(x, y, w, h, label, {sub = null, color = '#2de2e6', pins = 'all'} = {}) {
		const g = el('g', {class: 'chip'}, L.chips);
		const step = 14;
		if (pins === 'all') {
			for (let px = x + 14; px < x + w - 8; px += step) {
				el('rect', {x: px - 3, y: y - 7, width: 6, height: 8, rx: 1, class: 'pin'}, g);
				el('rect', {x: px - 3, y: y + h - 1, width: 6, height: 8, rx: 1, class: 'pin'}, g);
			}
		}
		for (let py = y + 14; py < y + h - 8; py += step) {
			el('rect', {x: x - 7, y: py - 3, width: 8, height: 6, rx: 1, class: 'pin'}, g);
			el('rect', {x: x + w - 1, y: py - 3, width: 8, height: 6, rx: 1, class: 'pin'}, g);
		}
		el('rect', {x, y, width: w, height: h, rx: 8, class: 'chip-body'}, g);
		el('rect', {x: x + 4, y: y + 4, width: w - 8, height: h - 8, rx: 6, class: 'chip-inner', stroke: color}, g);
		el('circle', {cx: x + w - 12, cy: y + h - 12, r: 3.5, class: 'chip-notch'}, g);
		txt({x: x + 10, y: y + 20, class: 'chip-label', fill: color}, label, g);
		if (sub) txt({x: x + 14 + label.length * 11, y: y + 19, class: 'chip-sub'}, sub, g);
		return g;
	}

	function ram(x, y, w, h) {
		const g = el('g', {class: 'chip'}, L.chips);
		el('rect', {x, y, width: w, height: h, rx: 5, fill: '#0f1a2a', stroke: '#2a3a55', 'stroke-width': 1.5}, g);
		for (let i = 0; i < 4; i++) el('rect', {x: x + 8 + i * 15, y: y + 26, width: 11, height: 18, rx: 1.5, fill: '#161d29', stroke: '#2a3443'}, g);
		for (let i = 0; i < 4; i++) el('rect', {x: x + w - 68 + i * 15, y: y + 26, width: 11, height: 18, rx: 1.5, fill: '#161d29', stroke: '#2a3443'}, g);
		for (let px = x + 6; px < x + w - 6; px += 7) el('rect', {x: px, y: y + h - 9, width: 4, height: 8, rx: 1, class: 'gold-finger'}, g);
		txt({x: x + 8, y: y + 17, class: 'chip-label', fill: '#ffd166'}, 'RAM', g);
	}

	function port(x, y, w, h) {
		const g = el('g', {class: 'chip'}, L.chips);
		el('rect', {x, y, width: w, height: h, rx: 14, fill: '#1a222e', stroke: '#8a96a8', 'stroke-width': 2}, g);
		el('rect', {x: x + 6, y: y + 6, width: w - 12, height: h - 12, rx: 10, fill: '#0b1018', stroke: '#3a4658'}, g);
		txt({x: x + w / 2, y: y - 8, class: 'chip-label', fill: '#3dffa0', 'text-anchor': 'middle'}, 'OUT', g);
	}

	// main path traces between squares (judge -> voice is the ladder)
	const segs = [];
	function buildTraces() {
		for (let i = 0; i < STAGES.length - 1; i++) {
			const a = STAGES[i];
			const b = STAGES[i + 1];
			if (a === 'judge') { segs.push(null); continue; }
			const [x0, y0] = SQ[a];
			const [x1, y1] = SQ[b];
			const d = `M${x0} ${y0} L${x1} ${y1}`;
			const g = el('g', {class: 'seg'}, L.traces);
			el('path', {d, class: 'trace-base'}, g);
			el('path', {d, class: 'trace-core'}, g);
			el('path', {d, class: 'trace-pulse'}, g);
			segs.push(g);
		}
	}

	const squares = {};
	const sqLabels = {};
	function buildSquares() {
		STAGES.forEach((st, i) => {
			const [cx, cy] = SQ[st];
			const g = el('g', {class: `square st-${st}`, transform: `translate(${cx} ${cy})`}, L.squares);
			el('rect', {x: -51, y: -51, width: 102, height: 102, rx: 17, class: 'halo'}, g);
			el('rect', {x: -HALF, y: -HALF, width: HALF * 2, height: HALF * 2, rx: 12, class: 'base'}, g);
			// corner pads
			for (const [px, py] of [[-HALF + 7, -HALF + 7], [HALF - 7, -HALF + 7], [-HALF + 7, HALF - 7], [HALF - 7, HALF - 7]]) {
				el('circle', {cx: px, cy: py, r: 2.2, fill: '#b9853f', opacity: .55}, g);
			}
			txt({x: -HALF + 13, y: -HALF + 22, class: 'num'}, String(i + 1).padStart(2, '0'), g);
			txt({x: 0, y: 2, class: 'glyph'}, STAGE_GLYPH[st], g);
			const tick = el('g', {class: 'tick'}, g);
			el('circle', {cx: HALF - 13, cy: -HALF + 14, r: 7, fill: '#2b8f92'}, tick);
			el('path', {d: `M${HALF - 17} ${-HALF + 14} l3 3 l5 -6`, fill: 'none', stroke: '#031a1b', 'stroke-width': 2, 'stroke-linecap': 'round'}, tick);
			squares[st] = g;
			sqLabels[st] = txt({x: cx, y: cy + HALF + 17, class: 'sq-label'}, STAGE_LABEL[st], L.labels);
		});
	}

	// ladder from judge (bottom) up to voice
	const LADDER = {A: [688, 566], B: [842, 372], rungs: 9};
	let ladderG;
	function buildLadder() {
		const [ax, ay] = LADDER.A;
		const [bx, by] = LADDER.B;
		const len = Math.hypot(bx - ax, by - ay);
		const ux = (bx - ax) / len;
		const uy = (by - ay) / len;
		const nx = -uy * 12;
		const ny = ux * 12;
		ladderG = el('g', {class: 'ladder'}, L.ladder);
		el('line', {x1: ax, y1: ay, x2: bx, y2: by, class: 'ladder-glow'}, ladderG);
		const n = LADDER.rungs;
		for (let i = 0; i <= n; i++) {
			const t = (i + .5) / (n + 1);
			const x = lerp(ax, bx, t);
			const y = lerp(ay, by, t);
			el('line', {x1: x + nx, y1: y + ny, x2: x - nx, y2: y - ny, class: 'ladder-rung'}, ladderG);
		}
		el('line', {x1: ax + nx, y1: ay + ny, x2: bx + nx, y2: by + ny, class: 'ladder-rail'}, ladderG);
		el('line', {x1: ax - nx, y1: ay - ny, x2: bx - nx, y2: by - ny, class: 'ladder-rail'}, ladderG);
		txt({x: 790, y: 500, class: 'ladder-tag', transform: 'rotate(-52 790 500)'}, '9+ PASS', ladderG);
	}

	// snakes: tapered bodies made of discs, wiggling a little all the time
	const SNAKES = {};
	function buildSnakes() {
		SNAKES.drop = makeSnake('drop', [698, 652], [112, 652], {sag: 122, envPow: .5, waves: 3, amp: 14, c1: '#ff6a3d', c2: '#7a2410', n: 92});
		SNAKES.rewrite = makeSnake('rewrite', [636, 650], [500, 650], {sag: 44, waves: 1.5, amp: 9, c1: '#ff3df2', c2: '#6c1270', n: 44});
	}
	function makeSnake(id, A, B, {sag, waves, amp, c1, c2, n, envPow = 1, label, labelAt}) {
		const g = el('g', {class: `snake snake-${id}`}, L.snakes);
		const dx = B[0] - A[0];
		const dy = B[1] - A[1];
		const len = Math.hypot(dx, dy);
		const px = -dy / len;
		const py = dx / len;
		const base = [];
		for (let i = 0; i < n; i++) {
			const t = i / (n - 1);
			const env = Math.pow(Math.sin(Math.PI * t), envPow);
			const w = amp * Math.sin(2 * Math.PI * waves * t) * (.35 + .65 * env);
			base.push([A[0] + dx * t + px * w, A[1] + dy * t + sag * env + py * w]);
		}
		const normals = base.map((p, i) => {
			const a = base[Math.max(0, i - 1)];
			const b = base[Math.min(n - 1, i + 1)];
			const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
			return [-(b[1] - a[1]) / l, (b[0] - a[0]) / l];
		});
		const discs = [];
		for (let i = n - 1; i >= 0; i--) {
			const t = i / (n - 1);
			const r = lerp(11, 3, Math.pow(t, .9));
			const fill = Math.floor(i / 3) % 2 === 0 ? c1 : c2;
			discs[i] = el('circle', {cx: base[i][0], cy: base[i][1], r, fill}, g);
		}
		// head
		const head = el('g', null, g);
		const [hx, hy] = base[0];
		const ang = Math.atan2(base[0][1] - base[3][1], base[0][0] - base[3][0]) * 180 / Math.PI;
		const hg = el('g', {transform: `translate(${hx} ${hy}) rotate(${ang})`}, head);
		el('path', {d: 'M8 0 L16 -3 M8 0 L16 3 M0 0 L8 0', class: 'snake-tongue', transform: 'translate(12 0)'}, hg);
		el('ellipse', {cx: 2, cy: 0, rx: 15, ry: 12, fill: c1}, hg);
		el('circle', {cx: 6, cy: -6, r: 4, class: 'snake-eye'}, hg);
		el('circle', {cx: 6, cy: 6, r: 4, class: 'snake-eye'}, hg);
		el('circle', {cx: 7.5, cy: -6, r: 2, class: 'snake-pupil'}, hg);
		el('circle', {cx: 7.5, cy: 6, r: 2, class: 'snake-pupil'}, hg);
		if (label) txt({x: labelAt[0], y: labelAt[1], class: 'snake-tag', fill: c1}, label, g);
		const sn = {g, base, normals, discs, head: hg, cur: base.map((p) => p.slice()), excite: 0, phase: Math.random() * 10, ang, n};
		tickers.add((t) => {
			const k = .8 + sn.excite * 5;
			const speed = .0026 + sn.excite * .006;
			for (let i = 0; i < n; i++) {
				const u = i / (n - 1);
				const w = k * Math.sin(t * speed + sn.phase - u * 14) * (.25 + u);
				const x = base[i][0] + normals[i][0] * w;
				const y = base[i][1] + normals[i][1] * w;
				sn.cur[i][0] = x;
				sn.cur[i][1] = y;
				discs[i].setAttribute('cx', x.toFixed(1));
				discs[i].setAttribute('cy', y.toFixed(1));
			}
			hg.setAttribute('transform', `translate(${sn.cur[0][0].toFixed(1)} ${sn.cur[0][1].toFixed(1)}) rotate(${ang})`);
		});
		sn.pointAt = (u) => {
			const f = u * (n - 1);
			const i = Math.min(n - 2, Math.floor(f));
			const fr = f - i;
			return [lerp(sn.cur[i][0], sn.cur[i + 1][0], fr), lerp(sn.cur[i][1], sn.cur[i + 1][1], fr)];
		};
		return sn;
	}

	function buildSeats() {
		for (const id of AGENT_IDS) {
			const {seat: [x, y], color, name} = AGENTS[id];
			const g = el('g', {transform: `translate(${x} ${y})`}, L.seats);
			el('rect', {x: -27, y: -4, width: 54, height: 9, rx: 3, class: 'seat-socket'}, g);
			for (let i = -22; i <= 22; i += 7) el('rect', {x: i - 1.5, y: 5, width: 3, height: 3, class: 'seat-pin'}, g);
			txt({x: 0, y: 18, class: 'seat-name', fill: color}, name, g);
		}
	}

	// ------------------------------------------------------------ the script token

	let tokenG;
	let tokenMover;
	function buildToken() {
		tokenG = el('g', {id: 'token', opacity: 0}, L.token);
		const lift = el('g', null, tokenG);
		const bob = el('g', {class: 'tk-bob'}, lift);
		el('circle', {r: 19, class: 'tk-glow', filter: 'url(#softglow)'}, bob);
		el('rect', {x: -10, y: -13, width: 20, height: 26, rx: 2.5, fill: '#f6f3ff', stroke: '#ff3df2', 'stroke-width': 2}, bob);
		el('path', {d: 'M4 -13 L10 -7 L4 -7 Z', fill: '#ffb8f6'}, bob);
		for (let i = 0; i < 4; i++) el('rect', {x: -6, y: -6 + i * 4.5, width: i === 3 ? 7 : 12, height: 2, rx: 1, fill: '#7b5ce0'}, bob);
		tokenMover = {
			set(x, y, l = 0, sq = 1) {
				tokenPos = [x, y];
				tokenG.setAttribute('transform', `translate(${x.toFixed(1)} ${y.toFixed(1)})`);
				lift.setAttribute('transform', `translate(0 ${(-l).toFixed(1)}) scale(${(1 + (1 - sq) * .7).toFixed(3)} ${sq.toFixed(3)})`);
			},
		};
	}
	const tokenSpot = (st) => [SQ[st][0] + 30, SQ[st][1] - 28];

	// ------------------------------------------------------------ agents

	const agents = {};
	function buildAgent(id) {
		const def = AGENTS[id];
		const c = def.color;
		const g = el('g', {class: `agent a-${id} idle`}, L.agents);
		const shadow = el('ellipse', {cx: 0, cy: 0, rx: 17, ry: 4.5, class: 'shadow'}, g);
		const squash = el('g', null, g);
		const facing = el('g', null, squash);
		const bob = el('g', {class: 'bob'}, facing);

		// legs + feet
		el('rect', {x: -11, y: -13, width: 7, height: 12, rx: 3, fill: '#273041'}, bob);
		el('rect', {x: 4, y: -13, width: 7, height: 12, rx: 3, fill: '#273041'}, bob);
		el('rect', {x: -14, y: -4, width: 11, height: 5, rx: 2.5, fill: c}, bob);
		el('rect', {x: 3, y: -4, width: 11, height: 5, rx: 2.5, fill: c}, bob);
		// body
		el('rect', {x: -16, y: -38, width: 32, height: 27, rx: 9, fill: c}, bob);
		el('rect', {x: -9, y: -32, width: 18, height: 12, rx: 3, fill: '#0b1020', opacity: .85}, bob);
		el('circle', {cx: -4, cy: -26, r: 2, fill: '#ff3df2', class: 'antenna'}, bob);
		el('circle', {cx: 3, cy: -26, r: 2, fill: '#3dffa0'}, bob);
		// left arm
		el('rect', {x: -22, y: -35, width: 7, height: 15, rx: 3.5, fill: c}, bob);

		// head
		const head = el('g', {class: 'head'}, bob);
		const eyes = el('g', {class: 'eyes'}, head);
		const open = el('g', {class: 'eyes-open'}, eyes);
		const closed = el('g', {class: 'eyes-closed'}, eyes);
		const happy = el('g', {class: 'eyes-happy'}, eyes);
		const xx = el('g', {class: 'eyes-x'}, eyes);
		const eyeLine = {fill: 'none', stroke: '#7ffcff', 'stroke-width': 2.4, 'stroke-linecap': 'round'};
		if (id === 'researcher') {
			// round head with one big lens eye
			head.insertBefore(el('circle', {cx: 0, cy: -55, r: 18, fill: c}), eyes);
			head.insertBefore(el('circle', {cx: 0, cy: -55, r: 12.5, fill: '#0a0f1e'}), eyes);
			el('circle', {cx: 0, cy: -55, r: 7, fill: '#e9fdff'}, open);
			el('circle', {cx: 1.5, cy: -55, r: 3.5, fill: '#08343a'}, open);
			el('circle', {cx: 3, cy: -57, r: 1.2, fill: '#fff'}, open);
			el('path', {d: 'M-7 -54 q7 5 14 0', ...eyeLine}, closed);
			el('path', {d: 'M-7 -53 q7 -7 14 0', ...eyeLine}, happy);
			el('path', {d: 'M-5 -59 l10 8 M5 -59 l-10 8', ...eyeLine, stroke: '#ff4d6d'}, xx);
		} else {
			head.insertBefore(el('rect', {x: -19, y: -70, width: 38, height: 31, rx: 10, fill: c}), eyes);
			head.insertBefore(el('rect', {x: -14, y: -65, width: 28, height: 20, rx: 6, fill: '#0a0f1e'}), eyes);
			el('rect', {x: -9, y: -60, width: 6, height: 9, rx: 3, fill: '#7ffcff'}, open);
			el('rect', {x: 3, y: -60, width: 6, height: 9, rx: 3, fill: '#7ffcff'}, open);
			el('path', {d: 'M-10 -55 q3.5 3 7 0 M3 -55 q3.5 3 7 0', ...eyeLine}, closed);
			el('path', {d: 'M-10 -53 q3.5 -6 7 0 M3 -53 q3.5 -6 7 0', ...eyeLine}, happy);
			el('path', {d: 'M-9 -60 l6 7 M-3 -60 l-6 7 M3 -60 l6 7 M9 -60 l-6 7', ...eyeLine, stroke: '#ff4d6d'}, xx);
		}
		const topY = id === 'researcher' ? -73 : -70;
		// accessories
		if (id === 'writer') {
			el('ellipse', {cx: -3, cy: -71, rx: 17, ry: 5.5, fill: '#5d1f72'}, head);
			el('circle', {cx: -3, cy: -77, r: 3, fill: '#5d1f72'}, head);
		} else if (id === 'editor') {
			el('path', {d: 'M-20 -68 L20 -68 L27 -61 L-27 -61 Z', fill: '#1fd18b', opacity: .92}, head);
		} else if (id === 'judge') {
			for (const [x, y] of [[-12, -71], [-4, -73], [4, -73], [12, -71], [-20, -63], [20, -63], [-21, -55], [21, -55], [-20, -47], [20, -47]]) {
				el('circle', {cx: x, cy: y, r: 5, fill: '#ece8ff'}, head);
			}
		} else if (id === 'producer') {
			el('path', {d: 'M-21 -56 A21 21 0 0 1 21 -56', fill: 'none', stroke: '#1a1f2a', 'stroke-width': 4.5}, head);
			el('rect', {x: -25, y: -62, width: 8, height: 15, rx: 3, fill: '#1a1f2a', stroke: c, 'stroke-width': 1.5}, head);
			el('rect', {x: 17, y: -62, width: 8, height: 15, rx: 3, fill: '#1a1f2a', stroke: c, 'stroke-width': 1.5}, head);
		}
		if (id !== 'judge' && id !== 'writer') {
			el('line', {x1: 0, y1: topY, x2: 0, y2: topY - 9, stroke: c, 'stroke-width': 2}, head);
			el('circle', {cx: 0, cy: topY - 11, r: 3.2, fill: '#fff', class: 'antenna'}, head);
		}

		// right arm + prop
		const prop = el('g', {class: 'prop'}, bob);
		el('rect', {x: 15, y: -35, width: 7, height: 15, rx: 3.5, fill: c}, prop);
		let scoreText = null;
		if (id === 'researcher') {
			el('line', {x1: 20, y1: -22, x2: 25, y2: -29, stroke: '#9b6b33', 'stroke-width': 4, 'stroke-linecap': 'round'}, prop);
			el('circle', {cx: 31, cy: -36, r: 9, fill: 'rgba(130,240,255,.28)', stroke: '#e3ecff', 'stroke-width': 3}, prop);
			el('path', {d: 'M27 -40 q3 -3 7 -2', fill: 'none', stroke: '#fff', 'stroke-width': 1.6, 'stroke-linecap': 'round'}, prop);
		} else if (id === 'writer') {
			el('rect', {x: 22, y: -42, width: 15, height: 19, rx: 1.5, fill: '#fafaff', transform: 'rotate(8 29 -32)'}, prop);
			for (let i = 0; i < 3; i++) el('line', {x1: 25, y1: -37 + i * 4.5, x2: 34, y2: -36 + i * 4.5, stroke: '#9aa3c0', 'stroke-width': 1.3}, prop);
			el('line', {x1: 19, y1: -22, x2: 31, y2: -40, stroke: '#ff4fd8', 'stroke-width': 4, 'stroke-linecap': 'round'}, prop);
			el('circle', {cx: 19, cy: -22, r: 1.8, fill: '#222'}, prop);
		} else if (id === 'editor') {
			el('line', {x1: 18, y1: -22, x2: 32, y2: -40, stroke: '#ff3030', 'stroke-width': 5, 'stroke-linecap': 'round'}, prop);
			el('line', {x1: 28, y1: -35, x2: 33, y2: -41.5, stroke: '#ffd2d2', 'stroke-width': 5.4, 'stroke-linecap': 'round'}, prop);
			el('circle', {cx: 17.6, cy: -21.4, r: 1.8, fill: '#7a0000'}, prop);
		} else if (id === 'judge') {
			el('line', {x1: 22, y1: -22, x2: 24, y2: -32, stroke: '#9b6b33', 'stroke-width': 3, 'stroke-linecap': 'round'}, prop);
			el('rect', {x: 13, y: -58, width: 23, height: 27, rx: 3.5, fill: '#fff', stroke: '#a98bff', 'stroke-width': 2}, prop);
			scoreText = txt({x: 24.5, y: -38, 'text-anchor': 'middle', 'font-size': 17, 'font-weight': 900, fill: '#2b1d6b'}, '–', prop);
		} else if (id === 'producer') {
			el('rect', {x: 17, y: -38, width: 24, height: 17, rx: 2, fill: '#1a1a1a', stroke: '#eaeaea', 'stroke-width': 1.4}, prop);
			el('line', {x1: 21, y1: -30, x2: 37, y2: -30, stroke: '#666', 'stroke-width': 1}, prop);
			const arm = el('g', {class: 'clap-arm'}, prop);
			el('rect', {x: 17, y: -44, width: 24, height: 6, rx: 1, fill: '#f2f2f2'}, arm);
			for (let i = 0; i < 4; i++) el('path', {d: `M${19 + i * 6} -44 l4 0 l-3 6 l-4 0 z`, fill: '#111'}, arm);
		}

		// fx (not flipped)
		const fx = el('g', null, g);
		const zTop = topY - 8;
		txt({x: 14, y: zTop, class: 'z z1', 'font-size': 11}, 'z', fx);
		txt({x: 20, y: zTop - 8, class: 'z z2', 'font-size': 14}, 'z', fx);
		txt({x: 27, y: zTop - 17, class: 'z z3', 'font-size': 17}, 'Z', fx);
		def.glyphs.forEach((gl, i) => {
			const t = txt({x: -22 + i * 20, y: topY - 6, class: `glyph-fx gf${i + 1}`, fill: c, 'font-size': 13}, gl, fx);
			t.style.setProperty('--dx', `${(i - 1) * 8}px`);
		});
		const done = el('g', {class: 'donemark'}, fx);
		el('circle', {cx: 16, cy: topY - 4, r: 8, fill: '#3dffa0'}, done);
		el('path', {d: `M12 ${topY - 4} l3 3 l5 -6`, fill: 'none', stroke: '#032015', 'stroke-width': 2.2, 'stroke-linecap': 'round'}, done);
		const fail = el('g', {class: 'failmark'}, fx);
		el('circle', {cx: 16, cy: topY - 4, r: 8, fill: '#ff4d6d'}, fail);
		txt({x: 16, y: topY, 'text-anchor': 'middle', 'font-size': 12, 'font-weight': 900, fill: '#fff'}, '!', fail);
		const bubble = el('g', {class: 'bubble'}, fx);
		const bubbleBox = el('rect', {x: -60, y: topY - 40, width: 120, height: 24, rx: 12, class: 'bubble-box'}, bubble);
		const bubbleTail = el('path', {d: `M-5 ${topY - 17} L0 ${topY - 9} L5 ${topY - 17} Z`, class: 'bubble-box'}, bubble);
		const bubbleText = txt({x: 0, y: topY - 24, 'text-anchor': 'middle', class: 'bubble-text'}, '', bubble);

		const A = {
			id, g, facing, squash, shadow, scoreText, bubble, bubbleBox, bubbleText, bubbleTail, topY,
			pos: def.seat.slice(), targetKey: null, atStage: null, walkId: 0,
		};
		A.mover = {
			set(x, y, l = 0, sq = 1) {
				A.pos = [x, y];
				g.setAttribute('transform', `translate(${x.toFixed(1)} ${(y - l).toFixed(1)})`);
				shadow.setAttribute('transform', `translate(0 ${l.toFixed(1)}) scale(${(1 - l / 50).toFixed(3)})`);
				squash.setAttribute('transform', `scale(${(1 + (1 - sq) * .8).toFixed(3)} ${sq.toFixed(3)})`);
			},
			face(dir) { facing.setAttribute('transform', dir < 0 ? 'scale(-1 1)' : ''); },
		};
		A.mover.set(def.seat[0], def.seat[1]);
		agents[id] = A;
	}

	const footSpot = (st) => [SQ[st][0] - 15, SQ[st][1] + 36];
	const PARTY = {researcher: [470, 200], writer: [515, 206], editor: [605, 206], judge: [650, 200], producer: [560, 178]};

	function targetFor(id, s) {
		const def = AGENTS[id];
		if (!s) return {key: 'seat', pt: def.seat, stage: null};
		const a = (s.agents && s.agents[id]) || {status: 'idle'};
		if (s.stage === 'done' && !s.waitingForYou) return {key: 'party', pt: PARTY[id], stage: null, party: true};
		if (a.status === 'working' || a.status === 'waiting' || a.status === 'failed') {
			const st = def.stages.includes(s.stage) ? s.stage : def.stages[0];
			return {key: 'sq-' + st, pt: footSpot(st), stage: st};
		}
		return {key: 'seat', pt: def.seat, stage: null};
	}

	function moveAgent(A, target, instant) {
		if (A.targetKey === target.key) return;
		A.targetKey = target.key;
		const walk = ++A.walkId;
		const from = A.atStage;
		A.atStage = target.stage;
		if (instant) {
			A.mover.set(target.pt[0], target.pt[1]);
			A.mover.face(1);
			return;
		}
		let pts = [A.pos.slice(), target.pt];
		const i = STAGES.indexOf(from);
		const j = STAGES.indexOf(target.stage);
		if (i >= 0 && j > i) pts = [A.pos.slice(), ...STAGES.slice(i + 1, j + 1).map(footSpot)];
		A.g.classList.add('walking');
		hopAlong(A.mover, pts, {alive: () => A.walkId === walk}).then(() => {
			if (A.walkId !== walk) return;
			A.g.classList.remove('walking');
			A.mover.face(1);
			A.mover.set(target.pt[0], target.pt[1]);
		});
	}

	function updateAgents(s, instant) {
		for (const id of AGENT_IDS) {
			const A = agents[id];
			const a = (s && s.agents && s.agents[id]) || {status: 'idle', note: ''};
			const status = ['idle', 'working', 'done', 'failed', 'waiting'].includes(a.status) ? a.status : 'idle';
			const target = targetFor(id, s);
			const cl = A.g.classList;
			for (const k of ['idle', 'working', 'done', 'failed', 'waiting', 'party', 'show-bubble']) cl.remove(k);
			cl.add(target.party ? 'done' : status);
			if (target.party) cl.add('party');
			const note = (a.note || '').trim();
			if (!target.party && note && (status === 'working' || status === 'waiting' || status === 'failed')) {
				setBubble(A, note);
				cl.add('show-bubble');
			}
			if (A.scoreText && s && s.rounds && s.rounds.length) A.scoreText.textContent = String(s.rounds[s.rounds.length - 1].score);
			moveAgent(A, target, instant);
		}
	}

	function setBubble(A, text) {
		const t = text.length > 34 ? text.slice(0, 33) + '…' : text;
		if (A.bubbleText.textContent === t) return;
		A.bubbleText.textContent = t;
		let w = 0;
		try { w = A.bubbleText.getComputedTextLength(); } catch (e) { /* ignore */ }
		if (!w) w = t.length * 6.4;
		const bw = w + 22;
		// keep bubbles inside the board
		const x = A.pos[0];
		let shift = 0;
		if (x - bw / 2 < 12) shift = 12 - (x - bw / 2);
		if (x + bw / 2 > 988) shift = 988 - (x + bw / 2);
		A.bubbleBox.setAttribute('x', (-bw / 2 + shift).toFixed(1));
		A.bubbleBox.setAttribute('width', bw.toFixed(1));
		A.bubbleText.setAttribute('x', shift.toFixed(1));
	}

	// ------------------------------------------------------------ token moves, ladders and snakes

	let queue = Promise.resolve();
	let gen = 0;
	function enqueue(f) {
		const g = gen;
		queue = queue.then(() => (g === gen ? f() : null)).catch((e) => post({type: 'log', text: String(e && e.stack || e)}));
	}

	function placeToken(stage) {
		tokenStage = stage;
		const [x, y] = tokenSpot(stage);
		tokenMover.set(x, y);
	}

	async function moveTokenTo(stage) {
		if (tokenStage === stage) return;
		const i = STAGES.indexOf(tokenStage);
		const j = STAGES.indexOf(stage);
		let pts;
		if (i >= 0 && j > i) pts = [tokenPos.slice(), ...STAGES.slice(i + 1, j + 1).map(tokenSpot)];
		else pts = [tokenPos.slice(), tokenSpot(stage)];
		await hopAlong(tokenMover, pts, {hopLen: 40, hopMs: 190, height: 18});
		tokenStage = stage;
	}

	async function tweenPath(pts, ms) {
		const lens = [];
		let total = 0;
		for (let k = 1; k < pts.length; k++) { const l = Math.hypot(pts[k][0] - pts[k - 1][0], pts[k][1] - pts[k - 1][1]); lens.push(l); total += l; }
		if (total < 1) return;
		await tween(ms, (p) => {
			let d = easeInOut(p) * total;
			for (let k = 0; k < lens.length; k++) {
				if (d <= lens[k] || k === lens.length - 1) {
					const f = lens[k] ? Math.min(1, d / lens[k]) : 1;
					tokenMover.set(lerp(pts[k][0], pts[k + 1][0], f), lerp(pts[k][1], pts[k + 1][1], f));
					return;
				}
				d -= lens[k];
			}
		});
	}

	async function ladderAnim(r) {
		if (tokenStage !== 'judge') await moveTokenTo('judge');
		banner('LADDER!', r ? `${r.score}/10 · straight up to the voice booth` : 'Straight up to the voice booth', 'ladder');
		ladderG.classList.add('lit');
		await tweenPath([tokenPos.slice(), LADDER.A], 380);
		const n = LADDER.rungs + 1;
		const [ax, ay] = LADDER.A;
		const [bx, by] = LADDER.B;
		await tween(1700, (p) => {
			const k = p * n;
			const step = Math.min(n, Math.floor(k) + easeInOut(k % 1)) / n;
			const hop = p < 1 ? 5 * Math.sin(Math.PI * (k % 1)) : 0;
			tokenMover.set(lerp(ax, bx, step), lerp(ay, by, step), hop, 1);
		});
		burst(LADDER.B, ['#ffd166', '#fff3c4', '#2de2e6'], 18);
		await tweenPath([LADDER.B, tokenSpot('voice')], 320);
		tokenStage = 'voice';
		setTimeout(() => ladderG.classList.remove('lit'), 600);
	}

	async function snakeAnim(kind, r) {
		const sn = SNAKES[kind];
		const dest = kind === 'drop' ? 'research' : 'edit';
		if (tokenStage !== 'judge') await moveTokenTo('judge');
		banner(kind === 'drop' ? 'DROPPED!' : 'SNAKE!',
			(r ? `${r.score}/10 · ` : '') + (kind === 'drop' ? 'back to research for a new idea' : 'back to the editor'),
			kind === 'drop' ? 'drop' : 'snake');
		sn.excite = 1;
		await tweenPath([tokenPos.slice(), sn.pointAt(0)], 320);
		await sleep(150);
		await tween(kind === 'drop' ? 2300 : 1500, (p) => {
			const u = p * p * (3 - 2 * p);
			const [x, y] = sn.pointAt(u);
			tokenMover.set(x, y, 0, 1);
		});
		sn.excite = 0;
		await tweenPath([tokenPos.slice(), tokenSpot(dest)], 320);
		tokenStage = dest;
	}

	function updateToken(s, prev, instant) {
		if (!s || !STAGES.includes(s.stage)) {
			tokenG.setAttribute('opacity', 0);
			tokenStage = null;
			return;
		}
		tokenG.setAttribute('opacity', 1);
		const sameRun = prev && prev.date === s.date;
		const rounds = s.rounds || [];
		const events = s.events || [];
		const eKey = (e) => `${e.at}|${e.kind}|${e.text}`;
		if (instant || tokenStage == null || !sameRun) {
			seenRounds = rounds.length;
			seenEvents.clear();
			events.forEach((e) => seenEvents.add(eKey(e)));
			if (tokenStage == null || instant) { enqueue(async () => placeToken(s.stage)); return; }
			enqueue(() => moveTokenTo(s.stage));
			return;
		}
		const fresh = rounds.slice(seenRounds);
		seenRounds = rounds.length;
		const newEvents = events.filter((e) => !seenEvents.has(eKey(e)));
		newEvents.forEach((e) => seenEvents.add(eKey(e)));
		for (const r of fresh) {
			if (r.verdict === 'pass') enqueue(() => ladderAnim(r));
			else enqueue(() => snakeAnim(r.verdict === 'drop' ? 'drop' : 'rewrite', r));
		}
		if (!fresh.length) {
			for (const e of newEvents) {
				if (e.kind === 'ladder') enqueue(() => ladderAnim(null));
				else if (e.kind === 'snake') enqueue(() => snakeAnim(s.stage === 'research' ? 'drop' : 'rewrite', null));
			}
		}
		const target = s.stage;
		enqueue(() => moveTokenTo(target));
		if (target === 'done' && partyFired !== s.date) {
			partyFired = s.date;
			enqueue(async () => {
				banner('DONE!', 'Approved. Upload it whenever you like.', 'done');
				burst(SQ.done, ['#3dffa0', '#ff3df2', '#2de2e6', '#ffd166'], 34);
				await sleep(500);
				burst(SQ.done, ['#3dffa0', '#ff3df2', '#2de2e6', '#ffd166'], 24);
			});
		}
	}

	function burst([x, y], colors, count) {
		for (let i = 0; i < count; i++) {
			const a = Math.random() * Math.PI * 2;
			const d = 30 + Math.random() * 70;
			const shape = i % 3 === 0
				? el('rect', {x: x - 3, y: y - 3, width: 6, height: 6, rx: 1, fill: colors[i % colors.length], class: 'spark', transform: `rotate(${Math.random() * 90} ${x} ${y})`}, L.fx)
				: el('circle', {cx: x, cy: y, r: 2 + Math.random() * 3, fill: colors[i % colors.length], class: 'spark'}, L.fx);
			shape.style.setProperty('--dx', `${Math.cos(a) * d}px`);
			shape.style.setProperty('--dy', `${Math.sin(a) * d - 10}px`);
			shape.style.setProperty('--t', `${.7 + Math.random() * .6}s`);
			setTimeout(() => shape.remove(), 1500);
		}
	}

	let bannerTimer = null;
	function banner(big, small, kind) {
		const b = $('#banner');
		b.className = 'banner';
		void b.offsetWidth; // restart the animation
		b.querySelector('.big').textContent = big;
		b.querySelector('.small').textContent = small;
		b.className = `banner ${kind} show`;
		clearTimeout(bannerTimer);
		bannerTimer = setTimeout(() => { b.className = 'banner'; }, 2700);
	}

	// ------------------------------------------------------------ squares + traces

	function updateSquares(s) {
		const idx = s ? STAGES.indexOf(s.stage) : -1;
		STAGES.forEach((st, i) => {
			const g = squares[st];
			g.classList.remove('past', 'current');
			sqLabels[st].classList.remove('current');
			if (idx < 0) return;
			if (i < idx || (st === 'done' && idx === STAGES.length - 1 && false)) g.classList.add('past');
			if (i === idx) { g.classList.add('current'); sqLabels[st].classList.add('current'); }
		});
		segs.forEach((g, i) => {
			if (!g) return;
			g.classList.remove('past', 'active');
			if (idx < 0) return;
			if (i + 1 < idx) g.classList.add('past');
			else if (i + 1 === idx) g.classList.add('active');
		});
	}

	// ------------------------------------------------------------ side panel

	function fmtTime(iso) {
		const d = new Date(iso);
		if (isNaN(d)) return '';
		return d.toLocaleTimeString([], {hour: '2-digit', minute: '2-digit', hour12: false});
	}
	function ago(iso) {
		const d = new Date(iso);
		if (isNaN(d)) return '';
		const s = Math.max(0, Math.round((Date.now() - d) / 1000));
		if (s < 60) return `${s} s ago`;
		if (s < 3600) return `${Math.round(s / 60)} min ago`;
		if (s < 86400) return `${Math.round(s / 3600)} h ago`;
		return `${Math.round(s / 86400)} days ago`;
	}

	let renderedRounds = 0;
	function updatePanel(s) {
		$('#emptyNote').hidden = !!s;
		$('#pDate').textContent = s ? (s.date === opts.today ? `today, ${s.date}` : `last run ${s.date}`) : 'no run yet';
		const kind = $('#pKind');
		kind.className = 'pill' + (s && s.kind ? ' ' + s.kind : '');
		kind.textContent = s && s.kind ? (s.kind === 'pov' ? 'POV' : 'EXPLAINER') : '—';
		const idea = $('#pIdea');
		idea.textContent = s ? (s.idea || 'Picking today\'s idea…') : 'No run yet';
		idea.classList.toggle('none', !s || !s.idea);
		const idx = s ? STAGES.indexOf(s.stage) : -1;
		const roundNo = s && s.rounds && s.rounds.length ? ` · ${s.rounds.length} round${s.rounds.length > 1 ? 's' : ''} judged` : '';
		$('#pStage').textContent = idx >= 0 ? `Square ${idx + 1}/10 · ${STAGE_LABEL[s.stage]}${roundNo}` : '';

		// rounds
		const rounds = (s && s.rounds) || [];
		const box = $('#pRounds');
		if (!rounds.length) {
			box.innerHTML = '<div class="empty">No script judged yet</div>';
			renderedRounds = 0;
		} else {
			box.innerHTML = '';
			rounds.forEach((r, i) => {
				const row = document.createElement('div');
				row.className = 'round' + (i >= renderedRounds ? ' fresh' : '');
				const cls = r.score >= 9 ? 'pass' : r.score >= 7 ? 'mid' : 'low';
				const verdict = ['pass', 'rewrite', 'drop'].includes(r.verdict) ? r.verdict : '';
				row.innerHTML = `<span class="rn"></span><span class="score ${cls}"></span><span class="why"><b class="${verdict}"></b><span></span></span>`;
				row.querySelector('.rn').textContent = `R${r.round}`;
				row.querySelector('.score').textContent = r.score;
				row.querySelector('.why b').textContent = r.verdict;
				row.querySelector('.why span').textContent = r.why || '';
				box.appendChild(row);
			});
			renderedRounds = rounds.length;
		}

		// usage
		const calls = (s && s.usage && s.usage.calls) || 0;
		const mins = ((s && s.usage && s.usage.seconds) || 0) / 60;
		$('#pCalls').textContent = calls;
		$('#pMins').textContent = mins.toFixed(1);
		const cb = $('#pCallsBar');
		const mb = $('#pMinsBar');
		cb.style.width = `${Math.min(100, calls / 10 * 100)}%`;
		mb.style.width = `${Math.min(100, mins / 20 * 100)}%`;
		cb.className = calls > 10 ? 'hot' : calls > 8 ? 'warm' : '';
		mb.className = mins > 20 ? 'hot' : mins > 15 ? 'warm' : '';

		// events
		const list = $('#pEvents');
		const events = ((s && s.events) || []).slice(-8).reverse();
		const known = new Set([...list.querySelectorAll('li[data-k]')].map((li) => li.dataset.k));
		list.innerHTML = '';
		if (!events.length) list.innerHTML = '<li class="empty">Nothing yet</li>';
		for (const e of events) {
			const k = `${e.at}|${e.kind}|${e.text}`;
			const li = document.createElement('li');
			li.dataset.k = k;
			li.className = `${e.kind}${known.size && !known.has(k) ? ' fresh' : ''}`;
			li.innerHTML = '<span class="t"></span><span class="dot"></span><span class="x"><span class="k"></span><span class="m"></span></span>';
			li.querySelector('.t').textContent = fmtTime(e.at);
			li.querySelector('.dot').style.background = WHO_COLOR[e.agent] || '#7d8ca3';
			li.querySelector('.dot').title = e.agent;
			li.querySelector('.k').textContent = KIND_MARK[e.kind] || '·';
			li.querySelector('.m').textContent = e.text;
			list.appendChild(li);
		}
		refreshClock();
	}

	function refreshClock() {
		const s = cur;
		const upd = $('#pUpdated');
		upd.textContent = s && s.updatedAt ? `Updated ${fmtTime(s.updatedAt)} · ${ago(s.updatedAt)}` : 'No run yet: waiting for state.json';
		const working = s && AGENT_IDS.some((id) => s.agents && s.agents[id] && s.agents[id].status === 'working');
		const fresh = s && s.updatedAt && (Date.now() - new Date(s.updatedAt)) < 30 * 60 * 1000;
		const lt = $('#lTeam');
		const word = $('#pTeamWord');
		if (s && s.waitingForYou) { lt.className = 'light wait'; word.textContent = 'waiting for you'; }
		else if (working && fresh) { lt.className = 'light live'; word.textContent = 'team working'; }
		else { lt.className = 'light'; word.textContent = s && s.stage === 'done' ? 'done for today' : 'team quiet'; }
		if (L.clock) L.clock.textContent = new Date().toLocaleTimeString([], {hour12: false});
	}
	setInterval(refreshClock, 1000);

	// ------------------------------------------------------------ approval panel

	let apKey = null;
	let apHidden = false;
	let apDone = false;
	function updateApproval(s, meta) {
		const show = !!(s && s.waitingForYou && s.output);
		const ap = $('#approval');
		const pill = $('#yourTurnPill');
		if (!show) {
			ap.hidden = true;
			pill.hidden = true;
			apKey = null;
			const v = $('#apVideo');
			if (!v.paused) v.pause();
			return;
		}
		const key = `${s.date}|${s.output.video}|${(s.rounds || []).length}|${meta.demo ? 'demo' : 'real'}`;
		if (key !== apKey) {
			apKey = key;
			apHidden = false;
			apDone = false;
			resetApprovalUI();
			$('#apIdea').textContent = s.idea || 'Today\'s Short';
			$('#apInfo').textContent = meta.infoText || s.output.info || '(no upload info yet)';
			setVideo(meta.videoURL, meta.videoPath || s.output.video, meta.demo);
			if (opts.autoclick) autoClick(opts.autoclick);
		}
		ap.hidden = apHidden;
		pill.hidden = !apHidden;
	}

	function setVideo(url, path, demo) {
		const v = $('#apVideo');
		const ph = $('#apPlaceholder');
		if (url) {
			if (v.getAttribute('src') !== url) v.setAttribute('src', url);
			v.hidden = false;
			ph.hidden = true;
			v.muted = true;
			const p = v.play();
			if (p && p.catch) p.catch(() => {});
		} else {
			v.removeAttribute('src');
			v.hidden = true;
			ph.hidden = false;
			ph.querySelector('.phText').textContent = demo ? 'Demo: no sample video in output/' : 'Video file not found';
			ph.querySelector('.phSub').textContent = path || '';
		}
	}

	function resetApprovalUI() {
		$('#apActions').hidden = false;
		$('#btnGood').disabled = false;
		$('#btnChanges').disabled = false;
		$('#changeBox').hidden = true;
		$('#changeText').value = '';
		setStatus('', '');
	}

	function setStatus(text, cls) {
		const st = $('#apStatus');
		st.textContent = text;
		st.className = cls || '';
	}

	function wireApproval() {
		$('#btnGood').addEventListener('click', () => {
			if (!cur || apDone) return;
			$('#btnGood').disabled = true;
			$('#btnChanges').disabled = true;
			setStatus('Marking it approved…', '');
			post({type: 'approve', date: cur.date, demo: !!curMeta.demo});
		});
		$('#btnChanges').addEventListener('click', () => {
			$('#changeBox').hidden = false;
			$('#apActions').hidden = true;
			setTimeout(() => $('#changeText').focus(), 30);
		});
		$('#btnCancel').addEventListener('click', () => {
			$('#changeBox').hidden = true;
			$('#apActions').hidden = false;
		});
		$('#btnSend').addEventListener('click', sendChanges);
		$('#changeText').addEventListener('keydown', (e) => {
			if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) sendChanges();
		});
		$('#apHide').addEventListener('click', () => { apHidden = true; $('#approval').hidden = true; $('#yourTurnPill').hidden = false; });
		$('#yourTurnPill').addEventListener('click', () => { apHidden = false; $('#approval').hidden = false; $('#yourTurnPill').hidden = true; });
		$('#demoStop').addEventListener('click', () => post({type: 'stopDemo'}));
	}

	function sendChanges() {
		const ta = $('#changeText');
		const text = ta.value.trim();
		if (!text) {
			ta.classList.remove('shake');
			void ta.offsetWidth;
			ta.classList.add('shake');
			return;
		}
		$('#btnSend').disabled = true;
		setStatus('Sending…', '');
		post({type: 'changes', date: cur.date, text, demo: !!curMeta.demo});
	}

	function onActionResult(r) {
		$('#btnSend').disabled = false;
		if (!r.ok) {
			setStatus(r.message, 'err');
			$('#btnGood').disabled = false;
			$('#btnChanges').disabled = false;
			return;
		}
		apDone = true;
		if (r.kind === 'changes') {
			$('#changeBox').hidden = true;
			$('#apActions').hidden = true;
			setStatus(r.message.startsWith('Sent to the team') ? r.message : r.message, 'sent');
			if (curMeta.demo && window.Demo) Demo.afterChanges($('#changeText').value.trim());
		} else {
			$('#apActions').hidden = true;
			setStatus(r.message, 'ok');
			if (curMeta.demo && window.Demo) Demo.afterApprove();
		}
	}

	function autoClick(what) {
		setTimeout(() => {
			if (what === 'approve') $('#btnGood').click();
			else if (what === 'changes') {
				$('#btnChanges').click();
				$('#changeText').value = 'Board self-test: please ignore this note.';
				setTimeout(() => $('#btnSend').click(), 1500);
			}
		}, 4000);
	}

	// ------------------------------------------------------------ public API

	function setState(s, meta) {
		if (s && typeof s !== 'object') s = null;
		const prev = cur;
		const instant = first || document.hidden;
		cur = s;
		curMeta = meta || {};
		$('#demoTag').hidden = !curMeta.demo;
		updatePanel(s);
		updateSquares(s);
		updateAgents(s, instant);
		updateToken(s, prev, instant);
		updateApproval(s, curMeta);
		if (curMeta.demo) post({type: 'demoWaiting', value: !!(s && s.waitingForYou), idea: s && s.idea});
		first = false;
	}

	function init(o) {
		opts = Object.assign(opts, o || {});
		if (!opts.today) {
			const d = new Date();
			opts.today = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
		}
	}

	/** Forget the current run so the next setState places everything without animation. */
	function reset() { first = true; gen++; tokenStage = null; partyFired = null; }

	buildBoard();
	wireApproval();
	post({type: 'log', text: `page ready, visibility ${document.visibilityState}`});
	document.addEventListener('visibilitychange', () => post({type: 'log', text: `visibility ${document.visibilityState}`}));
	updatePanel(null);
	updateAgents(null, true);

	return {
		init, setState, reset, onActionResult,
		onTeamExit(code) { if (code !== 0) setStatus(`The team command ended with code ${code} (see app-revise.log in today's team folder).`, 'err'); },
		get state() { return cur; },
	};
})();
window.board = board;
