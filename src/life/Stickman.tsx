/**
 * The LIFE series' stick figures, drawn in SVG: a jointed skeleton (angles per
 * pose, animated over time), a face per expression with blinking, props held
 * in the hands, an accessory for the hero, and a look for each other
 * character (teacher, mom, bully, ...). All original drawings.
 *
 * Coordinates: the figure stands on (0, 0), about 300 units tall; draw it
 * inside <g transform="translate(x, y) scale(s)">.
 */
import React from 'react';
import type {Accessory, Face, Pose, Prop, Who} from './schema';

export const INK = '#1f1d24';
const OTHER_INK = '#3b3842';
const HEAD_R = 30;
const TORSO = 100;
const UPPER = 52;
const LOWER = 50;
const THIGH = 62;
const SHIN = 60;

type Limb = [number, number]; // [upper angle, lower angle relative to upper], degrees; 0 = straight down, + = towards screen right
type Skeleton = {lean: number; tilt: number; armL: Limb; armR: Limb; legL: Limb; legR: Limb; lift: number; lying?: boolean; seated?: boolean};

const rad = (d: number) => (d * Math.PI) / 180;
const dir = (deg: number): [number, number] => [Math.sin(rad(deg)), Math.cos(rad(deg))];
const wave = (t: number, hz: number, phase = 0) => Math.sin(2 * Math.PI * hz * t + phase);

/** The skeleton for a pose at time t (seconds since the beat started). */
export const skeleton = (pose: Pose, t: number, seed = 0): Skeleton => {
	const breathe = wave(t, 0.3, seed) * 1.5;
	const base: Skeleton = {lean: 0, tilt: wave(t, 0.21, seed) * 2, armL: [-10 + breathe, -6], armR: [10 - breathe, 6], legL: [-7, 0], legR: [7, 0], lift: 0};
	switch (pose) {
		case 'walk': {
			const s = wave(t, 1.7, seed);
			return {...base, lean: 3, armL: [-24 * s, -18], armR: [24 * s, 18], legL: [26 * s, Math.max(0, -30 * s)], legR: [-26 * s, Math.max(0, 30 * s)], lift: Math.abs(s) * 5};
		}
		case 'run': {
			const s = wave(t, 2.8, seed);
			return {...base, lean: 14, armL: [-55 * s, -80], armR: [55 * s, 80], legL: [48 * s, -60 * Math.max(0, s) - 10], legR: [-48 * s, -60 * Math.max(0, -s) - 10], lift: Math.abs(s) * 14};
		}
		case 'sit':
			return {...base, armL: [-20, 60], armR: [20, -60], legL: [-80, 80], legR: [-70, 70], lift: -THIGH + 4, seated: true};
		case 'sleep':
			return {...base, tilt: 0, armL: [-15, -10], armR: [15, 10], legL: [-4, 0], legR: [4, 0], lying: true};
		case 'think':
			return {...base, tilt: 8 + wave(t, 0.4, seed) * 3, armL: [-28, 105], armR: [28, 150], legL: [-6, 0], legR: [9, 0]};
		case 'point':
			return {...base, armR: [92 + wave(t, 1.2, seed) * 3, 0], armL: [-12, -8]};
		case 'wave':
			return {...base, armR: [150, 25 + wave(t, 2.2, seed) * 28], armL: [-12, -8]};
		case 'shrug':
			return {...base, tilt: 10 * wave(t, 0.5, seed), armL: [-62, -100], armR: [62, 100], lift: 0};
		case 'facepalm':
			return {...base, tilt: -12, lean: 6, armR: [-28, -150], armL: [-14, -10]};
		case 'cheer': {
			const j = Math.max(0, wave(t, 1.6, seed));
			return {...base, armL: [-160 + wave(t, 3, seed) * 8, -10], armR: [160 - wave(t, 3, seed) * 8, 10], legL: [-10 - 8 * j, 0], legR: [10 + 8 * j, 0], lift: 22 * j};
		}
		case 'shocked': {
			const jit = wave(t, 9, seed) * 1.2;
			return {...base, lean: -6 + jit, tilt: -6, armL: [-140, -25], armR: [140, 25], legL: [-12, 0], legR: [12, 0]};
		}
		case 'write':
			return {...base, armR: [118 + wave(t, 3.1, seed) * 6, -20 + wave(t, 4.3, seed) * 10], armL: [-12, -8], tilt: 5};
		case 'read':
			return {...base, tilt: 10, armL: [-22, 115], armR: [22, -115]};
		case 'present':
			return {...base, armR: [70 + wave(t, 0.8, seed) * 6, -40], armL: [-18, -12]};
		case 'slump':
			return {...base, lean: 9, tilt: 22, armL: [-3, 0], armR: [3, 0], legL: [-5, 0], legR: [5, 0]};
		case 'jump': {
			const j = Math.max(0, wave(t, 1.4, seed));
			return {...base, armL: [-150, -20], armR: [150, 20], legL: [-25 * j - 5, 40 * j], legR: [25 * j + 5, -40 * j], lift: 60 * j};
		}
		default:
			return base;
	}
};

