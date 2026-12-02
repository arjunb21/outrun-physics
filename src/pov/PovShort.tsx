/**
 * "POV: your friend is a quant trader": the vertical Short (1080x1920, 30 fps).
 * Each line plays over its Blender shot (public/pov/<id>.mp4, rendered by
 * blender/pov_shots.py), a phone screen drawn here (the texts), or the end
 * card. Captions come a few words at a time, white with a black outline, key
 * words in yellow. scripts/make-pov-short.ts builds the props from the voice.
 */
import React from 'react';
import {AbsoluteFill, Img, OffthreadVideo, Sequence, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig} from 'remotion';
import {loadFont} from '@remotion/google-fonts/Montserrat';
import type {PovShot} from './script';

const {fontFamily: FONT} = loadFont('normal', {weights: ['600', '800', '900'], subsets: ['latin']});
const FPS = 30;
const GOLD = '#FFD43B';

export type PovLineProps = {id: string; shot: PovShot; text: string; gold: string[]; start: number; dur: number};
export type PovShortProps = {lines: PovLineProps[]; total: number; endStill?: string};

// ------------------------------------------------------------ captions
type Chunk = {words: string[]; from: number; to: number};

/** Splits a line into short groups (up to 3 words, breaking after punctuation), timed by length. */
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

const clean = (w: string) => w.replace(/[^A-Za-z0-9:]/g, '').toLowerCase();

