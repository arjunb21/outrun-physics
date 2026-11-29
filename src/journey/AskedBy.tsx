/** Viewer episodes: "TODAY'S QUESTION, ASKED BY @name" over the window at the start of the trip. */
import React from 'react';
import {AuditText} from '../engine/core/Text';
import {EASE, ramp} from '../engine/core/motion';
import {VIEW} from './Panel';
import {HX, JFONTS} from './fonts';

export const AskedByCard: React.FC<{t: number; name: string; question: string}> = ({t, name, question}) => {
	const dur = 6;
	if (t < 0 || t > dur) return null;
	const o = ramp(t, 0, 0.5, EASE.out) * (1 - ramp(t, dur - 0.6, dur, EASE.in));
	return (
		<div style={{position: 'absolute', left: VIEW.x + 40, top: VIEW.y + 40, maxWidth: VIEW.w - 80, opacity: o, transform: `translateY(${((1 - o) * -10).toFixed(1)}px)`, background: 'rgba(6,8,14,0.9)', border: `2px solid ${HX.gold}`, borderRadius: 12, padding: '14px 22px', boxShadow: '0 10px 40px rgba(0,0,0,0.5)'}}>
			<AuditText kind="asked-label" color={HX.goldLight} style={{fontFamily: JFONTS.brand, fontWeight: 700, fontSize: 22, letterSpacing: '0.2em', color: HX.goldLight}}>
				{`TODAY'S QUESTION · ASKED BY ${name.startsWith('@') ? name : '@' + name}`}
			</AuditText>
			<AuditText kind="asked-q" color="#ffffff" style={{fontFamily: JFONTS.serif, fontStyle: 'italic', fontSize: 40, color: '#ffffff', marginTop: 6, lineHeight: 1.15}}>
				{`“${question}”`}
			</AuditText>
		</div>
	);
};
