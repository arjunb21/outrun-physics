/**
 * The LIFE series' places, drawn as flat cartoon backgrounds (1920x1080 SVG):
 * the floor is at FLOOR_Y, windows and outdoor skies follow the scene's clock
 * (dawn, day, dusk, night), and each place has a spot for written text
 * (a whiteboard, a screen, a note on the fridge, a sign...).
 */
import React from 'react';
import type {Setting} from './schema';
import {INK} from './Stickman';

export const FLOOR_Y = 900;
const W = 1920;
const H = 1080;
const line = {stroke: INK, strokeWidth: 5, strokeLinejoin: 'round' as const, strokeLinecap: 'round' as const};

export type BoardSpot = {x: number; y: number; w: number; h: number; style: 'white' | 'chalk' | 'screen' | 'paper' | 'sign'};

/** Where text is written in each place. */
export const BOARD: Record<Setting, BoardSpot> = {
	bedroom: {x: 1240, y: 250, w: 300, h: 190, style: 'paper'},
	bathroom: {x: 760, y: 170, w: 400, h: 300, style: 'white'},
	kitchen: {x: 1450, y: 270, w: 270, h: 200, style: 'paper'},
	street: {x: 420, y: 100, w: 440, h: 180, style: 'sign'},
	bus: {x: 760, y: 70, w: 400, h: 90, style: 'screen'},
	classroom: {x: 480, y: 120, w: 960, h: 420, style: 'white'},
	hallway: {x: 1220, y: 210, w: 380, h: 250, style: 'paper'},
	cafeteria: {x: 660, y: 110, w: 600, h: 230, style: 'chalk'},
	lab: {x: 560, y: 110, w: 800, h: 360, style: 'chalk'},
	gym: {x: 720, y: 70, w: 480, h: 170, style: 'screen'},
	library: {x: 760, y: 90, w: 400, h: 120, style: 'sign'},
	office: {x: 1300, y: 220, w: 340, h: 230, style: 'paper'},
	stage: {x: 560, y: 90, w: 800, h: 380, style: 'screen'},
	park: {x: 880, y: 120, w: 340, h: 150, style: 'sign'},
	newsroom: {x: 1060, y: 200, w: 720, h: 330, style: 'screen'},
	lecture: {x: 300, y: 150, w: 1320, h: 300, style: 'chalk'},
};

/** Places where the figures sit at a desk or table when they sit. */
export const OUTDOOR = new Set<Setting>(['street', 'park']);

export const hourOf = (clock: string) => {
	const m = /^(\d{1,2}):(\d{2}) (AM|PM)$/.exec(clock);
	if (!m) return 12;
	return (Number(m[1]) % 12) + (m[3] === 'PM' ? 12 : 0) + Number(m[2]) / 60;
};

/** The Blender plate for a place at a time of day (rendered by blender/life_sets.py): one per sky bucket. */
export const plateKey = (setting: Setting, clock?: string) => {
	const h = hourOf(clock ?? '12:00 PM');
	const bucket = h < 5.5 || h >= 20.5 ? 'night' : h < 8 ? 'dawn' : h < 17 ? 'day' : 'dusk';
	return `${setting}-${bucket}`;
};

export const skyOf = (hour: number): {top: string; bottom: string; night: boolean; sun: string | null} => {
	if (hour < 5.5 || hour >= 20.5) return {top: '#0b132b', bottom: '#1d3557', night: true, sun: null};
	if (hour < 8) return {top: '#ffb4a2', bottom: '#ffe5b4', night: false, sun: '#ffd166'};
	if (hour < 17) return {top: '#74c0fc', bottom: '#d0ebff', night: false, sun: '#ffd43b'};
	return {top: '#f08c5a', bottom: '#ffd6a5', night: false, sun: '#ff922b'};
};

