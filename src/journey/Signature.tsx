/**
 * Outrun Physics's signature, what sets the channel apart:
 *  - THE QUICK BET: right after the hook the viewer bets on where the trip
 *    ends (A / B / C); the answer is revealed at the very end.
 *  - REALITY CHECKS: the world turns grey, a red stamp says what would
 *    REALLY happen to you right now (with a real number), then the
 *    catchphrase "Hypothetically, you're fine." and the trip goes on.
 */
import React from 'react';
import {AbsoluteFill} from 'remotion';
import {AuditText} from '../engine/core/Text';
import {EASE, ramp, smoothNoise} from '../engine/core/motion';
import {BRAND} from '../engine/brand/Brand';
import {JFONTS} from './fonts';

export const CATCHPHRASE = "Hypothetically, you're fine.";
export const RC_RED = '#ff6655';
const GOLD = '#ffe2a0';
const SHADOW = '0 2px 6px rgba(0,0,0,0.85), 0 0 26px rgba(0,0,0,0.6)';
const LETTERS = ['A', 'B', 'C'];

const smallCaps: React.CSSProperties = {fontFamily: JFONTS.brand, fontWeight: 700, letterSpacing: '0.24em', textTransform: 'uppercase', whiteSpace: 'nowrap'};

const Option: React.FC<{i: number; text: string; sub?: string; o: number; state: 'plain' | 'right' | 'wrong'; kind: string}> = ({i, text, sub, o, state, kind}) => {
	const right = state === 'right';
	const wrong = state === 'wrong';
	return (
		<div style={{display: 'flex', alignItems: 'center', gap: 26, opacity: o * (wrong ? 0.42 : 1), transform: `translateX(${((1 - o) * -30).toFixed(1)}px) scale(${right ? 1.06 : 1})`, transformOrigin: 'left center'}}>
			<div style={{width: 72, height: 72, borderRadius: 36, border: `3px solid ${right ? GOLD : 'rgba(255,255,255,0.75)'}`, background: right ? GOLD : 'rgba(4,6,12,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: JFONTS.mono, fontWeight: 500, fontSize: 30, color: right ? BRAND.ink : '#fff'}}>
				{LETTERS[i]}
			</div>
			<div style={{display: 'flex', flexDirection: 'column', alignItems: 'flex-start', textAlign: 'left'}}>
				<AuditText kind={kind} color={right ? GOLD : '#ffffff'} style={{fontFamily: JFONTS.serif, fontWeight: 400, fontSize: 58, color: right ? GOLD : '#ffffff', textShadow: SHADOW, whiteSpace: 'nowrap', textDecoration: wrong ? 'line-through' : undefined, textDecorationThickness: 3}}>
					{text}
				</AuditText>
				{sub ? (
					<AuditText kind={`${kind}-rule`} color="#f4efe4" style={{fontFamily: JFONTS.serif, fontStyle: 'italic', fontSize: 34, lineHeight: 1.2, color: 'rgba(244,239,228,0.88)', textShadow: SHADOW, maxWidth: 1350, marginTop: 4}}>
						{sub}
					</AuditText>
				) : null}
			</div>
		</div>
	);
};

/** The bet card (about 8 s), shown right after the hook. */
export const BetCard: React.FC<{t: number; dur: number; question: string; options: string[]; subs?: string[]}> = ({t, dur, question, options, subs}) => {
	const out = ramp(t, dur - 0.45, dur, EASE.in);
	const head = ramp(t, 0.15, 0.6, EASE.out);
	const q = ramp(t, 0.45, 1.1, EASE.out);
	const foot = ramp(t, 3.9, 4.6, EASE.out);
	return (
		<AbsoluteFill style={{background: `radial-gradient(ellipse at 50% 40%, #16203a 0%, ${BRAND.ink} 70%)`, opacity: 1 - out}}>
			<AbsoluteFill style={{justifyContent: 'center', alignItems: 'center', textAlign: 'center', padding: '0 180px'}}>
				<AuditText kind="bet-label" color={GOLD} style={{...smallCaps, fontSize: 30, color: GOLD, opacity: head, display: 'flex', alignItems: 'center', gap: 18, paddingLeft: '0.3em'}}>
					<span style={{display: 'inline-block', width: 56, height: 3, background: GOLD}} />
					Quick bet
					<span style={{display: 'inline-block', width: 56, height: 3, background: GOLD}} />
				</AuditText>
				<AuditText kind="bet-question" color="#ffffff" style={{fontFamily: JFONTS.serif, fontWeight: 400, fontSize: 84, lineHeight: 1.08, color: '#fff', marginTop: 26, maxWidth: 1500, textWrap: 'balance', opacity: q, textShadow: SHADOW}}>
					{question}
				</AuditText>
				<div style={{display: 'flex', flexDirection: 'column', gap: subs ? 30 : 24, marginTop: subs ? 44 : 54, alignItems: 'flex-start'}}>
					{options.map((o, i) => (
						<Option key={i} i={i} text={o} sub={subs?.[i]} o={ramp(t, 1.5 + i * 0.55, 2.0 + i * 0.55, EASE.out)} state="plain" kind="bet-option" />
					))}
				</div>
				<AuditText kind="bet-foot" color="#ffffff" style={{fontFamily: JFONTS.serif, fontStyle: 'italic', fontSize: 36, color: 'rgba(255,255,255,0.85)', marginTop: 48, opacity: foot, textShadow: SHADOW}}>
					Lock in your guess. The answer is at the very end.
				</AuditText>
			</AbsoluteFill>
		</AbsoluteFill>
	);
};

/** The answer, over the last seconds of the trip. */
export const AnswerReveal: React.FC<{t: number; dur: number; question: string; options: string[]; answer: number}> = ({t, dur, question, options, answer}) => {
	const inn = ramp(t, 0, 0.7, EASE.out);
	const out = ramp(t, dur - 2.6, dur - 0.4, EASE.in);
	const reveal = ramp(t, 1.6, 2.1, EASE.out);
	const foot = ramp(t, 3.0, 3.6, EASE.out);
	return (
		<AbsoluteFill style={{background: `radial-gradient(ellipse at 50% 40%, rgba(22,32,58,${(0.97 * inn).toFixed(3)}) 0%, rgba(7,10,18,${(0.97 * inn).toFixed(3)}) 70%)`, opacity: 1 - out}}>
			<AbsoluteFill style={{justifyContent: 'center', alignItems: 'center', textAlign: 'center', padding: '0 180px', opacity: inn}}>
				<AuditText kind="answer-label" color={GOLD} style={{...smallCaps, fontSize: 30, color: GOLD, display: 'flex', alignItems: 'center', gap: 18, paddingLeft: '0.3em'}}>
					<span style={{display: 'inline-block', width: 56, height: 3, background: GOLD}} />
					The answer
					<span style={{display: 'inline-block', width: 56, height: 3, background: GOLD}} />
				</AuditText>
				<AuditText kind="answer-question" color="#ffffff" style={{fontFamily: JFONTS.serif, fontWeight: 400, fontSize: 60, lineHeight: 1.1, color: 'rgba(255,255,255,0.92)', marginTop: 20, maxWidth: 1500, textWrap: 'balance', textShadow: SHADOW}}>
					{question}
				</AuditText>
				<div style={{display: 'flex', flexDirection: 'column', gap: 24, marginTop: 44, alignItems: 'flex-start'}}>
					{options.map((o, i) => (
						<Option key={i} i={i} text={o} o={1} state={reveal < 0.5 ? 'plain' : i === answer ? 'right' : 'wrong'} kind="answer-option" />
					))}
				</div>
				<AuditText kind="answer-foot" color="#ffffff" style={{fontFamily: JFONTS.serif, fontStyle: 'italic', fontSize: 36, color: 'rgba(255,255,255,0.88)', marginTop: 44, opacity: foot, textShadow: SHADOW}}>
					Did you call it? Tell us in the comments.
				</AuditText>
			</AbsoluteFill>
		</AbsoluteFill>
	);
};

/** How strongly a Reality Check is on screen at time t (0..1). */
export const rcAmount = (t: number, rc: {start: number; end: number}) => ramp(t, rc.start, rc.start + 0.25, EASE.out) * (1 - ramp(t, rc.end - 0.45, rc.end, EASE.in));

/** The red stamp, the real consequence, and the catchphrase. */
export const RealityCheck: React.FC<{t: number; dur: number; text: string; tag?: string; seed: string}> = ({t, dur, text, tag, seed}) => {
	const a = ramp(t, 0, 0.25, EASE.out) * (1 - ramp(t, dur - 0.45, dur, EASE.in));
	const slam = ramp(t, 0.05, 0.3, EASE.out);
	const scale = 1.7 - 0.7 * slam;
	const jolt = (1 - ramp(t, 0.3, 0.75, EASE.out)) * 6;
	const body = ramp(t, 0.55, 1.05, EASE.out);
	const phrase = ramp(t, dur - 2.5, dur - 2.0, EASE.out);
	return (
		<AbsoluteFill style={{background: `rgba(4,6,12,${(0.4 * a).toFixed(3)})`, opacity: a, justifyContent: 'center', alignItems: 'center'}}>
			<div style={{transform: `translate(${(smoothNoise(seed + 'x', t, 14) * jolt).toFixed(2)}px, ${(smoothNoise(seed + 'y', t, 14) * jolt).toFixed(2)}px)`}}>
				{/* Border and backing on the wrapper, so the text audit measures only the dark inside */}
				<div style={{border: `6px solid ${RC_RED}`, borderRadius: 10, padding: '18px 20px', background: 'rgba(8,3,5,0.9)', transform: `rotate(-3deg) scale(${scale.toFixed(4)})`, opacity: slam, boxShadow: '0 0 40px rgba(255,74,58,0.35)'}}>
					<AuditText kind="rc-stamp" color={RC_RED} style={{...smallCaps, fontWeight: 700, fontSize: 52, lineHeight: 1, color: RC_RED, paddingLeft: '0.24em'}}>
						Reality check
					</AuditText>
				</div>
			</div>
			<AuditText kind="rc-text" color="#ffffff" style={{fontFamily: JFONTS.serif, fontWeight: 400, fontSize: 50, lineHeight: 1.18, color: '#fff', textAlign: 'center', maxWidth: 1080, textWrap: 'balance', marginTop: 44, opacity: body, transform: `translateY(${((1 - body) * 10).toFixed(1)}px)`, textShadow: SHADOW}}>
				{text}
			</AuditText>
			<AuditText kind="rc-phrase" color={GOLD} style={{fontFamily: JFONTS.serif, fontStyle: 'italic', fontSize: 46, color: GOLD, marginTop: 34, opacity: phrase, textShadow: SHADOW}}>
				{tag ?? CATCHPHRASE}
			</AuditText>
		</AbsoluteFill>
	);
};