const limbPts = (x: number, y: number, [a, b]: Limb, l1: number, l2: number) => {
	const [dx1, dy1] = dir(a);
	const ex = x + dx1 * l1;
	const ey = y + dy1 * l1;
	const [dx2, dy2] = dir(a + b);
	return {elbow: [ex, ey] as [number, number], hand: [ex + dx2 * l2, ey + dy2 * l2] as [number, number]};
};

// ---------- faces ----------
const Eyes: React.FC<{face: Face; blink: boolean; ink: string}> = ({face, blink, ink}) => {
	const L = -11;
	const R = 11;
	const y = -5;
	const closed = (cx: number, up = false) => <path d={up ? `M ${cx - 6} ${y + 2} Q ${cx} ${y - 5} ${cx + 6} ${y + 2}` : `M ${cx - 6} ${y - 1} Q ${cx} ${y + 5} ${cx + 6} ${y - 1}`} stroke={ink} strokeWidth={3.2} fill="none" strokeLinecap="round" />;
	const star = (cx: number) => <path d={Array.from({length: 10}, (_, i) => `${i ? 'L' : 'M'} ${cx + Math.sin((i * Math.PI) / 5) * (i % 2 ? 3 : 8)} ${y - Math.cos((i * Math.PI) / 5) * (i % 2 ? 3 : 8)}`).join(' ') + ' Z'} fill="#f2b705" stroke={ink} strokeWidth={1.2} />;
	if (face === 'sleepy') return <>{closed(L)}{closed(R)}</>;
	if (face === 'laughing') return <>{closed(L, true)}{closed(R, true)}</>;
	if (face === 'starry') return <>{star(L)}{star(R)}</>;
	if (blink && face !== 'shocked') return <>{closed(L)}{closed(R)}</>;
	if (face === 'shocked')
		return (
			<>
				{[L, R].map((cx) => (
					<g key={cx}>
						<circle cx={cx} cy={y} r={7} fill="#fff" stroke={ink} strokeWidth={2.4} />
						<circle cx={cx} cy={y} r={2.6} fill={ink} />
					</g>
				))}
			</>
		);
	if (face === 'smug' || face === 'bored')
		return (
			<>
				{[L, R].map((cx) => (
					<g key={cx}>
						<circle cx={cx} cy={y + 1} r={3.4} fill={ink} />
						<line x1={cx - 6} x2={cx + 6} y1={y - 1.5} y2={y - 1.5} stroke={ink} strokeWidth={3} strokeLinecap="round" />
					</g>
				))}
			</>
		);
	const dx = face === 'thinking' ? 2.5 : 0;
	const dy = face === 'thinking' ? -2.5 : 0;
	return (
		<>
			<circle cx={L + dx} cy={y + dy} r={3.6} fill={ink} />
			<circle cx={R + dx} cy={y + dy} r={3.6} fill={ink} />
		</>
	);
};

