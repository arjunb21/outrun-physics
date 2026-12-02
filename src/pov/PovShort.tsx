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

export type PovLineProps = {id: string; shot: PovShot; text: string; gold: string[]; start: number; dur: number; tag?: string};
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
			{from: 'you', text: 'dinner tonight? 8pm?', at: 0.05},
			{from: 'him', text: 'cant. middle of a puzzle', at: 0.8},
			{from: 'him', text: 'its a really good one', at: 1.5},
		],
	},
};

const PhoneFrame: React.FC<{time: string; sky: [string, string]; children: React.ReactNode}> = ({time, sky, children}) => {
	const frame = useCurrentFrame();
	const rise = spring({frame, fps: FPS, config: {damping: 18, stiffness: 120}});
	const W = 720;
	const H = 1340;
	return (
		<AbsoluteFill style={{background: `linear-gradient(180deg, ${sky[0]} 0%, ${sky[1]} 100%)`}}>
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
						<span>{time}</span>
						<span style={{display: 'flex', gap: 5, alignItems: 'flex-end'}}>
							{[12, 18, 24].map((h) => (
								<span key={h} style={{width: 8, height: h, background: '#111', borderRadius: 2}} />
							))}
						</span>
					</div>
					{children}
				</div>
			</div>
		</AbsoluteFill>
	);
};

const ChatScreen: React.FC<{msgs: Msg[]}> = ({msgs}) => {
	const frame = useCurrentFrame();
	const t = frame / FPS;
	return (
		<>
			<div style={{textAlign: 'center', marginTop: 26}}>
				<div style={{width: 96, height: 96, borderRadius: '50%', background: '#24324f', margin: '0 auto', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#8ec5e8', fontSize: 44, fontWeight: 900}}>T</div>
				<div style={{fontSize: 30, fontWeight: 800, color: '#111', marginTop: 10}}>Theo</div>
			</div>
			<div style={{height: 2, background: '#dfe2e8', margin: '24px 0 10px'}} />
			<div style={{padding: '10px 34px', display: 'flex', flexDirection: 'column', gap: 22}}>
				{msgs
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
		</>
	);
};

const Star: React.FC<{size: number; fill: string}> = ({size, fill}) => (
	<svg width={size} height={size} viewBox="0 0 24 24">
		<polygon points="12,2 14.9,8.6 22,9.3 16.6,14 18.2,21 12,17.3 5.8,21 7.4,14 2,9.3 9.1,8.6" fill={fill} />
	</svg>
);

/** The VC's latest bet: a sandwich-rating app that just raised ten million. */
export const VC_BANNER_AT = 2.1;
const VcScreen: React.FC = () => {
	const frame = useCurrentFrame();
	const pop = spring({frame: frame - Math.round(VC_BANNER_AT * FPS), fps: FPS, config: {damping: 11, stiffness: 200}});
	const layer = (h: number, c: string, r = 10, w = 150) => <div style={{width: w, height: h, background: c, borderRadius: r, margin: '0 auto'}} />;
	return (
		<div style={{padding: '40px 44px 0', position: 'relative', height: '100%'}}>
			<div style={{display: 'flex', gap: 34, alignItems: 'center'}}>
				<div style={{width: 200, height: 200, borderRadius: 46, background: 'linear-gradient(160deg,#4dabf7,#1c64d1)', display: 'flex', flexDirection: 'column', justifyContent: 'center', gap: 5, boxShadow: '0 10px 24px rgba(0,0,0,0.18)'}}>
					{layer(34, '#f3c27a', 30)}
					{layer(14, '#5cbf4a', 8, 160)}
					{layer(14, '#e0453a', 8, 140)}
					{layer(12, '#ffe066', 6, 156)}
					{layer(28, '#e7b065', 16)}
				</div>
				<div>
					<div style={{fontSize: 54, fontWeight: 900, color: '#111'}}>Sandwichly</div>
					<div style={{fontSize: 30, fontWeight: 600, color: '#666', marginTop: 6}}>Rate every sandwich you eat</div>
					<div style={{display: 'flex', gap: 4, marginTop: 14, alignItems: 'center'}}>
						{[0, 1, 2, 3, 4].map((k) => (
							<Star key={k} size={34} fill="#f5b301" />
						))}
						<span style={{fontSize: 30, fontWeight: 800, color: '#111', marginLeft: 10}}>4.9</span>
					</div>
				</div>
			</div>
			<div style={{marginTop: 46, display: 'flex', flexDirection: 'column', gap: 20}}>
				{[
					['BLT, corner deli', '10/10, life changing'],
					['Ham and cheese', '6/10, honest'],
					['Gas station tuna', '2/10, brave'],
				].map(([a, b], k) => (
					<div key={k} style={{background: '#e9ebf0', borderRadius: 30, padding: '22px 30px'}}>
						<div style={{fontSize: 36, fontWeight: 800, color: '#111'}}>{a}</div>
						<div style={{fontSize: 30, fontWeight: 600, color: '#555', marginTop: 4}}>{b}</div>
					</div>
				))}
			</div>
			<div
				style={{
					position: 'absolute',
					left: 30,
					right: 30,
					top: 560,
					padding: '34px 30px',
					borderRadius: 36,
					background: '#16a34a',
					color: 'white',
					textAlign: 'center',
					transform: `scale(${pop}) rotate(${interpolate(pop, [0, 1], [-8, -3])}deg)`,
					boxShadow: '0 18px 40px rgba(0,0,0,0.3)',
				}}
			>
				<div style={{fontSize: 34, fontWeight: 800, opacity: 0.9}}>JUST RAISED</div>
				<div style={{fontSize: 78, fontWeight: 900, lineHeight: 1.05}}>$10,000,000</div>
				<div style={{fontSize: 34, fontWeight: 800, opacity: 0.9}}>Series A</div>
			</div>
			{pop > 0.05
				? Array.from({length: 26}, (_, k) => {
						const t = Math.max(0, frame - Math.round(VC_BANNER_AT * FPS)) / FPS;
						const ang = (k / 26) * Math.PI * 2 + k;
						const d = 120 + t * (380 + (k % 5) * 60);
						return (
							<div
								key={k}
								style={{
									position: 'absolute',
									left: 338 + Math.cos(ang) * d,
									top: 700 + Math.sin(ang) * d * 0.8 + t * t * 500,
									width: 18,
									height: 10,
									borderRadius: 3,
									background: ['#ffd43b', '#ff6b6b', '#4dabf7', '#51cf66'][k % 4],
									transform: `rotate(${k * 40 + t * 400}deg)`,
									opacity: Math.max(0, 1 - t / 2.2),
								}}
							/>
						);
					})
				: null}
		</div>
	);
};

const Phone: React.FC<{kind: string}> = ({kind}) => {
	if (kind === 'phone-vc')
		return (
			<PhoneFrame time="11:02" sky={['#1f3b2f', '#c9a64a']}>
				<VcScreen />
			</PhoneFrame>
		);
	const p = PHONES[kind];
	return (
		<PhoneFrame time={p.time} sky={p.sky}>
			<ChatScreen msgs={p.msgs} />
		</PhoneFrame>
	);
};

// ------------------------------------------------------------ job label
const JobTag: React.FC<{label: string}> = ({label}) => {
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
					transform: `scale(${s}) translateY(${(1 - s) * -40}px)`,
				}}
			>
				{label}
			</div>
		</div>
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
const captionY = (shot: PovShot) => (shot.startsWith('phone') ? 250 : shot === 'note' ? 1480 : shot === 'end' ? 1500 : 1180);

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
						{l.tag ? <JobTag label={l.tag} /> : null}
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
