/**
 * The generic POV Short, built from a PovSpec (src/shorts/spec.ts) with no
 * per-video code. 1080x1920, 30 fps. scripts/render-pov-short.ts voices the
 * lines, renders the scene shots in Blender (blender/pov_catalog.py) and passes
 * the timed lines here:
 *   scene  the line's Blender clip (`clip`, a public/ path; a .png still is
 *          shown as an image, which --stills uses), full frame;
 *   phone  a phone drawn in code (messages, notification, chart, bank) over a
 *          soft coloured backdrop, messages popping in through the line;
 *   card   a bold text card.
 * Captions as in src/pov/PovShort.tsx: white with a black outline, a few words
 * at a time, `gold` words in yellow; `tag` is a label at the top. Each line
 * comes in with a short zoom-settle crossfade; the last line holds to the end.
 */
import React from 'react';
import {AbsoluteFill, Img, OffthreadVideo, Sequence, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig} from 'remotion';
import {loadFont} from '@remotion/google-fonts/Montserrat';
import type {PovSpec} from './spec';

const {fontFamily: FONT} = loadFont('normal', {weights: ['600', '800', '900'], subsets: ['latin']});
const FPS = 30;
const GOLD = '#FFD43B';
/** frames of overlap when a line comes in */
const XFADE = 7;

/** start/dur: seconds, from the recorded voice. clip: public/ path of the Blender shot for scene lines. */
export type PovTimedLine = PovSpec['lines'][number] & {start: number; dur: number; clip?: string};
export type PovSpecShortProps = {title: string; lines: PovTimedLine[]; total: number; endStill?: string};

type PhoneShot = Extract<PovSpec['lines'][number]['shot'], {type: 'phone'}>;
type CardShot = Extract<PovSpec['lines'][number]['shot'], {type: 'card'}>;

/**
 * Seconds into the line at which each phone message pops in (by text length,
 * spread over the first 80% of the line). scripts/render-pov-short.ts keeps a
 * copy of this for the tap sounds.
 */
export const phoneTimes = (msgs: {text: string}[], dur: number): number[] => {
	const w = msgs.map((m) => 8 + m.text.length);
	const sum = w.reduce((a, b) => a + b, 0);
	let acc = 0;
	return msgs.map((_, i) => {
		const t = 0.15 + (acc / sum) * Math.max(0.4, dur * 0.8 - 0.15);
		acc += w[i];
		return t;
	});
};

// ------------------------------------------------------------ captions (as in PovShort.tsx)
type Chunk = {words: string[]; from: number; to: number};

const chunkLine = (text: string, dur: number): Chunk[] => {
	const words = text.replace(/\.\.\./g, '…').split(/\s+/).filter(Boolean);
	const groups: string[][] = [];
	let cur: string[] = [];
	for (const w of words) {
		cur.push(w);
		const len = cur.join(' ').length;
		if (/[.,?:!…]$/.test(w) || cur.length >= 3 || len >= 15) {
			groups.push(cur);
			cur = [];
		}
	}
	if (cur.length) groups.push(cur);
	const weight = (g: string[]) => g.join(' ').length + 4 + (/[.,?:!…]$/.test(g[g.length - 1]) ? 6 : 0);
	const sum = groups.reduce((a, g) => a + weight(g), 0);
	let t = 0;
	return groups.map((g) => {
		const d = (weight(g) / sum) * dur;
		const c = {words: g, from: t, to: t + d};
		t += d;
		return c;
	});
};

const clean = (w: string) => w.replace(/[^A-Za-z0-9:$%£€]/g, '').toLowerCase();

