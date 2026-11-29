/**
 * Racer characters: a round racer in its colour with big expressive eyes, so
 * the race has someone to root for. Moods come straight from the simulation:
 *  smug (leading, with a crown) · fierce (closing in) · panic (just overtaken)
 *  · bored (hopelessly behind) · win / lose (after the finish) · neutral.
 */
import React from 'react';
import {smoothNoise} from '../../engine/core/motion';
import type {RacePlan, RaceState} from '../plan';

export type Mood = 'smug' | 'fierce' | 'panic' | 'bored' | 'win' | 'lose' | 'neutral';

const INK = '#070a12';
const WHITE = '#fbf8f1';

/** Mood of racer i at video time t. */
export const moodOf = (plan: RacePlan, s: RaceState, i: number, t: number): Mood => {
	if (t >= plan.raceEnd) return i === plan.winner ? 'win' : 'lose';
	const lost = plan.leadEvents.find((e) => t >= e.t && t < e.t + 3.6 && plan.state(e.t - 0.05).leader === i && e.racer !== i);
	if (lost) return 'panic';
	if (s.leader === i) return 'smug';
	const next = plan.leadEvents.find((e) => e.t > t && e.racer === i);
	if (next && next.t - t < 30) return 'fierce';
	const ratio = s.racers[i].x / Math.max(1e-9, s.racers[s.leader].x);
	if (ratio < 0.02) return 'bored';
	return 'neutral';
};

export const RacerFace: React.FC<{color: string; mood: Mood; t: number; seed: string; size: number; speed: number}> = ({color, mood, t, seed, size, speed}) => {
	const bob = smoothNoise(seed + 'b', t, 1.3) * 6 + Math.sin(t * (5 + 6 * speed)) * (2 + 4 * speed);
	const shake = mood === 'panic' ? Math.sin(t * 55) * 4 : mood === 'win' ? Math.sin(t * 9) * 3 : 0;
	const tilt = mood === 'fierce' ? -8 : mood === 'panic' ? Math.sin(t * 30) * 6 : mood === 'win' ? Math.sin(t * 6) * 10 : mood === 'smug' ? 4 : 0;
	const blinkPhase = (t + (seed.length % 5) * 0.37) % 3.3;
	const blink = blinkPhase < 0.12 && mood !== 'panic' ? 1 - Math.abs(blinkPhase - 0.06) / 0.06 : 0;
	// eyes
	const eyeRy = mood === 'panic' ? 17 : mood === 'smug' ? 8 : mood === 'bored' ? 6 : mood === 'win' ? 3 : mood === 'lose' ? 10 : 13;
	const lid = Math.max(0.12, 1 - blink);
	const pupilR = mood === 'panic' ? 4 : mood === 'fierce' ? 7 : 6.5;
	const look = mood === 'bored' ? -4 : mood === 'panic' ? -2 : 5;
	const mouth =
		mood === 'smug'
			? 'M-16 22 Q4 34 22 18'
			: mood === 'fierce'
				? 'M-16 24 L16 24'
				: mood === 'panic'
					? ''
					: mood === 'bored'
						? 'M-12 26 L12 24'
						: mood === 'win'
							? 'M-22 16 Q0 44 22 16 Z'
							: mood === 'lose'
								? 'M-16 30 Q0 18 16 30'
								: 'M-14 22 Q0 30 14 22';
	const brows = mood === 'fierce' ? ['M-34 -30 L-10 -20', 'M34 -30 L10 -20'] : mood === 'panic' ? ['M-32 -36 L-12 -40', 'M32 -36 L12 -40'] : mood === 'lose' ? ['M-32 -22 L-12 -30', 'M32 -22 L12 -30'] : mood === 'smug' ? ['M-32 -26 L-12 -28', 'M12 -32 L32 -26'] : null;
	const k = size / 140;
	return (
		<svg width={size * 1.4} height={size * 1.4} viewBox="-98 -112 196 196" style={{overflow: 'visible', display: 'block'}}>
			<g transform={`translate(${shake.toFixed(2)}, ${bob.toFixed(2)}) rotate(${tilt.toFixed(2)}) scale(${k})`}>
				{/* speed streaks behind */}
				{speed > 0.15
					? [0, 1, 2].map((j) => {
							const y = -24 + j * 24;
							const len = 30 + 50 * speed + 10 * Math.sin(t * 20 + j * 2);
							return <path key={j} d={`M${-62 - len} ${y} L-66 ${y}`} stroke={color} strokeWidth={6} strokeLinecap="round" opacity={0.55} />;
						})
					: null}
				{/* body */}
				<ellipse cx={0} cy={66} rx={52} ry={9} fill="#000" opacity={0.25} />
				<circle cx={0} cy={0} r={60} fill={color} stroke={INK} strokeWidth={6} />
				<ellipse cx={-20} cy={-30} rx={18} ry={10} fill="#ffffff" opacity={0.3} transform="rotate(-25 -20 -30)" />
				{/* eyes */}
				{[-1, 1].map((sd) => (
					<g key={sd} transform={`translate(${sd * 21}, -8)`}>
						<ellipse cx={0} cy={0} rx={15} ry={eyeRy * lid} fill={WHITE} stroke={INK} strokeWidth={3.5} />
						{mood === 'win' ? <path d="M-11 4 Q0 -10 11 4" stroke={INK} strokeWidth={4.5} fill="none" strokeLinecap="round" /> : eyeRy * lid > 3 ? <circle cx={look} cy={mood === 'bored' ? 3 : 1} r={pupilR} fill={INK} /> : null}
						{mood === 'smug' ? <rect x={-17} y={-10} width={34} height={9} fill={color} /> : null}
					</g>
				))}
				{brows ? brows.map((d, j) => <path key={j} d={d} stroke={INK} strokeWidth={6} strokeLinecap="round" fill="none" />) : null}
				{/* mouth */}
				{mood === 'panic' ? <ellipse cx={0} cy={28} rx={10} ry={13} fill={INK} /> : <path d={mouth} stroke={INK} strokeWidth={5.5} fill={mood === 'win' ? INK : 'none'} strokeLinecap="round" strokeLinejoin="round" />}
				{mood === 'fierce' ? <path d="M-14 24 L14 24 M-8 20 L-8 28 M0 20 L0 28 M8 20 L8 28" stroke={WHITE} strokeWidth={2} /> : null}
				{/* sweat */}
				{mood === 'panic' || mood === 'fierce' ? <path d={`M50 ${-40 + ((t * 40) % 18)} q6 10 0 16 q-6 -6 0 -16 Z`} fill="#9fe6ff" stroke={INK} strokeWidth={2.5} /> : null}
				{/* crown for the leader */}
				{mood === 'smug' || mood === 'win' ? (
					<g transform={`translate(0, -72) rotate(${mood === 'win' ? Math.sin(t * 6) * 8 : -8})`}>
						<path d="M-28 10 L-30 -16 L-14 -2 L0 -22 L14 -2 L30 -16 L28 10 Z" fill="#ffd24a" stroke={INK} strokeWidth={4.5} strokeLinejoin="round" />
						<circle cx={0} cy={-2} r={4} fill="#ff6b6b" stroke={INK} strokeWidth={2} />
					</g>
				) : null}
			</g>
		</svg>
	);
};