const Sky: React.FC<{x: number; y: number; w: number; h: number; hour: number; id: string; t: number}> = ({x, y, w, h, hour, id, t}) => {
	const s = skyOf(hour);
	return (
		<g>
			<defs>
				<linearGradient id={`sky-${id}`} x1="0" x2="0" y1="0" y2="1">
					<stop offset="0" stopColor={s.top} />
					<stop offset="1" stopColor={s.bottom} />
				</linearGradient>
				<clipPath id={`clip-${id}`}>
					<rect x={x} y={y} width={w} height={h} />
				</clipPath>
			</defs>
			<rect x={x} y={y} width={w} height={h} fill={`url(#sky-${id})`} />
			<g clipPath={`url(#clip-${id})`}>
				{s.night ? (
					<>
						<circle cx={x + w * 0.72} cy={y + h * 0.3} r={Math.min(w, h) * 0.12} fill="#f8f9fa" />
						{Array.from({length: 14}, (_, i) => (
							<circle key={i} cx={x + ((i * 137) % 100) * 0.01 * w} cy={y + ((i * 59) % 70) * 0.01 * h} r={2 + (i % 2)} fill="#fff" opacity={0.5 + 0.5 * Math.sin(t * 2 + i)} />
						))}
					</>
				) : (
					<>
						<circle cx={x + w * 0.75} cy={y + h * (hour < 8 || hour >= 17 ? 0.7 : 0.28)} r={Math.min(w, h) * 0.13} fill={s.sun!} />
						{[0, 1].map((k) => {
							const cx = x + ((((t * 8 + k * 300) % (w + 300)) + w + 300) % (w + 300)) - 150;
							return (
								<g key={k} opacity={0.9}>
									<ellipse cx={cx} cy={y + h * (0.25 + k * 0.2)} rx={70} ry={26} fill="#fff" />
									<ellipse cx={cx + 40} cy={y + h * (0.25 + k * 0.2) - 16} rx={44} ry={24} fill="#fff" />
								</g>
							);
						})}
					</>
				)}
			</g>
		</g>
	);
};

const Window: React.FC<{x: number; y: number; w: number; h: number; hour: number; id: string; t: number}> = (p) => (
	<g>
		<Sky {...p} />
		<rect x={p.x} y={p.y} width={p.w} height={p.h} fill="none" {...line} strokeWidth={10} stroke="#f8f9fa" />
		<rect x={p.x} y={p.y} width={p.w} height={p.h} fill="none" {...line} />
		<line x1={p.x + p.w / 2} x2={p.x + p.w / 2} y1={p.y} y2={p.y + p.h} {...line} />
		<line x1={p.x} x2={p.x + p.w} y1={p.y + p.h / 2} y2={p.y + p.h / 2} {...line} />
	</g>
);

const WallClock: React.FC<{x: number; y: number; hour: number}> = ({x, y, hour}) => {
	const m = (hour % 1) * 60;
	const h = hour % 12;
	const hand = (deg: number, len: number, w: number) => <line x1={x} y1={y} x2={x + Math.sin((deg * Math.PI) / 180) * len} y2={y - Math.cos((deg * Math.PI) / 180) * len} stroke={INK} strokeWidth={w} strokeLinecap="round" />;
	return (
		<g>
			<circle cx={x} cy={y} r={48} fill="#fff" {...line} />
			{[0, 1, 2, 3].map((k) => <line key={k} x1={x + Math.sin((k * Math.PI) / 2) * 36} y1={y - Math.cos((k * Math.PI) / 2) * 36} x2={x + Math.sin((k * Math.PI) / 2) * 44} y2={y - Math.cos((k * Math.PI) / 2) * 44} stroke={INK} strokeWidth={4} />)}
			{hand(h * 30 + m * 0.5, 26, 7)}
			{hand(m * 6, 38, 4)}
			<circle cx={x} cy={y} r={5} fill={INK} />
		</g>
	);
};

const Floor: React.FC<{wall: string; floor: string; boards?: boolean}> = ({wall, floor, boards}) => (
	<g>
		<rect x={0} y={0} width={W} height={H} fill={wall} />
		<rect x={0} y={FLOOR_Y - 40} width={W} height={H - FLOOR_Y + 40} fill={floor} />
		{boards ? Array.from({length: 12}, (_, i) => <line key={i} x1={i * 170 + 40} x2={i * 170 + 40} y1={FLOOR_Y - 40} y2={H} stroke="rgba(0,0,0,0.12)" strokeWidth={4} />) : null}
		<line x1={0} x2={W} y1={FLOOR_Y - 40} y2={FLOOR_Y - 40} {...line} />
	</g>
);

const Desk: React.FC<{x: number; y?: number; w?: number}> = ({x, y = FLOOR_Y - 150, w = 260}) => (
	<g>
		<rect x={x} y={y} width={w} height={24} fill="#c08552" {...line} />
		<line x1={x + 20} x2={x + 20} y1={y + 24} y2={FLOOR_Y - 20} {...line} strokeWidth={8} />
		<line x1={x + w - 20} x2={x + w - 20} y1={y + 24} y2={FLOOR_Y - 20} {...line} strokeWidth={8} />
	</g>
);