const Caption: React.FC<{line: PovTimedLine; y: number}> = ({line, y}) => {
	const frame = useCurrentFrame();
	const t = frame / FPS;
	const chunks = chunkLine(line.text, line.dur);
	if (!chunks.length) return null;
	const i = chunks.findIndex((c) => t < c.to);
	const idx = i === -1 ? chunks.length - 1 : i;
	const c = chunks[idx];
	const local = frame - Math.round(c.from * FPS);
	const pop = spring({frame: local, fps: FPS, config: {damping: 14, stiffness: 260, mass: 0.6}});
	const gold = new Set(line.gold.map(clean));
	return (
		<div style={{position: 'absolute', left: 60, right: 60, top: y, display: 'flex', justifyContent: 'center'}}>
			<div
				style={{
					fontFamily: FONT,
					fontWeight: 900,
					fontSize: 92,
					lineHeight: 1.08,
					textAlign: 'center',
					color: 'white',
					WebkitTextStroke: '14px #0b0b0f',
					paintOrder: 'stroke fill',
					textShadow: '0 8px 22px rgba(0,0,0,0.45)',
					transform: `scale(${interpolate(pop, [0, 1], [0.82, 1])})`,
					letterSpacing: -1,
				}}
			>
				{c.words.map((w, k) => (
					<span key={k} style={{color: gold.has(clean(w)) ? GOLD : 'white'}}>
						{w}
						{k < c.words.length - 1 ? ' ' : ''}
					</span>
				))}
			</div>
		</div>
	);
};

// ------------------------------------------------------------ tag label at the top
const Tag: React.FC<{label: string}> = ({label}) => {
	const frame = useCurrentFrame();
	const s = spring({frame, fps: FPS, config: {damping: 13, stiffness: 220}});
	return (
		<div style={{position: 'absolute', top: 96, left: 0, right: 0, display: 'flex', justifyContent: 'center'}}>
			<div
				style={{
					fontFamily: FONT,
					fontWeight: 900,
					fontSize: 46,
					letterSpacing: 3,
					color: GOLD,
					background: 'rgba(11,11,15,0.82)',
					border: `4px solid ${GOLD}`,
					borderRadius: 60,
					padding: '14px 40px',
					maxWidth: 940,
					whiteSpace: 'nowrap',
					overflow: 'hidden',
					textOverflow: 'ellipsis',
					transform: `scale(${s}) translateY(${(1 - s) * -40}px)`,
				}}
			>
				{label.toUpperCase()}
			</div>
		</div>
	);
};

// ------------------------------------------------------------ scene clip
const SceneClip: React.FC<{clip?: string}> = ({clip}) => {
	if (!clip) return <AbsoluteFill style={{background: 'linear-gradient(180deg,#1b1f3a,#3a2a4a)'}} />;
	if (/\.(png|jpe?g)$/i.test(clip)) return <Img src={staticFile(clip)} style={{width: '100%', height: '100%', objectFit: 'cover'}} />;
	return <OffthreadVideo src={staticFile(clip)} muted style={{width: '100%', height: '100%', objectFit: 'cover'}} />;
};

// ------------------------------------------------------------ phone
const SKY: Record<PhoneShot['app'], [string, string]> = {
	messages: ['#2a1d3d', '#c76b4a'],
	notification: ['#10213f', '#4a6fa8'],
	chart: ['#0f2a22', '#2f6b55'],
	bank: ['#14183a', '#5a4a9a'],
};

const isDown = (s: string) => /(^|\s)[-−]|\bdown\b|crash|loss|lost|drop|fell|fall|plunge|tank|red\b/i.test(s);