const Caption: React.FC<{line: PovLineProps; y: number}> = ({line, y}) => {
	const frame = useCurrentFrame();
	const t = frame / FPS;
	const chunks = chunkLine(line.text, line.dur);
	const i = chunks.findIndex((c) => t < c.to);
	const idx = i === -1 ? chunks.length - 1 : i;
	const c = chunks[idx];
	const local = frame - Math.round(c.from * FPS);
	const pop = spring({frame: local, fps: FPS, config: {damping: 14, stiffness: 260, mass: 0.6}});
	const gold = new Set(line.gold.map((g) => g.toLowerCase()));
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

// ------------------------------------------------------------ phone screens
type Msg = {from: 'him' | 'you'; text: string; at: number};

const PHONES: Record<string, {time: string; sky: [string, string]; msgs: Msg[]}> = {
	'phone-gym': {
		time: '6:12',
		sky: ['#1d2547', '#e58f6b'],
		msgs: [
			{from: 'him', text: 'morning', at: 0.3},
			{from: 'him', text: 'P(you go to the gym today) = 0.23', at: 1.2},
			{from: 'him', text: 'happy to make a market. 20 / 26', at: 2.4},
			{from: 'you', text: 'its 6am', at: 3.5},
		],
	},
	'phone-dinner': {
		time: '19:41',
		sky: ['#2a1d3d', '#c76b4a'],
		msgs: [
			{from: 'you', text: 'dinner tonight? 8pm?', at: 0.2},
			{from: 'him', text: 'cant. middle of a puzzle', at: 1.6},
			{from: 'him', text: 'its a really good one', at: 2.6},
		],
	},
};

const Phone: React.FC<{kind: string}> = ({kind}) => {
	const frame = useCurrentFrame();
	const t = frame / FPS;
	const p = PHONES[kind];
	const rise = spring({frame, fps: FPS, config: {damping: 18, stiffness: 120}});
	const W = 720;
	const H = 1340;
	return (
		<AbsoluteFill style={{background: `linear-gradient(180deg, ${p.sky[0]} 0%, ${p.sky[1]} 100%)`}}>
			{/* soft blurred room lights behind the phone */}
			{[0, 1, 2, 3, 4, 5].map((k) => (
				<div
					key={k}
					style={{
						position: 'absolute',
						left: 80 + ((k * 337) % 900),
						top: 200 + ((k * 571) % 1500),
						width: 160 + (k % 3) * 70,
						height: 160 + (k % 3) * 70,
						borderRadius: '50%',
						background: k % 2 ? 'rgba(255,214,140,0.22)' : 'rgba(150,180,255,0.18)',
						filter: 'blur(30px)',
					}}
				/>
			))}
			<div
				style={{
					position: 'absolute',
					left: (1080 - W) / 2,
					top: 470 + (1 - rise) * 500,
					width: W,
					height: H,
					borderRadius: 90,
					background: '#111318',
					padding: 22,
					boxShadow: '0 40px 90px rgba(0,0,0,0.55)',
					transform: `rotate(${interpolate(rise, [0, 1], [6, -2])}deg)`,
				}}
			>
				<div style={{width: '100%', height: '100%', borderRadius: 70, background: '#f4f5f8', overflow: 'hidden', position: 'relative', fontFamily: FONT}}>
					<div style={{display: 'flex', justifyContent: 'space-between', padding: '26px 52px 0', fontSize: 30, fontWeight: 800, color: '#111'}}>
						<span>{p.time}</span>
						<span style={{display: 'flex', gap: 5, alignItems: 'flex-end'}}>
							{[12, 18, 24].map((h) => (
								<span key={h} style={{width: 8, height: h, background: '#111', borderRadius: 2}} />
							))}
						</span>
					</div>
					<div style={{textAlign: 'center', marginTop: 26}}>
						<div style={{width: 96, height: 96, borderRadius: '50%', background: '#24324f', margin: '0 auto', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#8ec5e8', fontSize: 44, fontWeight: 900}}>T</div>
						<div style={{fontSize: 30, fontWeight: 800, color: '#111', marginTop: 10}}>Theo</div>
					</div>
					<div style={{height: 2, background: '#dfe2e8', margin: '24px 0 10px'}} />
					<div style={{padding: '10px 34px', display: 'flex', flexDirection: 'column', gap: 22}}>
						{p.msgs
							.filter((m) => t >= m.at)
							.map((m, k) => {
								const s = spring({frame: frame - Math.round(m.at * FPS), fps: FPS, config: {damping: 14, stiffness: 240}});
								const mine = m.from === 'you';
								return (
									<div key={k} style={{display: 'flex', justifyContent: mine ? 'flex-end' : 'flex-start'}}>
										<div
											style={{
												maxWidth: 560,
												padding: '24px 32px',
												borderRadius: 38,
												fontSize: 44,
												fontWeight: 600,
												lineHeight: 1.25,
												background: mine ? '#2f80ed' : '#e4e6eb',
												color: mine ? 'white' : '#111',
												transform: `scale(${s})`,
												transformOrigin: mine ? 'right bottom' : 'left bottom',
											}}
										>
											{m.text}
										</div>
									</div>
								);
							})}
					</div>
				</div>
			</div>
		</AbsoluteFill>
	);
};

// ------------------------------------------------------------ end card
const EndCard: React.FC<{still?: string}> = ({still}) => {
	const frame = useCurrentFrame();
	const s = spring({frame, fps: FPS, config: {damping: 13, stiffness: 180}});
	return (
		<AbsoluteFill style={{background: '#0d0f16'}}>
			{still ? <Img src={staticFile(still)} style={{width: '100%', height: '100%', objectFit: 'cover', filter: 'blur(6px) brightness(0.55)'}} /> : null}
			<AbsoluteFill style={{alignItems: 'center', justifyContent: 'center', flexDirection: 'column', gap: 40}}>
				<div style={{fontFamily: FONT, fontWeight: 900, fontSize: 150, color: 'white', WebkitTextStroke: '16px #0b0b0f', paintOrder: 'stroke fill', transform: `scale(${s})`}}>
					PART <span style={{color: GOLD}}>2</span>?
				</div>
				<div
					style={{
						fontFamily: FONT,
						fontWeight: 800,
						fontSize: 56,
						color: '#0b0b0f',
						background: GOLD,
						padding: '22px 56px',
						borderRadius: 60,
						opacity: interpolate(frame, [8, 18], [0, 1], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'}),
					}}
				>
					Follow
				</div>
			</AbsoluteFill>
		</AbsoluteFill>
	);
};

// ------------------------------------------------------------ the Short
const captionY = (shot: PovShot) => (shot.startsWith('phone') ? 200 : shot === 'note' ? 1480 : shot === 'end' ? 1500 : 1180);

export const PovShort: React.FC<PovShortProps> = ({lines, endStill}) => {
	const {durationInFrames} = useVideoConfig();
	return (
		<AbsoluteFill style={{background: 'black'}}>
			{lines.map((l, i) => {
				const from = i === 0 ? 0 : Math.round(l.start * FPS);
				const to = i === lines.length - 1 ? durationInFrames : Math.round(lines[i + 1].start * FPS);
				return (
					<Sequence key={l.id} from={from} durationInFrames={Math.max(1, to - from)} name={`${l.id} ${l.shot}`}>
						{l.shot === 'end' ? <EndCard still={endStill} /> : l.shot.startsWith('phone') ? <Phone kind={l.shot} /> : <OffthreadVideo src={staticFile(`pov/${l.id}.mp4`)} muted style={{width: '100%', height: '100%'}} />}
					</Sequence>
				);
			})}
			{lines.filter((l) => l.shot !== 'end').map((l) => (
				<Sequence key={`c${l.id}`} from={Math.round(l.start * FPS)} durationInFrames={Math.max(1, Math.round((l.dur + 0.3) * FPS))} name={`caption ${l.id}`}>
					<Caption line={l} y={captionY(l.shot)} />
				</Sequence>
			))}
		</AbsoluteFill>
	);
};