const Shelf: React.FC<{x: number; y: number; w: number; seed: number}> = ({x, y, w, seed}) => (
	<g>
		{Array.from({length: Math.floor(w / 34)}, (_, i) => {
			const h = 70 + ((i * 37 + seed * 11) % 40);
			return <rect key={i} x={x + i * 34} y={y - h} width={28} height={h} fill={['#e63946', '#457b9d', '#2a9d8f', '#f4a261', '#8338ec', '#ffbe0b'][(i + seed) % 6]} {...line} strokeWidth={3} />;
		})}
		<rect x={x - 10} y={y} width={w + 20} height={16} fill="#8d6e63" {...line} />
	</g>
);

export const Place: React.FC<{setting: Setting; clock: string; t: number; id: string}> = ({setting, clock, t, id}) => {
	const hour = hourOf(clock);
	switch (setting) {
		case 'bedroom':
			return (
				<g>
					<Floor wall="#cdb4db" floor="#d4a373" boards />
					<Window x={760} y={170} w={380} h={300} hour={hour} id={id} t={t} />
					<rect x={160} y={620} width={520} height={150} rx={10} fill="#4361ee" {...line} />
					<rect x={180} y={570} width={160} height={70} rx={30} fill="#fff" {...line} />
					<rect x={140} y={480} width={40} height={340} fill="#8d6e63" {...line} />
					<rect x={160} y={770} width={520} height={50} fill="#8d6e63" {...line} />
					<rect x={1680} y={540} width={80} height={320} fill="#8d6e63" {...line} />
					<path d="M 1650 540 L 1790 540 L 1760 470 L 1680 470 Z" fill="#ffd166" {...line} />
				</g>
			);
		case 'bathroom':
			return (
				<g>
					<Floor wall="#a8dadc" floor="#f1faee" />
					{Array.from({length: 13}, (_, i) => <line key={i} x1={i * 160} x2={i * 160} y1={0} y2={FLOOR_Y - 40} stroke="rgba(255,255,255,0.5)" strokeWidth={4} />)}
					{Array.from({length: 6}, (_, i) => <line key={`h${i}`} x1={0} x2={W} y1={i * 160} y2={i * 160} stroke="rgba(255,255,255,0.5)" strokeWidth={4} />)}
					<rect x={740} y={150} width={440} height={340} rx={24} fill="#e3f2fd" {...line} strokeWidth={8} />
					<path d="M 780 600 L 1140 600 L 1100 700 L 820 700 Z" fill="#fff" {...line} />
					<rect x={930} y={700} width={60} height={160} fill="#fff" {...line} />
				</g>
			);
		case 'kitchen':
			return (
				<g>
					<Floor wall="#ffe8d6" floor="#b5838d" />
					<Window x={180} y={160} w={360} h={280} hour={hour} id={id} t={t} />
					<rect x={0} y={600} width={760} height={260} fill="#ddbea9" {...line} />
					<rect x={0} y={580} width={780} height={30} fill="#a5a58d" {...line} />
					<rect x={1460} y={240} width={240} height={620} rx={18} fill="#e9ecef" {...line} />
					<line x1={1460} x2={1700} y1={480} y2={480} {...line} />
					<line x1={1490} x2={1490} y1={420} y2={460} {...line} strokeWidth={8} />
					<Desk x={980} y={FLOOR_Y - 170} w={360} />
				</g>
			);
		case 'street':
		case 'park': {
			const park = setting === 'park';
			return (
				<g>
					<Sky x={0} y={0} w={W} h={H} hour={hour} id={id} t={t} />
					{!park
						? [0, 1, 2, 3].map((i) => (
								<g key={i}>
									<rect x={60 + i * 320} y={420 - (i % 2) * 60} width={260} height={420 + (i % 2) * 60} fill={['#ffadad', '#ffd6a5', '#caffbf', '#bdb2ff'][i]} {...line} />
									<path d={`M ${40 + i * 320} ${420 - (i % 2) * 60} L ${190 + i * 320} ${300 - (i % 2) * 60} L ${340 + i * 320} ${420 - (i % 2) * 60} Z`} fill="#9d0208" {...line} />
									<rect x={110 + i * 320} y={520} width={60} height={60} fill={skyOf(hour).night ? '#ffd166' : '#d0ebff'} {...line} />
									<rect x={180 + i * 320} y={720} width={60} height={120} fill="#6c584c" {...line} />
								</g>
							))
						: null}
					<rect x={0} y={FLOOR_Y - 60} width={W} height={H} fill={park ? '#80b918' : '#adb5bd'} />
					{!park ? <rect x={0} y={FLOOR_Y + 60} width={W} height={H} fill="#495057" /> : null}
					{!park ? Array.from({length: 8}, (_, i) => <rect key={i} x={i * 260 + 40} y={FLOOR_Y + 110} width={120} height={14} fill="#ffd43b" />) : null}
					<line x1={0} x2={W} y1={FLOOR_Y - 60} y2={FLOOR_Y - 60} {...line} />
					<rect x={(park ? 1050 : 640) - 9} y={park ? 260 : 270} width={18} height={FLOOR_Y - 60 - (park ? 260 : 270)} fill="#6c757d" {...line} strokeWidth={4} />
					{[0, 1, 2].map((i) => (
						<g key={`tree${i}`}>
							<rect x={(park ? 160 : 1380) + i * (park ? 600 : 180)} y={FLOOR_Y - 260} width={30} height={200} fill="#7f5539" {...line} />
							<circle cx={(park ? 175 : 1395) + i * (park ? 600 : 180)} cy={FLOOR_Y - 300} r={90} fill="#55a630" {...line} />
						</g>
					))}
					{park ? (
						<g>
							<ellipse cx={1500} cy={FLOOR_Y + 70} rx={300} ry={60} fill="#4cc9f0" {...line} />
							<rect x={560} y={FLOOR_Y - 120} width={260} height={20} fill="#9c6644" {...line} />
						</g>
					) : null}
				</g>
			);
		}
		case 'bus': {
			const scroll = (t * 260) % 600;
			return (
				<g>
					<rect x={0} y={0} width={W} height={H} fill="#ffd166" />
					<Sky x={0} y={190} w={W} h={300} hour={hour} id={id} t={t} />
					{Array.from({length: 6}, (_, i) => (
						<g key={i}>
							<rect x={i * 600 - scroll - 100} y={360} width={30} height={130} fill="#7f5539" />
							<circle cx={i * 600 - scroll - 85} cy={340} r={70} fill="#55a630" />
						</g>
					))}
					{Array.from({length: 5}, (_, i) => (
						<rect key={i} x={i * 400 - 20} y={190} width={40} height={300} fill="#ffd166" {...line} />
					))}
					<line x1={0} x2={W} y1={190} y2={190} {...line} />
					<line x1={0} x2={W} y1={490} y2={490} {...line} />
					<rect x={0} y={FLOOR_Y - 40} width={W} height={H} fill="#6c757d" />
					{[0, 1, 2, 3].map((i) => (
						<g key={`seat${i}`}>
							<rect x={120 + i * 480} y={620} width={60} height={240} rx={14} fill="#1971c2" {...line} />
							<rect x={120 + i * 480} y={740} width={220} height={50} rx={14} fill="#1971c2" {...line} />
						</g>
					))}
					<line x1={0} x2={W} y1={110} y2={110} stroke="#adb5bd" strokeWidth={14} />
				</g>
			);
		}
		case 'classroom':
			return (
				<g>
					<Floor wall="#e9edc9" floor="#ccd5ae" boards />
					<rect x={460} y={100} width={1000} height={460} rx={10} fill="#8d6e63" {...line} />
					<rect x={480} y={120} width={960} height={420} fill="#ffffff" {...line} />
					<rect x={480} y={540} width={960} height={18} fill="#adb5bd" {...line} />
					<WallClock x={1640} y={190} hour={hour} />
					<Window x={90} y={180} w={280} h={300} hour={hour} id={id} t={t} />
					<Desk x={140} y={FLOOR_Y - 140} w={240} />
					<Desk x={1560} y={FLOOR_Y - 140} w={240} />
				</g>
			);
		case 'hallway':
			return (
				<g>
					<Floor wall="#f1f3f5" floor="#ced4da" />
					{Array.from({length: 7}, (_, i) => (
						<g key={i}>
							<rect x={60 + i * 150} y={300} width={140} height={560} fill={i % 2 ? '#4dabf7' : '#339af0'} {...line} />
							{[0, 1, 2].map((k) => <line key={k} x1={90 + i * 150} x2={170 + i * 150} y1={330 + k * 18} y2={330 + k * 18} stroke={INK} strokeWidth={3} />)}
							<line x1={180 + i * 150} x2={180 + i * 150} y1={560} y2={620} {...line} />
						</g>
					))}
					<rect x={1200} y={190} width={420} height={290} fill="#d4a373" {...line} />
				</g>
			);
		case 'cafeteria':
			return (
				<g>
					<Floor wall="#fff3bf" floor="#e9c46a" />
					<rect x={640} y={90} width={640} height={270} rx={8} fill="#2b2d42" {...line} />
					{[0, 1, 2].map((k) => <line key={k} x1={700} x2={700 + 300 + k * 90} y1={300 + k * 18 - 40} y2={300 + k * 18 - 40} stroke="rgba(255,255,255,0.18)" strokeWidth={5} />)}
					<rect x={0} y={560} width={420} height={300} fill="#adb5bd" {...line} />
					{[0, 1, 2].map((k) => (
						<g key={`food${k}`}>
							<rect x={30 + k * 130} y={530} width={110} height={30} rx={6} fill="#dee2e6" {...line} strokeWidth={3} />
							<circle cx={85 + k * 130} cy={522} r={18} fill={['#f4a261', '#90be6d', '#e76f51'][k]} {...line} strokeWidth={3} />
						</g>
					))}
					<Desk x={1300} y={FLOOR_Y - 150} w={520} />
					<Desk x={100} y={FLOOR_Y - 150} w={0} />
				</g>
			);
		case 'lab':
			return (
				<g>
					<Floor wall="#dee2e6" floor="#adb5bd" />
					<rect x={540} y={90} width={840} height={400} rx={10} fill="#8d6e63" {...line} />
					<rect x={560} y={110} width={800} height={360} fill="#264653" {...line} />
					<Shelf x={80} y={460} w={340} seed={3} />
					<rect x={1440} y={640} width={480} height={220} fill="#495057" {...line} />
					<rect x={1420} y={620} width={500} height={30} fill="#212529" {...line} />
					{[0, 1, 2].map((i) => (
						<path key={i} d={`M ${1520 + i * 110} 560 l 30 0 l 0 30 l 22 30 l -74 0 l 22 -30 Z`} fill={['#52d273', '#4cc9f0', '#f15bb5'][i]} {...line} strokeWidth={3} />
					))}
				</g>
			);
		case 'gym':
			return (
				<g>
					<Floor wall="#ffe066" floor="#e9a35a" boards />
					<rect x={700} y={50} width={520} height={210} rx={10} fill="#212529" {...line} />
					<line x1={960} x2={960} y1={FLOOR_Y - 40} y2={H} stroke="#fff" strokeWidth={8} />
					<ellipse cx={960} cy={FLOOR_Y + 60} rx={160} ry={50} fill="none" stroke="#fff" strokeWidth={8} />
					<rect x={1640} y={260} width={180} height={120} fill="#fff" {...line} />
					<ellipse cx={1690} cy={400} rx={50} ry={12} fill="none" stroke="#f03e3e" strokeWidth={8} />
					{[0, 1, 2].map((i) => <path key={i} d={`M ${120 + i * 160} 120 l 120 0 l -20 60 l 20 60 l -120 0 Z`} fill={['#e63946', '#457b9d', '#2a9d8f'][i]} {...line} />)}
				</g>
			);
		case 'library':
			return (
				<g>
					<Floor wall="#e3d5ca" floor="#a98467" boards />
					{[0, 1, 2].map((r) => (
						<g key={r}>
							<Shelf x={60} y={330 + r * 190} w={560} seed={r} />
							<Shelf x={1300} y={330 + r * 190} w={560} seed={r + 4} />
						</g>
					))}
					<rect x={740} y={80} width={440} height={140} rx={12} fill="#2a9d8f" {...line} />
					<Desk x={760} y={FLOOR_Y - 150} w={400} />
				</g>
			);
		case 'office':
			return (
				<g>
					<Floor wall="#cad2c5" floor="#52796f" />
					<Window x={140} y={160} w={360} h={320} hour={hour} id={id} t={t} />
					{[0, 1].map((i) => (
						<g key={i}>
							<rect x={700 + i * 220} y={200 + (i % 2) * 30} width={170} height={130} fill="#fff" {...line} />
							<circle cx={785 + i * 220} cy={300 + (i % 2) * 30} r={14} fill="#f2b705" {...line} strokeWidth={3} />
							{[0, 1, 2].map((k) => <line key={k} x1={725 + i * 220} x2={845 + i * 220} y1={230 + k * 16 + (i % 2) * 30} y2={230 + k * 16 + (i % 2) * 30} stroke="#9aa0a6" strokeWidth={4} />)}
						</g>
					))}
					<rect x={1280} y={200} width={380} height={270} fill="#fff9db" {...line} />
					<Desk x={1120} y={FLOOR_Y - 190} w={700} />
				</g>
			);
		case 'stage':
			return (
				<g>
					<rect x={0} y={0} width={W} height={H} fill="#2b2d42" />
					<rect x={540} y={70} width={840} height={420} rx={10} fill="#111" {...line} />
					<rect x={560} y={90} width={800} height={380} fill="#1d3557" />
					<path d={`M 0 0 L 420 0 Q 300 500 420 ${FLOOR_Y} L 0 ${FLOOR_Y} Z`} fill="#9d0208" {...line} />
					<path d={`M ${W} 0 L ${W - 420} 0 Q ${W - 300} 500 ${W - 420} ${FLOOR_Y} L ${W} ${FLOOR_Y} Z`} fill="#9d0208" {...line} />
					<rect x={0} y={FLOOR_Y - 40} width={W} height={H} fill="#7f5539" />
					<ellipse cx={960} cy={FLOOR_Y} rx={520} ry={70} fill="rgba(255,240,180,0.35)" />
					<rect x={1360} y={FLOOR_Y - 220} width={120} height={180} fill="#6f4518" {...line} />
				</g>
			);
		case 'newsroom':
			return (
				<g>
					<rect x={0} y={0} width={W} height={H} fill="#1d3557" />
					{Array.from({length: 10}, (_, i) => <rect key={i} x={i * 200} y={0} width={4} height={H} fill="rgba(255,255,255,0.06)" />)}
					<rect x={1040} y={110} width={760} height={440} rx={10} fill="#111" {...line} />
					<rect x={1060} y={130} width={720} height={400} fill="#457b9d" />
					<rect x={0} y={FLOOR_Y - 40} width={W} height={H} fill="#0b132b" />
					<rect x={200} y={FLOOR_Y - 200} width={760} height={160} rx={12} fill="#e63946" {...line} />
					<rect x={1060} y={134} width={720} height={60} fill="#c1121f" />
					<text x={1090} y={177} fontFamily="sans-serif" fontWeight={800} fontSize={38} fill="#fff">
						BREAKING NEWS
					</text>
				</g>
			);
		case 'lecture':
			return (
				<g>
					<Floor wall="#b08968" floor="#7f5539" boards />
					<rect x={0} y={0} width={W} height={60} fill="#5e3b23" />
					<rect x={270} y={130} width={1380} height={340} rx={10} fill="#5e3b23" {...line} />
					<rect x={300} y={150} width={1320} height={300} fill="#2f3e46" {...line} />
					{[0, 1, 2].map((k) => (
						<path key={k} d={`M ${340 + k * 420} 175 q 60 40 120 0 q 60 -40 120 0`} stroke="rgba(255,255,255,0.12)" strokeWidth={6} fill="none" />
					))}
					{[0, 1, 2].map((r) => (
						<g key={r}>
							<rect x={-20} y={560 + r * 90} width={W + 40} height={26} fill="#6f4518" {...line} />
							{Array.from({length: 9}, (_, i) => (
								<circle key={i} cx={110 + i * 215 + (r % 2) * 100} cy={548 + r * 90} r={20} fill="#ffffff" stroke={INK} strokeWidth={3} opacity={0.45} />
							))}
						</g>
					))}
					<rect x={1500} y={FLOOR_Y - 220} width={140} height={180} fill="#6f4518" {...line} />
					<path d="M 60 120 L 220 120 L 220 300 L 140 260 L 60 300 Z" fill="#7b2cbf" {...line} />
					<circle cx={140} cy={180} r={30} fill="#f2b705" {...line} />
				</g>
			);
		default:
			return <Floor wall="#e9ecef" floor="#ced4da" />;
	}
};

/** A chair under a seated figure standing at x (its thighs point left, at hip height). */
export const Seat: React.FC<{x: number; scale: number}> = ({x, scale}) => {
	const top = FLOOR_Y - 64 * scale;
	return (
		<g>
			<rect x={x - 80 * scale} y={top} width={110 * scale} height={16} rx={6} fill="#c08552" {...line} />
			<line x1={x - 70 * scale} x2={x - 70 * scale} y1={top + 16} y2={FLOOR_Y - 6} {...line} strokeWidth={7} />
			<line x1={x + 22 * scale} x2={x + 22 * scale} y1={top + 16} y2={FLOOR_Y - 6} {...line} strokeWidth={7} />
			<line x1={x + 26 * scale} x2={x + 26 * scale} y1={top} y2={top - 120 * scale} {...line} strokeWidth={8} />
		</g>
	);
};