const PhoneFrame: React.FC<{sky: [string, string]; time: string; dark?: boolean; children: React.ReactNode}> = ({sky, time, dark, children}) => {
	const frame = useCurrentFrame();
	const rise = spring({frame, fps: FPS, config: {damping: 18, stiffness: 120}});
	const W = 720;
	const H = 1340;
	const drift = (frame / FPS) * 6;
	return (
		<AbsoluteFill style={{background: `linear-gradient(180deg, ${sky[0]} 0%, ${sky[1]} 100%)`, overflow: 'hidden'}}>
			{[0, 1, 2, 3, 4, 5, 6].map((k) => (
				<div
					key={k}
					style={{
						position: 'absolute',
						left: 60 + ((k * 337) % 900) + Math.sin(k + drift / 20) * 20,
						top: 160 + ((k * 571) % 1550) + Math.cos(k * 2 + drift / 25) * 20,
						width: 170 + (k % 3) * 80,
						height: 170 + (k % 3) * 80,
						borderRadius: '50%',
						background: k % 2 ? 'rgba(255,214,140,0.22)' : 'rgba(150,180,255,0.18)',
						filter: 'blur(34px)',
					}}
				/>
			))}
			<div
				style={{
					position: 'absolute',
					left: (1080 - W) / 2,
					top: 500 + (1 - rise) * 500,
					width: W,
					height: H,
					borderRadius: 90,
					background: '#111318',
					padding: 22,
					boxShadow: '0 40px 90px rgba(0,0,0,0.55)',
					transform: `rotate(${interpolate(rise, [0, 1], [6, -2])}deg)`,
				}}
			>
				<div style={{width: '100%', height: '100%', borderRadius: 70, background: dark ? '#0d0f14' : '#f4f5f8', overflow: 'hidden', position: 'relative', fontFamily: FONT}}>
					<div style={{display: 'flex', justifyContent: 'space-between', padding: '26px 52px 0', fontSize: 30, fontWeight: 800, color: dark ? '#f4f5f8' : '#111'}}>
						<span>{time}</span>
						<span style={{display: 'flex', gap: 5, alignItems: 'flex-end'}}>
							{[12, 18, 24].map((h) => (
								<span key={h} style={{width: 8, height: h, background: dark ? '#f4f5f8' : '#111', borderRadius: 2}} />
							))}
						</span>
					</div>
					{children}
				</div>
			</div>
		</AbsoluteFill>
	);
};

const usePops = (msgs: {text: string}[], dur: number) => {
	const frame = useCurrentFrame();
	const times = phoneTimes(msgs, dur);
	return times.map((at) => spring({frame: frame - Math.round(at * FPS), fps: FPS, config: {damping: 14, stiffness: 240}}) * (frame >= Math.round(at * FPS) ? 1 : 0));
};