const Brows: React.FC<{face: Face; ink: string}> = ({face, ink}) => {
	const s = {stroke: ink, strokeWidth: 3, strokeLinecap: 'round' as const};
	if (face === 'angry')
		return (
			<>
				<line x1={-17} y1={-17} x2={-6} y2={-12} {...s} />
				<line x1={17} y1={-17} x2={6} y2={-12} {...s} />
			</>
		);
	if (face === 'worried' || face === 'sad')
		return (
			<>
				<line x1={-17} y1={-13} x2={-6} y2={-17} {...s} />
				<line x1={17} y1={-13} x2={6} y2={-17} {...s} />
			</>
		);
	if (face === 'smug' || face === 'thinking') return <path d="M 5 -19 Q 11 -23 17 -18" fill="none" {...s} />;
	if (face === 'shocked')
		return (
			<>
				<path d="M -17 -19 Q -11 -24 -5 -20" fill="none" {...s} />
				<path d="M 17 -19 Q 11 -24 5 -20" fill="none" {...s} />
			</>
		);
	return null;
};

const Mouth: React.FC<{face: Face; talk: number; ink: string}> = ({face, talk, ink}) => {
	const s = {stroke: ink, strokeWidth: 3.2, strokeLinecap: 'round' as const, fill: 'none'};
	const y = 11;
	switch (face) {
		case 'happy':
		case 'starry':
			return <path d={`M -10 ${y - 2} Q 0 ${y + 9 + talk * 3} 10 ${y - 2}`} {...s} />;
		case 'laughing':
			return <path d={`M -12 ${y - 3} Q 0 ${y + 16 + talk * 2} 12 ${y - 3} Z`} fill={ink} stroke={ink} strokeWidth={2} strokeLinejoin="round" />;
		case 'smug':
			return <path d={`M -9 ${y + 1} Q 3 ${y + 5} 11 ${y - 4}`} {...s} />;
		case 'shocked':
			return <ellipse cx={0} cy={y + 2} rx={5.5} ry={7 + talk * 2} fill={ink} />;
		case 'worried':
			return <path d={`M -10 ${y + 2} q 5 -4 10 0 q 5 4 10 0`} {...s} />;
		case 'sad':
		case 'angry':
			return <path d={`M -9 ${y + 5} Q 0 ${y - 3} 9 ${y + 5}`} {...s} />;
		case 'sleepy':
			return <circle cx={2} cy={y + 2} r={3.5} {...s} />;
		case 'thinking':
			return <line x1={-2} x2={9} y1={y + 2} y2={y} {...s} />;
		case 'bored':
			return <line x1={-7} x2={7} y1={y + 3} y2={y + 3} {...s} />;
		default:
			return talk > 0.15 ? <ellipse cx={0} cy={y + 1} rx={6} ry={2 + talk * 4} fill={ink} /> : <path d={`M -7 ${y} Q 0 ${y + 4} 7 ${y}`} {...s} />;
	}
};

