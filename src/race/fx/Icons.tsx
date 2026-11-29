/**
 * Flat yardstick icons, drawn in code (100x100 viewBox), in the channel's
 * palette: ivory shapes with gold accents and ink outlines. Generic shapes
 * only: no real logos, brands or people.
 */
import React from 'react';
import type {IconId} from './compare';

const INK = '#070a12';
const IV = '#f4efe4';
const GOLD = '#e9c46a';
const BLUE = '#5fd0e0';
const RED = '#ff8a6b';
const S = {stroke: INK, strokeWidth: 3.5, strokeLinejoin: 'round' as const, strokeLinecap: 'round' as const};

const shapes: Record<IconId, React.ReactNode> = {
	ant: (
		<g {...S} fill={INK} stroke={IV}>
			<ellipse cx={30} cy={58} rx={12} ry={9} />
			<ellipse cx={50} cy={56} rx={9} ry={7} />
			<ellipse cx={70} cy={54} rx={14} ry={11} />
			<path d="M26 66 L18 80 M50 62 L48 80 M68 64 L78 80 M30 50 L22 36 M30 50 L36 34" fill="none" />
		</g>
	),
	coin: (
		<g {...S}>
			<circle cx={50} cy={50} r={34} fill={GOLD} />
			<circle cx={50} cy={50} r={24} fill="none" />
			<path d="M44 38 L56 38 L50 62 Z" fill={INK} />
		</g>
	),
	phone: (
		<g {...S}>
			<rect x={30} y={12} width={40} height={76} rx={7} fill={IV} />
			<rect x={35} y={20} width={30} height={56} rx={2} fill={BLUE} />
			<circle cx={50} cy={82} r={2.5} fill={INK} />
		</g>
	),
	cat: (
		<g {...S} fill={IV}>
			<path d="M20 80 Q22 50 40 46 L36 28 L48 40 L58 40 L66 26 L66 46 Q82 54 80 80 Z" />
			<circle cx={46} cy={56} r={3} fill={INK} />
			<circle cx={62} cy={56} r={3} fill={INK} />
			<path d="M80 74 Q94 70 90 54" fill="none" />
		</g>
	),
	person: (
		<g {...S} fill={IV}>
			<circle cx={50} cy={22} r={11} />
			<path d="M36 40 L64 40 L60 64 L40 64 Z" />
			<path d="M42 64 L38 90 M58 64 L62 90 M36 42 L26 62 M64 42 L74 62" fill="none" />
		</g>
	),
	giraffe: (
		<g {...S} fill={GOLD}>
			<path d="M26 92 L28 62 Q30 52 44 52 L60 52 L58 20 Q58 10 68 10 L76 14 L70 22 L68 54 Q74 62 72 92 M44 52 L42 92 M62 64 L60 92" />
			<circle cx={40} cy={64} r={3} fill={INK} stroke="none" />
			<circle cx={60} cy={34} r={3} fill={INK} stroke="none" />
		</g>
	),
	bus: (
		<g {...S}>
			<rect x={8} y={28} width={84} height={46} rx={8} fill={GOLD} />
			<rect x={16} y={36} width={16} height={14} fill={BLUE} />
			<rect x={38} y={36} width={16} height={14} fill={BLUE} />
			<rect x={60} y={36} width={16} height={14} fill={BLUE} />
			<circle cx={28} cy={76} r={8} fill={INK} />
			<circle cx={72} cy={76} r={8} fill={INK} />
		</g>
	),
	whale: (
		<g {...S}>
			<path d="M10 56 Q14 30 50 32 Q78 34 82 52 L94 40 L92 66 L82 60 Q74 76 46 76 Q16 76 10 56 Z" fill={BLUE} />
			<circle cx={28} cy={50} r={3} fill={INK} />
			<path d="M22 64 Q40 70 60 66" fill="none" />
		</g>
	),
	jet: (
		<g {...S} fill={IV}>
			<path d="M8 52 Q8 44 20 44 L84 44 Q94 46 94 50 Q94 54 84 56 L20 56 Q8 56 8 52 Z" />
			<path d="M44 46 L58 20 L66 20 L60 46 M44 56 L58 82 L66 82 L60 56 M18 46 L14 32 L22 32 L28 46" />
		</g>
	),
	pitch: (
		<g {...S}>
			<rect x={8} y={22} width={84} height={56} fill="#3e9a55" />
			<path d="M50 22 L50 78 M8 40 L20 40 L20 60 L8 60 M92 40 L80 40 L80 60 L92 60" fill="none" stroke={IV} />
			<circle cx={50} cy={50} r={10} fill="none" stroke={IV} />
		</g>
	),
	tower: (
		<g {...S} fill="none" stroke={GOLD} strokeWidth={4}>
			<path d="M50 6 L50 18 M44 18 L56 18 L64 54 L36 54 Z M36 54 L64 54 L80 94 L62 94 Q50 74 38 94 L20 94 Z M40 36 L60 36" />
		</g>
	),
	skyscraper: (
		<g {...S}>
			<path d="M50 4 L50 16 M42 16 L58 16 L62 40 L38 40 Z M36 40 L64 40 L68 94 L32 94 Z" fill={IV} />
			<path d="M44 50 L44 88 M50 50 L50 88 M56 50 L56 88" fill="none" stroke={BLUE} />
		</g>
	),
	mountain: (
		<g {...S}>
			<path d="M4 90 L40 22 L56 46 L66 34 L96 90 Z" fill="#8a94a8" />
			<path d="M32 38 L40 22 L50 38 L44 34 L38 40 Z M62 40 L66 34 L72 44 L68 42 Z" fill={IV} />
		</g>
	),
	cruise: (
		<g {...S}>
			<path d="M6 70 Q30 64 50 70 Q72 76 94 70" fill="none" stroke={IV} />
			<path d="M26 40 L74 40 Q84 42 84 46 Q84 50 74 52 L26 52 Q18 50 18 46 Q18 42 26 40 Z M44 42 L56 26 L62 26 L58 42 M44 50 L56 64 L62 64 L58 50" fill={IV} />
		</g>
	),
	balloon: (
		<g {...S}>
			<path d="M50 8 Q80 10 78 42 Q76 64 54 72 L46 72 Q24 64 22 42 Q20 10 50 8 Z" fill={IV} />
			<path d="M46 72 L44 84 L56 84 L54 72" fill={GOLD} />
		</g>
	),
	edge: (
		<g {...S}>
			<path d="M0 70 Q50 40 100 70 L100 100 L0 100 Z" fill={BLUE} />
			<path d="M0 62 Q50 32 100 62" fill="none" stroke={IV} strokeDasharray="6 6" />
			<circle cx={78} cy={22} r={4} fill={IV} stroke="none" />
			<circle cx={24} cy={16} r={3} fill={IV} stroke="none" />
		</g>
	),
	station: (
		<g {...S}>
			<rect x={8} y={20} width={22} height={60} fill={BLUE} />
			<rect x={70} y={20} width={22} height={60} fill={BLUE} />
			<path d="M30 50 L70 50" fill="none" stroke={IV} strokeWidth={6} />
			<rect x={40} y={40} width={20} height={20} rx={3} fill={IV} />
		</g>
	),
	gps: (
		<g {...S}>
			<rect x={40} y={38} width={20} height={24} rx={2} fill={GOLD} />
			<rect x={8} y={42} width={28} height={16} fill={BLUE} />
			<rect x={64} y={42} width={28} height={16} fill={BLUE} />
			<path d="M50 62 L50 76 M42 80 Q50 72 58 80" fill="none" stroke={IV} />
		</g>
	),
	geo: (
		<g {...S}>
			<circle cx={50} cy={50} r={20} fill={BLUE} />
			<circle cx={50} cy={50} r={40} fill="none" stroke={IV} strokeDasharray="5 6" />
			<rect x={84} y={44} width={10} height={12} fill={GOLD} />
		</g>
	),
	earth: (
		<g {...S}>
			<circle cx={50} cy={50} r={40} fill="#3a78c9" />
			<path d="M26 34 Q38 26 46 36 Q42 48 30 50 Z M56 54 Q70 50 74 62 Q66 74 56 70 Z" fill="#4fa463" />
		</g>
	),
	moon: (
		<g {...S}>
			<circle cx={50} cy={50} r={40} fill="#d8d3c8" />
			<circle cx={36} cy={40} r={8} fill="#b8b2a6" />
			<circle cx={62} cy={60} r={11} fill="#b8b2a6" />
			<circle cx={60} cy={30} r={5} fill="#b8b2a6" />
		</g>
	),
	l1: (
		<g {...S}>
			<circle cx={16} cy={50} r={10} fill="#3a78c9" />
			<circle cx={88} cy={50} r={10} fill={GOLD} />
			<path d="M26 50 L78 50" fill="none" stroke={IV} strokeDasharray="4 5" />
			<rect x={44} y={44} width={12} height={12} fill={IV} />
		</g>
	),
	venus: (
		<g {...S}>
			<circle cx={50} cy={50} r={38} fill="#e8c27a" />
			<path d="M20 40 Q50 30 80 42 M18 58 Q50 50 82 60" fill="none" stroke="#c99a4a" />
		</g>
	),
	mars: (
		<g {...S}>
			<circle cx={50} cy={50} r={38} fill="#d0643a" />
			<circle cx={38} cy={40} r={7} fill="#a84a26" />
			<path d="M40 22 Q50 18 60 22" fill="none" stroke={IV} />
		</g>
	),
	sun: (
		<g {...S}>
			<circle cx={50} cy={50} r={26} fill={GOLD} />
			{Array.from({length: 12}, (_, k) => {
				const a = (k / 12) * Math.PI * 2;
				return <path key={k} d={`M${50 + Math.cos(a) * 32} ${50 + Math.sin(a) * 32} L${50 + Math.cos(a) * 44} ${50 + Math.sin(a) * 44}`} fill="none" stroke={GOLD} strokeWidth={5} />;
			})}
		</g>
	),
	jupiter: (
		<g {...S}>
			<circle cx={50} cy={50} r={40} fill="#d9b48a" />
			<path d="M12 38 L88 38 M10 54 L90 54 M16 68 L84 68" fill="none" stroke="#a8784e" strokeWidth={5} />
			<ellipse cx={62} cy={62} rx={8} ry={5} fill={RED} />
		</g>
	),
	walker: (
		<g {...S} fill={IV}>
			<circle cx={56} cy={18} r={10} />
			<path d="M50 32 L44 60 L60 92 M44 60 L28 90 M48 40 L30 52 M50 38 L70 50" fill="none" strokeWidth={6} stroke={IV} />
		</g>
	),
	cheetah: (
		<g {...S}>
			<path d="M8 54 Q20 40 46 42 L72 40 Q84 34 92 42 L88 50 L76 50 Q70 60 60 60 L40 60 Q24 62 8 54 Z" fill={GOLD} />
			<path d="M30 60 L18 82 M42 60 L48 82 M62 60 L56 82 M72 54 L86 76" fill="none" />
			<circle cx={84} cy={42} r={2} fill={INK} />
		</g>
	),
	car: (
		<g {...S}>
			<path d="M6 64 L14 50 L40 46 L58 34 L76 36 L94 56 L94 66 Z" fill={RED} />
			<circle cx={26} cy={68} r={9} fill={INK} />
			<circle cx={78} cy={68} r={9} fill={INK} />
		</g>
	),
	train: (
		<g {...S}>
			<path d="M4 66 L4 44 Q4 34 18 34 L70 34 Q94 38 96 66 Z" fill={IV} />
			<path d="M60 40 L78 40 Q86 44 88 54 L60 54 Z" fill={BLUE} />
			<path d="M4 58 L92 58" fill="none" stroke={RED} strokeWidth={5} />
		</g>
	),
	sound: (
		<g {...S} fill="none" stroke={IV} strokeWidth={6}>
			<path d="M20 40 L32 40 L46 26 L46 74 L32 60 L20 60 Z" fill={IV} stroke={INK} strokeWidth={3.5} />
			<path d="M58 36 Q66 50 58 64 M68 26 Q82 50 68 74 M78 16 Q98 50 78 84" />
		</g>
	),
	bullet: (
		<g {...S}>
			<path d="M10 40 L60 40 Q90 42 92 50 Q90 58 60 60 L10 60 Z" fill={GOLD} />
			<path d="M10 40 L10 60 M18 40 L18 60" fill="none" />
			<path d="M-6 44 L4 44 M-10 56 L2 56" fill="none" stroke={IV} />
		</g>
	),
	rocket: (
		<g {...S}>
			<path d="M50 6 Q70 24 66 62 L34 62 Q30 24 50 6 Z" fill={IV} />
			<circle cx={50} cy={34} r={7} fill={BLUE} />
			<path d="M34 50 L20 70 L34 66 M66 50 L80 70 L66 66" fill={RED} />
			<path d="M42 64 L50 92 L58 64" fill={GOLD} />
		</g>
	),
	light: (
		<g {...S} fill="none" stroke={GOLD} strokeWidth={6}>
			<path d="M8 50 L60 50 M60 34 L92 50 L60 66" />
			<path d="M8 30 L40 30 M8 70 L40 70" stroke={IV} strokeWidth={4} />
		</g>
	),
	flag: (
		<g {...S}>
			<path d="M24 92 L24 10" fill="none" stroke={IV} strokeWidth={6} />
			<path d="M26 12 L84 12 L84 52 L26 52 Z" fill={IV} />
			{[0, 1, 2, 3].map((c) => [0, 1].map((r2) => ((c + r2) % 2 ? null : <rect key={`${c}${r2}`} x={26 + c * 14.5} y={12 + r2 * 20} width={14.5} height={20} fill={INK} stroke="none" />)))}
		</g>
	),
	double: (
		<g {...S}>
			<rect x={10} y={40} width={30} height={30} rx={4} fill={BLUE} />
			<rect x={46} y={14} width={46} height={56} rx={4} fill={GOLD} />
			<path d="M58 34 L80 56 M80 34 L58 56" fill="none" stroke={INK} strokeWidth={6} />
		</g>
	),
	gap: (
		<g {...S}>
			<path d="M8 50 L36 30 L36 42 L64 42 L64 30 L92 50 L64 70 L64 58 L36 58 L36 70 Z" fill={GOLD} />
		</g>
	),
	wall: (
		<g {...S}>
			<path d="M4 76 L24 60 L44 66 L64 50 L96 56 L96 70 L64 64 L44 80 L24 74 L4 90 Z" fill="#b8a27a" />
			<path d="M24 60 L24 52 L30 52 L30 58 M64 50 L64 42 L70 42 L70 51" fill="#b8a27a" />
		</g>
	),
	globe: (
		<g {...S}>
			<circle cx={50} cy={50} r={40} fill="#3a78c9" />
			<ellipse cx={50} cy={50} rx={16} ry={40} fill="none" stroke={IV} />
			<path d="M10 50 L90 50" fill="none" stroke={GOLD} strokeWidth={5} />
		</g>
	),
	mercury: (
		<g {...S}>
			<circle cx={50} cy={50} r={34} fill="#9c958c" />
			<circle cx={38} cy={42} r={6} fill="#7a746c" />
			<circle cx={60} cy={60} r={8} fill="#7a746c" />
		</g>
	),
};

export const YardIcon: React.FC<{id: IconId; size: number}> = ({id, size}) => (
	<svg width={size} height={size} viewBox="-12 -2 124 104" style={{overflow: 'visible'}}>
		{shapes[id]}
	</svg>
);