const Messages: React.FC<{shot: PhoneShot; dur: number}> = ({shot, dur}) => {
	const pops = usePops(shot.messages, dur);
	return (
		<>
			<div style={{textAlign: 'center', marginTop: 26}}>
				<div style={{width: 96, height: 96, borderRadius: '50%', background: '#24324f', margin: '0 auto', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#8ec5e8', fontSize: 44, fontWeight: 900}}>
					{shot.title.trim().charAt(0).toUpperCase() || '?'}
				</div>
				<div style={{fontSize: 30, fontWeight: 800, color: '#111', marginTop: 10}}>{shot.title}</div>
			</div>
			<div style={{height: 2, background: '#dfe2e8', margin: '24px 0 10px'}} />
			<div style={{padding: '10px 34px', display: 'flex', flexDirection: 'column', gap: 22}}>
				{shot.messages.map((m, k) => {
					if (pops[k] <= 0) return null;
					const mine = m.from === 'you';
					return (
						<div key={k} style={{display: 'flex', justifyContent: mine ? 'flex-end' : 'flex-start'}}>
							<div
								style={{
									maxWidth: 540,
									padding: '22px 30px',
									borderRadius: 38,
									fontSize: m.text.length > 60 ? 36 : 42,
									fontWeight: 600,
									lineHeight: 1.25,
									background: mine ? '#2f80ed' : '#e4e6eb',
									color: mine ? 'white' : '#111',
									transform: `scale(${pops[k]})`,
									transformOrigin: mine ? 'right bottom' : 'left bottom',
								}}
							>
								{m.text}
							</div>
						</div>
					);
				})}
			</div>
		</>
	);
};

const Notification: React.FC<{shot: PhoneShot; dur: number}> = ({shot, dur}) => {
	const pops = usePops(shot.messages, dur);
	return (
		<div style={{padding: '0 30px', color: 'white'}}>
			<div style={{textAlign: 'center', marginTop: 60, fontSize: 34, fontWeight: 600, opacity: 0.85}}>Tuesday</div>
			<div style={{textAlign: 'center', fontSize: 150, fontWeight: 800, lineHeight: 1.0, marginBottom: 50}}>9:41</div>
			<div style={{display: 'flex', flexDirection: 'column', gap: 18}}>
				{shot.messages.map((m, k) =>
					pops[k] > 0 ? (
						<div
							key={k}
							style={{
								background: 'rgba(255,255,255,0.92)',
								color: '#111',
								borderRadius: 34,
								padding: '22px 26px',
								display: 'flex',
								gap: 20,
								alignItems: 'flex-start',
								transform: `translateY(${(1 - pops[k]) * -60}px)`,
								opacity: Math.min(1, pops[k] * 1.4),
							}}
						>
							<div style={{width: 64, height: 64, borderRadius: 16, background: m.from === 'you' ? '#2f80ed' : '#34c759', flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'white', fontSize: 34, fontWeight: 900}}>
								{shot.title.trim().charAt(0).toUpperCase() || '!'}
							</div>
							<div style={{flex: 1}}>
								<div style={{display: 'flex', justifyContent: 'space-between', fontSize: 26, fontWeight: 800, color: '#555'}}>
									<span>{shot.title.toUpperCase()}</span>
									<span>now</span>
								</div>
								<div style={{fontSize: 36, fontWeight: 600, lineHeight: 1.22, marginTop: 4}}>{m.text}</div>
							</div>
						</div>
					) : null,
				)}
			</div>
		</div>
	);
};

const Chart: React.FC<{shot: PhoneShot; dur: number}> = ({shot, dur}) => {
	const frame = useCurrentFrame();
	const pops = usePops(shot.messages, dur);
	const head = shot.messages[0].text;
	const down = isDown(shot.messages.map((m) => m.text).join(' '));
	const col = down ? '#ff453a' : '#30d158';
	const N = 48;
	// a seeded random walk with a clear trend
	let seed = shot.title.split('').reduce((a, c) => a + c.charCodeAt(0), 7);
	const rnd = () => {
		seed = (seed * 9301 + 49297) % 233280;
		return seed / 233280;
	};
	const pts: number[] = [];
	let v = 0;
	for (let i = 0; i < N; i++) {
		v += (rnd() - 0.5) * 1.2 + (down ? -0.35 : 0.35) * (i > N * 0.55 ? 2.2 : 0.6);
		pts.push(v);
	}
	const lo = Math.min(...pts);
	const hi = Math.max(...pts);
	const W = 620;
	const H = 420;
	const draw = interpolate(frame, [4, Math.max(10, dur * FPS * 0.75)], [2, N], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
	const shown = pts.slice(0, Math.ceil(draw));
	const xy = (p: number, i: number) => `${(i / (N - 1)) * W},${H - ((p - lo) / (hi - lo || 1)) * (H - 20) - 10}`;
	const path = shown.map(xy).join(' ');
	const last = shown.length - 1;
	return (
		<div style={{padding: '30px 40px', color: 'white'}}>
			<div style={{fontSize: 34, fontWeight: 600, opacity: 0.7}}>Stocks</div>
			<div style={{fontSize: 58, fontWeight: 900, marginTop: 4}}>{shot.title}</div>
			<div style={{fontSize: 64, fontWeight: 900, color: col, marginTop: 6, transform: `scale(${0.8 + 0.2 * pops[0]})`, transformOrigin: 'left center', opacity: pops[0] > 0 ? 1 : 0}}>{head}</div>
			<svg width={W} height={H} style={{marginTop: 30, overflow: 'visible'}}>
				{[0.25, 0.5, 0.75].map((g) => (
					<line key={g} x1={0} x2={W} y1={H * g} y2={H * g} stroke="rgba(255,255,255,0.12)" strokeWidth={2} strokeDasharray="6 8" />
				))}
				<polyline points={`0,${H} ${path} ${xy(shown[last], last).split(',')[0]},${H}`} fill={down ? 'rgba(255,69,58,0.18)' : 'rgba(48,209,88,0.18)'} stroke="none" />
				<polyline points={path} fill="none" stroke={col} strokeWidth={7} strokeLinejoin="round" strokeLinecap="round" />
				<circle cx={Number(xy(shown[last], last).split(',')[0])} cy={Number(xy(shown[last], last).split(',')[1])} r={13} fill={col} />
			</svg>
			<div style={{display: 'flex', flexDirection: 'column', gap: 16, marginTop: 34}}>
				{shot.messages.slice(1).map((m, k) =>
					pops[k + 1] > 0 ? (
						<div key={k} style={{background: '#1c1f26', borderRadius: 26, padding: '20px 26px', fontSize: 34, fontWeight: 600, lineHeight: 1.22, transform: `scale(${pops[k + 1]})`, transformOrigin: 'left center'}}>
							{m.text}
						</div>
					) : null,
				)}
			</div>
		</div>
	);
};

const Bank: React.FC<{shot: PhoneShot; dur: number}> = ({shot, dur}) => {
	const pops = usePops(shot.messages, dur);
	const [first, ...rest] = shot.messages;
	return (
		<div style={{padding: '30px 40px'}}>
			<div style={{fontSize: 40, fontWeight: 900, color: '#111'}}>{shot.title}</div>
			<div style={{marginTop: 30, borderRadius: 40, padding: '40px 36px', background: 'linear-gradient(135deg,#2b2f77,#5a4a9a)', color: 'white', boxShadow: '0 16px 36px rgba(0,0,0,0.2)'}}>
				<div style={{fontSize: 30, fontWeight: 600, opacity: 0.8}}>Available balance</div>
				<div style={{fontSize: first.text.length > 14 ? 58 : 84, fontWeight: 900, lineHeight: 1.1, marginTop: 10, transform: `scale(${0.85 + 0.15 * pops[0]})`, transformOrigin: 'left center', opacity: pops[0] > 0 ? 1 : 0.15}}>
					{first.text}
				</div>
			</div>
			<div style={{fontSize: 30, fontWeight: 800, color: '#666', margin: '40px 0 16px'}}>Recent</div>
			<div style={{display: 'flex', flexDirection: 'column', gap: 16}}>
				{rest.map((m, k) =>
					pops[k + 1] > 0 ? (
						<div
							key={k}
							style={{
								display: 'flex',
								alignItems: 'center',
								gap: 20,
								background: 'white',
								borderRadius: 28,
								padding: '22px 26px',
								boxShadow: '0 6px 16px rgba(0,0,0,0.06)',
								transform: `translateX(${(1 - pops[k + 1]) * 120}px)`,
								opacity: Math.min(1, pops[k + 1] * 1.4),
							}}
						>
							<div style={{width: 60, height: 60, borderRadius: '50%', background: isDown(m.text) ? '#ffe1df' : '#dcf7e3', flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 34, fontWeight: 900, color: isDown(m.text) ? '#d63a30' : '#1f9d4c'}}>
								{isDown(m.text) ? '−' : '+'}
							</div>
							<div style={{fontSize: 34, fontWeight: 700, color: '#111', lineHeight: 1.2}}>{m.text}</div>
						</div>
					) : null,
				)}
			</div>
		</div>
	);
};

const Phone: React.FC<{shot: PhoneShot; dur: number}> = ({shot, dur}) => {
	const dark = shot.app === 'chart' || shot.app === 'notification';
	const time = shot.app === 'notification' ? '9:41' : '22:14';
	const inner =
		shot.app === 'messages' ? (
			<Messages shot={shot} dur={dur} />
		) : shot.app === 'notification' ? (
			<Notification shot={shot} dur={dur} />
		) : shot.app === 'chart' ? (
			<Chart shot={shot} dur={dur} />
		) : (
			<Bank shot={shot} dur={dur} />
		);
	return (
		<PhoneFrame sky={SKY[shot.app]} time={time} dark={dark}>
			{shot.app === 'notification' ? <div style={{position: 'absolute', inset: 0, background: 'linear-gradient(180deg,#1d2b5a,#6a4a8a)'}}>{inner}</div> : inner}
		</PhoneFrame>
	);
};

// ------------------------------------------------------------ card
const Card: React.FC<{shot: CardShot}> = ({shot}) => {
	const frame = useCurrentFrame();
	const s = spring({frame, fps: FPS, config: {damping: 13, stiffness: 180}});
	const s2 = spring({frame: frame - 8, fps: FPS, config: {damping: 14, stiffness: 200}});
	const size = shot.big.length > 24 ? 96 : shot.big.length > 12 ? 124 : 160;
	return (
		<AbsoluteFill style={{background: 'radial-gradient(circle at 50% 40%, #2a2350 0%, #0d0f16 70%)', alignItems: 'center', justifyContent: 'center'}}>
			<div style={{position: 'absolute', top: 640, width: 220, height: 14, borderRadius: 7, background: GOLD, transform: `scaleX(${s})`}} />
			<div
				style={{
					marginTop: -120,
					padding: '0 70px',
					fontFamily: FONT,
					fontWeight: 900,
					fontSize: size,
					lineHeight: 1.04,
					textAlign: 'center',
					color: 'white',
					WebkitTextStroke: '14px #0b0b0f',
					paintOrder: 'stroke fill',
					transform: `scale(${interpolate(s, [0, 1], [0.7, 1])})`,
					opacity: Math.min(1, s * 1.5),
				}}
			>
				{shot.big}
			</div>
			{shot.small ? (
				<div style={{marginTop: 40, padding: '0 90px', fontFamily: FONT, fontWeight: 800, fontSize: 52, lineHeight: 1.2, textAlign: 'center', color: GOLD, opacity: Math.max(0, s2), transform: `translateY(${(1 - s2) * 30}px)`}}>
					{shot.small}
				</div>
			) : null}
		</AbsoluteFill>
	);
};

// ------------------------------------------------------------ one line's picture, with the cut in
const Enter: React.FC<{first: boolean; children: React.ReactNode}> = ({first, children}) => {
	const frame = useCurrentFrame();
	if (first) return <AbsoluteFill>{children}</AbsoluteFill>;
	const u = interpolate(frame, [0, XFADE], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});
	const e = 1 - Math.pow(1 - u, 3);
	return (
		<AbsoluteFill style={{opacity: e, transform: `scale(${interpolate(e, [0, 1], [1.07, 1])})`, filter: u < 1 ? `blur(${(1 - e) * 10}px)` : undefined}}>
			{children}
		</AbsoluteFill>
	);
};

const captionY = (l: PovTimedLine) => (l.shot.type === 'phone' ? 250 : l.shot.type === 'card' ? 1460 : 1180);

export const PovSpecShort: React.FC<PovSpecShortProps> = ({lines}) => {
	const {durationInFrames} = useVideoConfig();
	return (
		<AbsoluteFill style={{background: 'black'}}>
			{lines.map((l, i) => {
				// each line starts at its voice (the first at frame 0) and stays a few frames into the next, which fades in over it
				const from = i === 0 ? 0 : Math.round(l.start * FPS);
				const to = i === lines.length - 1 ? durationInFrames : Math.round(lines[i + 1].start * FPS) + XFADE;
				const lead = i === 0 ? Math.round(l.start * FPS) : 0;
				return (
					<Sequence key={l.id} from={from} durationInFrames={Math.max(1, to - from)} name={`${l.id} ${l.shot.type}`}>
						<Enter first={i === 0}>
							{l.shot.type === 'scene' ? (
								<SceneClip clip={l.clip} />
							) : (
								<Sequence from={lead} layout="none">
									{l.shot.type === 'phone' ? <Phone shot={l.shot} dur={l.dur} /> : <Card shot={l.shot} />}
								</Sequence>
							)}
						</Enter>
						{l.tag ? (
							<Sequence from={lead} layout="none">
								<Tag label={l.tag} />
							</Sequence>
						) : null}
					</Sequence>
				);
			})}
			{lines.map((l) => (
				<Sequence key={`c${l.id}`} from={Math.round(l.start * FPS)} durationInFrames={Math.max(1, Math.round((l.dur + 0.3) * FPS))} name={`caption ${l.id}`}>
					<Caption line={l} y={captionY(l)} />
				</Sequence>
			))}
		</AbsoluteFill>
	);
};