// ---------- props ----------
const PropShape: React.FC<{prop: Prop; t: number}> = ({prop, t}) => {
	const line = {stroke: INK, strokeWidth: 3, strokeLinejoin: 'round' as const};
	switch (prop) {
		case 'book':
			return (
				<g>
					<rect x={-26} y={-20} width={52} height={36} rx={3} fill="#d9534f" {...line} />
					<line x1={0} y1={-20} x2={0} y2={16} {...line} />
					<rect x={-22} y={-16} width={18} height={4} fill="#fff" opacity={0.7} />
				</g>
			);
		case 'phone':
			return (
				<g>
					<rect x={-11} y={-20} width={22} height={38} rx={4} fill="#2b2d42" {...line} />
					<rect x={-7.5} y={-15} width={15} height={26} rx={2} fill="#8ecae6" />
				</g>
			);
		case 'pencil':
			return (
				<g transform="rotate(-35)">
					<rect x={-4} y={-30} width={8} height={44} fill="#f6c343" {...line} />
					<path d="M -4 14 L 0 24 L 4 14 Z" fill="#f2d7b6" {...line} />
				</g>
			);
		case 'laptop':
			return (
				<g>
					<rect x={-34} y={-30} width={68} height={42} rx={4} fill="#9aa5b1" {...line} />
					<rect x={-29} y={-25} width={58} height={32} fill="#cfe8ff" />
					<rect x={-42} y={12} width={84} height={8} rx={3} fill="#7b8794" {...line} />
				</g>
			);
		case 'mug':
			return (
				<g>
					<path d="M -14 -14 L 14 -14 L 12 16 L -12 16 Z" fill="#f4a261" {...line} />
					<path d="M 14 -8 q 12 2 0 16" fill="none" {...line} />
					{[0, 1].map((k) => (
						<path key={k} d={`M ${-5 + k * 9} -20 q ${4 * Math.sin(t * 3 + k)} -8 0 -16`} stroke="#9aa0a6" strokeWidth={2.5} fill="none" opacity={0.7} />
					))}
				</g>
			);
		case 'toast':
			return <path d="M -18 16 L -18 -6 Q -22 -22 0 -22 Q 22 -22 18 -6 L 18 16 Z" fill="#e0a458" {...line} />;
		case 'paper':
			return (
				<g>
					<rect x={-20} y={-26} width={40} height={52} fill="#fff" {...line} />
					{[-14, -5, 4, 13].map((y) => (
						<line key={y} x1={-13} x2={13} y1={y} y2={y} stroke="#9aa0a6" strokeWidth={2} />
					))}
				</g>
			);
		case 'trophy':
			return (
				<g>
					<path d="M -18 -26 L 18 -26 Q 18 4 0 6 Q -18 4 -18 -26 Z" fill="#f2b705" {...line} />
					<rect x={-4} y={6} width={8} height={10} fill="#f2b705" {...line} />
					<rect x={-14} y={16} width={28} height={8} fill="#8d6e63" {...line} />
				</g>
			);
		case 'beaker':
			return (
				<g>
					<path d="M -8 -28 L 8 -28 L 8 -8 L 20 18 L -20 18 L -8 -8 Z" fill="#e8f6ff" {...line} />
					<path d="M -15 6 L 15 6 L 20 18 L -20 18 Z" fill="#52d273" />
					{[0, 1, 2].map((k) => (
						<circle key={k} cx={-6 + k * 6} cy={2 - ((t * 20 + k * 9) % 30)} r={2.5} fill="#52d273" opacity={0.8} />
					))}
				</g>
			);
		case 'cube':
			return (
				<g>
					{[0, 1, 2].flatMap((r) =>
						[0, 1, 2].map((c) => <rect key={`${r}${c}`} x={-18 + c * 12} y={-18 + r * 12} width={12} height={12} fill={['#e63946', '#2a9d8f', '#f4a261', '#ffffff', '#457b9d', '#ffd166'][(r * 3 + c + Math.floor(t * 2)) % 6]} stroke={INK} strokeWidth={2} />),
					)}
				</g>
			);
		case 'ball':
			return (
				<g>
					<circle r={18} fill="#f3722c" {...line} />
					<path d="M -18 0 L 18 0 M 0 -18 Q 10 0 0 18 M 0 -18 Q -10 0 0 18" stroke={INK} strokeWidth={2} fill="none" />
				</g>
			);
		case 'tray':
			return (
				<g>
					<rect x={-38} y={-4} width={76} height={10} rx={3} fill="#adb5bd" {...line} />
					<circle cx={-16} cy={-12} r={10} fill="#f4a261" {...line} />
					<rect x={4} y={-20} width={22} height={16} rx={4} fill="#90be6d" {...line} />
				</g>
			);
		case 'microphone':
			return (
				<g>
					<rect x={-4} y={-6} width={8} height={30} rx={3} fill="#495057" {...line} />
					<circle cx={0} cy={-14} r={10} fill="#adb5bd" {...line} />
				</g>
			);
		case 'toothbrush':
			return (
				<g transform="rotate(-70)">
					<rect x={-3} y={-30} width={6} height={44} rx={3} fill="#4cc9f0" {...line} />
					<rect x={-5} y={-38} width={10} height={9} fill="#fff" {...line} />
				</g>
			);
		default:
			return null;
	}
};

// ---------- character looks ----------
type Look = {scale: number; ink: string; accent: string};
export const lookOf = (who: Who | 'hero'): Look => {
	switch (who) {
		case 'teacher':
			return {scale: 1.06, ink: OTHER_INK, accent: '#457b9d'};
		case 'bully':
			return {scale: 1.14, ink: OTHER_INK, accent: '#e63946'};
		case 'principal':
			return {scale: 1.1, ink: OTHER_INK, accent: '#7b2cbf'};
		case 'dad':
			return {scale: 1.12, ink: OTHER_INK, accent: '#2a9d8f'};
		case 'mom':
			return {scale: 1.04, ink: OTHER_INK, accent: '#e76f9a'};
		case 'scientist':
			return {scale: 1.05, ink: OTHER_INK, accent: '#52d273'};
		case 'reporter':
			return {scale: 1.04, ink: OTHER_INK, accent: '#f4a261'};
		case 'friend':
			return {scale: 0.98, ink: OTHER_INK, accent: '#43aa8b'};
		case 'classmate':
			return {scale: 0.97, ink: OTHER_INK, accent: '#f8961e'};
		default:
			return {scale: 1, ink: INK, accent: '#e9c46a'};
	}
};

