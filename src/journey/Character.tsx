/**
 * NEWT, the channel's recurring character: a small, overconfident test pilot
 * in an oversized gold-rimmed helmet. His antenna tip is the gold moon from
 * the logo. He rides along in the foreground of character episodes and his
 * face reacts: calm, amazed (big moments), scared (Reality Checks).
 * Drawn entirely in code, original design.
 */
import React from 'react';
import {smoothNoise} from '../engine/core/motion';

export type NewtMood = 'calm' | 'wow' | 'scared';

export const Newt: React.FC<{t: number; mood: NewtMood; seed: string; x?: number; y?: number; size?: number; storm?: number}> = ({t, mood, seed, x = 1460, y = 730, size = 1.35, storm = 0}) => {
	const bob = smoothNoise(seed + 'nb', t, 0.7) * 10 + Math.sin(t * 2.1) * 4;
	const tilt = smoothNoise(seed + 'nt', t, 0.5) * (5 + 8 * storm) + (mood === 'scared' ? Math.sin(t * 40) * 1.5 : 0);
	// Blink every few seconds
	const blinkPhase = (t + (seed.length % 3)) % 3.7;
	const blink = blinkPhase < 0.12 ? 1 - Math.abs(blinkPhase - 0.06) / 0.06 : 0;
	const eyeH = mood === 'wow' ? 18 : mood === 'scared' ? 20 : 13 * (1 - 0.9 * blink);
	const eyeW = mood === 'scared' ? 14 : 11;
	const s = size;
	const antennaSwing = Math.sin(t * 3) * 6 + smoothNoise(seed + 'na', t, 1.5) * 8 * (1 + storm);
	return (
		<svg width={1920} height={1080} viewBox="0 0 1920 1080" style={{position: 'absolute', inset: 0}}>
			<g transform={`translate(${x}, ${y + bob}) rotate(${tilt.toFixed(2)}) scale(${s})`}>
				{/* shadow glow */}
				<ellipse cx={0} cy={150} rx={95} ry={16} fill="#000" opacity={0.25} />
				{/* antenna with the logo's gold moon */}
				<path d={`M0,-118 Q${antennaSwing * 0.6},-160 ${antennaSwing},-196`} stroke="#d9d4c6" strokeWidth={5} fill="none" strokeLinecap="round" />
				<circle cx={antennaSwing} cy={-200} r={13} fill="#e9c46a" stroke="#070a12" strokeWidth={4} />
				{/* body */}
				<path d="M-62,40 Q-70,140 0,146 Q70,140 62,40 Z" fill="#e8e3d6" stroke="#070a12" strokeWidth={5} />
				<rect x={-34} y={70} width={68} height={40} rx={8} fill="#cfc8b8" stroke="#070a12" strokeWidth={4} />
				<circle cx={-14} cy={90} r={6} fill="#ff6655" />
				<circle cx={6} cy={90} r={6} fill="#5fd0e0" />
				{/* arms */}
				<path d={mood === 'wow' ? 'M-60,60 L-104,-4' : mood === 'scared' ? 'M-60,60 L-96,20' : 'M-60,62 L-96,100'} stroke="#070a12" strokeWidth={12} strokeLinecap="round" />
				<path d={mood === 'wow' ? 'M60,60 L104,-4' : mood === 'scared' ? 'M60,60 L96,20' : 'M60,62 L92,96'} stroke="#070a12" strokeWidth={12} strokeLinecap="round" />
				<path d={mood === 'wow' ? 'M-60,60 L-104,-4' : mood === 'scared' ? 'M-60,60 L-96,20' : 'M-60,62 L-96,100'} stroke="#e8e3d6" strokeWidth={6} strokeLinecap="round" />
				<path d={mood === 'wow' ? 'M60,60 L104,-4' : mood === 'scared' ? 'M60,60 L96,20' : 'M60,62 L92,96'} stroke="#e8e3d6" strokeWidth={6} strokeLinecap="round" />
				{/* logbook under one arm when calm */}
				{mood === 'calm' ? <rect x={78} y={74} width={34} height={44} rx={4} fill="#c84b3a" stroke="#070a12" strokeWidth={4} transform="rotate(-12 95 96)" /> : null}
				{/* oversized helmet */}
				<circle cx={0} cy={-40} r={86} fill="#1b2a44" stroke="#e9c46a" strokeWidth={9} />
				<circle cx={0} cy={-40} r={70} fill="#0d1628" />
				<path d="M-48,-92 Q-20,-112 18,-104" stroke="#ffffff" strokeWidth={7} fill="none" strokeLinecap="round" opacity={0.35} />
				{/* face */}
				<ellipse cx={-24} cy={-42} rx={eyeW} ry={Math.max(1.5, eyeH)} fill="#f4efe4" />
				<ellipse cx={24} cy={-42} rx={eyeW} ry={Math.max(1.5, eyeH)} fill="#f4efe4" />
				{mood !== 'scared' && eyeH > 4 ? (
					<>
						<circle cx={-22} cy={-40} r={5} fill="#070a12" />
						<circle cx={26} cy={-40} r={5} fill="#070a12" />
					</>
				) : null}
				{mood === 'scared' ? (
					<>
						<circle cx={-24} cy={-42} r={4} fill="#070a12" />
						<circle cx={24} cy={-42} r={4} fill="#070a12" />
						<path d="M-20,-6 Q-10,-14 0,-6 Q10,2 20,-6" stroke="#f4efe4" strokeWidth={4} fill="none" strokeLinecap="round" />
					</>
				) : mood === 'wow' ? (
					<ellipse cx={0} cy={-4} rx={12} ry={14} fill="#f4efe4" />
				) : (
					<path d="M-16,-10 Q0,4 18,-12" stroke="#f4efe4" strokeWidth={5} fill="none" strokeLinecap="round" />
				)}
			</g>
		</svg>
	);
};