const HeadGear: React.FC<{who: Who | 'hero'; accessory: Accessory; ink: string; accent: string}> = ({who, accessory, ink, accent}) => {
	const s = {stroke: ink, strokeWidth: 3, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const};
	const out: React.ReactNode[] = [];
	const acc = who === 'hero' ? accessory : 'none';
	if (who === 'teacher' || who === 'scientist' || acc === 'glasses')
		out.push(
			<g key="glasses">
				<circle cx={-11} cy={-5} r={9} fill="none" {...s} />
				<circle cx={11} cy={-5} r={9} fill="none" {...s} />
				<line x1={-2} x2={2} y1={-5} y2={-5} {...s} />
			</g>,
		);
	if (who === 'scientist') out.push(<rect key="goggles" x={-22} y={-34} width={44} height={10} rx={5} fill="#8ecae6" {...s} />);
	if (who === 'bully') out.push(<path key="cap" d="M -28 -16 Q -26 -40 2 -40 Q 28 -38 28 -16 Z M -28 -18 L -48 -14" fill={accent} {...s} />);
	if (acc === 'cap') out.push(<path key="cap" d="M -28 -16 Q -26 -40 0 -40 Q 28 -38 28 -16 Z M 26 -18 L 48 -14" fill={accent} {...s} />);
	if (who === 'friend') out.push(<path key="beanie" d="M -29 -12 Q -30 -42 0 -42 Q 30 -42 29 -12 Z" fill={accent} {...s} />);
	if (who === 'classmate') out.push(<path key="hair" d="M -20 -24 L -14 -38 L -6 -27 L 2 -40 L 9 -27 L 17 -37 L 20 -23" fill="none" {...s} />);
	if (who === 'mom')
		out.push(
			<g key="hair">
				<circle cx={0} cy={-36} r={11} fill={ink} />
				<path d="M -29 -4 Q -32 -30 0 -32 Q 32 -30 29 -4" fill="none" stroke={ink} strokeWidth={5} />
			</g>,
		);
	if (who === 'dad') out.push(<path key="stache" d="M -12 5 Q -6 0 0 5 Q 6 0 12 5 Q 6 9 0 6 Q -6 9 -12 5 Z" fill={ink} />);
	if (who === 'principal') out.push(<path key="shine" d="M -14 -20 Q -8 -26 0 -26" stroke="#fff" strokeWidth={3} fill="none" opacity={0.8} />);
	if (acc === 'headphones')
		out.push(
			<g key="hp">
				<path d="M -30 0 Q -32 -42 0 -42 Q 32 -42 30 0" fill="none" stroke={ink} strokeWidth={5} />
				<rect x={-36} y={-8} width={10} height={20} rx={4} fill={accent} {...s} />
				<rect x={26} y={-8} width={10} height={20} rx={4} fill={accent} {...s} />
			</g>,
		);
	if (acc === 'crown') out.push(<path key="crown" d="M -18 -26 L -18 -46 L -9 -36 L 0 -50 L 9 -36 L 18 -46 L 18 -26 Z" fill="#f2b705" {...s} />);
	return <>{out}</>;
};

export const Stickman: React.FC<{
	pose: Pose;
	face: Face;
	prop?: Prop;
	who?: Who | 'hero';
	accessory?: Accessory;
	t: number;
	/** 0..1 while this figure is the one being talked about (mouth moves a little) */
	talk?: number;
	seed?: number;
	flip?: boolean;
	/** A light outline, for dark places */
	halo?: boolean;
}> = ({pose, face, prop = 'none', who = 'hero', accessory = 'none', t, talk = 0, seed = 0, flip = false, halo = false}) => {
	const look = lookOf(who);
	const ink = look.ink;
	const sk = skeleton(pose, t, seed);
	const hipY = -(THIGH + SHIN) - sk.lift;
	const neckY = hipY - TORSO;
	const leanDx = Math.sin(rad(sk.lean)) * TORSO;
	const neck: [number, number] = [leanDx, neckY + (1 - Math.cos(rad(sk.lean))) * TORSO];
	const shoulder: [number, number] = [neck[0] - leanDx * 0.1, neck[1] + 10];
	const headC: [number, number] = [neck[0] + Math.sin(rad(sk.lean + sk.tilt)) * (HEAD_R + 6), neck[1] - Math.cos(rad(sk.lean + sk.tilt)) * (HEAD_R + 6)];
	const armL = limbPts(shoulder[0], shoulder[1], sk.armL, UPPER, LOWER);
	const armR = limbPts(shoulder[0], shoulder[1], sk.armR, UPPER, LOWER);
	const legL = limbPts(0, hipY, sk.legL, THIGH, SHIN);
	const legR = limbPts(0, hipY, sk.legR, THIGH, SHIN);
	const blink = (t * 1000 + seed * 977) % 3700 < 130;
	const talkAmt = talk * Math.max(0, wave(t, 5.3, seed) * 0.5 + wave(t, 7.9, seed) * 0.5);
	const stroke = {stroke: ink, strokeWidth: 9, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, fill: 'none'};
	const pl = (pts: [number, number][]) => pts.map((p, i) => `${i ? 'L' : 'M'} ${p[0].toFixed(1)} ${p[1].toFixed(1)}`).join(' ');
	const twoHands = prop === 'book' || prop === 'tray' || prop === 'laptop' || prop === 'paper';
	const propAt: [number, number] = twoHands ? [(armL.hand[0] + armR.hand[0]) / 2, (armL.hand[1] + armR.hand[1]) / 2 - 6] : [armR.hand[0] + 6, armR.hand[1] - 4];
	const backpack = prop === 'backpack' || (who === 'hero' && accessory === 'cape' ? false : false);
	const body = (
		<g>
			{who === 'hero' && accessory === 'cape' ? <path d={`M ${shoulder[0] - 16} ${shoulder[1]} L ${shoulder[0] + 16} ${shoulder[1]} L ${18 + wave(t, 1.3, seed) * 6} ${hipY + 30} L ${-22 + wave(t, 1.3, seed) * 6} ${hipY + 26} Z`} fill="#e63946" stroke={INK} strokeWidth={3} /> : null}
			{who === 'scientist' ? <path d={`M ${shoulder[0] - 22} ${shoulder[1] - 2} L ${shoulder[0] + 22} ${shoulder[1] - 2} L 30 ${hipY + 40} L -30 ${hipY + 40} Z`} fill="#ffffff" stroke={ink} strokeWidth={3} /> : null}
			{backpack ? <rect x={shoulder[0] - 30} y={shoulder[1] + 6} width={24} height={54} rx={8} fill="#4361ee" stroke={INK} strokeWidth={3} /> : null}
			{halo ? (
				<g opacity={0.85}>
					{[pl([legL.hand, legL.elbow, [0, hipY], legR.elbow, legR.hand]), pl([[0, hipY], neck]), pl([armL.hand, armL.elbow, shoulder, armR.elbow, armR.hand])].map((d, k) => (
						<path key={k} d={d} {...stroke} stroke="#f8f9fa" strokeWidth={17} />
					))}
					<circle cx={headC[0]} cy={headC[1]} r={HEAD_R + 6} fill="#f8f9fa" />
				</g>
			) : null}
			<path d={pl([legL.hand, legL.elbow, [0, hipY], legR.elbow, legR.hand])} {...stroke} />
			{who === 'hero' ? <path d={pl([[0, hipY + 6], [neck[0] * 0.96, neck[1] + 6]])} {...stroke} stroke="#f2b705" strokeWidth={22} /> : null}
			<path d={pl([[0, hipY], neck])} {...stroke} />
			<path d={pl([armL.hand, armL.elbow, shoulder, armR.elbow, armR.hand])} {...stroke} />
			{who === 'teacher' || who === 'principal' || who === 'reporter' || who === 'dad' ? <path d={`M ${neck[0]} ${neck[1] + 4} l -6 10 l 6 30 l 6 -30 Z`} fill={look.accent} stroke={ink} strokeWidth={2.5} /> : null}
			{who === 'hero' && accessory === 'bowtie' ? <path d={`M ${neck[0]} ${neck[1] + 8} l -14 -8 l 0 16 Z M ${neck[0]} ${neck[1] + 8} l 14 -8 l 0 16 Z`} fill="#e63946" stroke={INK} strokeWidth={2.5} /> : null}
			<g transform={`translate(${headC[0].toFixed(1)} ${headC[1].toFixed(1)}) rotate(${(sk.lean + sk.tilt).toFixed(1)})`}>
				<circle r={HEAD_R} fill="#ffffff" stroke={ink} strokeWidth={6} />
				<Eyes face={face} blink={blink} ink={ink} />
				<Brows face={face} ink={ink} />
				<Mouth face={face} talk={talkAmt} ink={ink} />
				{face === 'worried' ? <path d="M 24 -14 q 5 8 0 12 q -5 -4 0 -12 Z" fill="#8ecae6" /> : null}
				{face === 'sad' ? <path d={`M -12 ${4 + ((t * 30) % 14)} q 3 5 0 7 q -3 -2 0 -7 Z`} fill="#8ecae6" /> : null}
				{face === 'angry' || face === 'shocked' ? null : null}
				<HeadGear who={who} accessory={accessory} ink={ink} accent={look.accent} />
			</g>
			{prop !== 'none' && prop !== 'backpack' ? (
				<g transform={`translate(${propAt[0].toFixed(1)} ${propAt[1].toFixed(1)})`}>
					<PropShape prop={prop} t={t} />
				</g>
			) : null}
		</g>
	);
	const lying = sk.lying ? `translate(${-hipY * 0.55} -26) rotate(-90)` : '';
	return (
		<g transform={`scale(${(flip ? -1 : 1) * look.scale} ${look.scale}) ${lying}`}>
			{body}
			{sk.lying ? (
				<g transform="rotate(90)">
					{[0, 1, 2].map((k) => {
						const u = (t * 0.6 + k / 3) % 1;
						return (
							<text key={k} x={60 + u * 40} y={-150 - u * 70} fontSize={26 + u * 16} fontFamily="sans-serif" fontWeight={800} fill={INK} opacity={Math.sin(u * Math.PI)}>
								z
							</text>
						);
					})}
				</g>
			) : null}
		</g>
	);
};

/** A dog, for the scenes that call for one. */
export const Dog: React.FC<{t: number; seed?: number; flip?: boolean}> = ({t, seed = 0, flip}) => {
	const wag = wave(t, 3, seed) * 18;
	const s = {stroke: OTHER_INK, strokeWidth: 6, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const};
	return (
		<g transform={`scale(${flip ? -1 : 1} 1)`}>
			<path d={`M -40 -40 q -20 ${-20 - wag} -24 ${-36 - wag / 2}`} fill="none" {...s} />
			<ellipse cx={0} cy={-46} rx={46} ry={22} fill="#e9c46a" {...s} />
			{[-30, -14, 14, 30].map((x, i) => (
				<line key={x} x1={x} y1={-30} x2={x + (i % 2 ? 4 : -4) * wave(t, 2, seed)} y2={0} {...s} />
			))}
			<circle cx={48} cy={-72} r={22} fill="#e9c46a" {...s} />
			<path d="M 36 -88 q -14 -4 -12 18" fill="#b07d3c" {...s} />
			<circle cx={54} cy={-76} r={3.5} fill={OTHER_INK} />
			<circle cx={68} cy={-68} r={4} fill={OTHER_INK} />
		</g>
	);
};

/** A row of small cheering figures at the back. */
export const Crowd: React.FC<{t: number; seed?: number}> = ({t, seed = 0}) => (
	<g>
		{[-200, -100, 0, 100, 200].map((x, i) => (
			<g key={x} transform={`translate(${x} 0) scale(0.55)`}>
				<Stickman pose={i % 2 ? 'cheer' : 'wave'} face={i % 3 ? 'happy' : 'laughing'} who="classmate" t={t + i * 0.37} seed={seed + i} />
			</g>
		))}
	</g>
);
