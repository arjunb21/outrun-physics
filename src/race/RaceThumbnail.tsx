/**
 * Race thumbnail (1280x720): the racers stacked in their colours with VS
 * between them, the finish target glowing on the right, and the question.
 */
import React from 'react';
import {AbsoluteFill} from 'remotion';
import type {RaceStoryboard} from './schema';
import {RACER_COLORS} from './RaceVideo';
import {LogoMark} from '../engine/brand/Brand';
import {Viewfinder} from '../journey/Identity';
import {HX, JFONTS} from '../journey/fonts';

export type RaceThumbnailProps = {storyboard: RaceStoryboard};

const Target: React.FC<{name: string}> = ({name}) => {
	const n = name.toLowerCase();
	const sun = /sun|star/.test(n);
	const moon = /moon/.test(n);
	const light = sun ? '#fff1b8' : moon ? '#e6e2d8' : '#9fc4ff';
	const dark = sun ? '#ff9a3a' : moon ? '#5d5a54' : '#203a70';
	return (
		<svg width={520} height={520} viewBox="0 0 520 520" style={{position: 'absolute', right: -40, top: 100}}>
			<defs>
				<radialGradient id="tg" cx="35%" cy="32%" r="78%">
					<stop offset="0" stopColor={light} />
					<stop offset="1" stopColor={dark} />
				</radialGradient>
				<radialGradient id="th">
					<stop offset="0" stopColor={sun ? '#ffb84a' : '#9fb8ff'} stopOpacity={0.45} />
					<stop offset="1" stopColor="#000" stopOpacity={0} />
				</radialGradient>
			</defs>
			<circle cx={260} cy={260} r={258} fill="url(#th)" />
			<circle cx={260} cy={260} r={190} fill="url(#tg)" />
			{moon ? [[200, 210, 30], [300, 300, 22], [250, 330, 14], [320, 200, 18]].map(([x, y, r], i) => <circle key={i} cx={x} cy={y} r={r} fill="#8f8c86" opacity={0.5} />) : null}
		</svg>
	);
};

export const RaceThumbnail: React.FC<RaceThumbnailProps> = ({storyboard}) => {
	const r = storyboard.race;
	const size = r.racers.length === 3 ? 74 : 92;
	return (
		<AbsoluteFill style={{background: `radial-gradient(ellipse at 70% 45%, #18223f 0%, ${HX.ink} 70%)`, overflow: 'hidden'}}>
			<Target name={r.finish.name} />
			<div style={{position: 'absolute', inset: 0, transform: 'scale(0.6667)', transformOrigin: '0 0', width: 1920, height: 1080}}>
				<Viewfinder />
			</div>
			<div style={{position: 'absolute', left: 64, top: 70, right: 360, display: 'flex', flexDirection: 'column', gap: 6}}>
				{r.racers.map((x, i) => (
					<React.Fragment key={i}>
						{i > 0 ? <div style={{fontFamily: JFONTS.serif, fontStyle: 'italic', fontSize: 46, color: HX.ivory, marginLeft: 6, lineHeight: 1}}>vs</div> : null}
						<div style={{display: 'flex', alignItems: 'center', gap: 18}}>
							<div style={{width: 16, height: size * 0.9, borderRadius: 4, background: RACER_COLORS[i]}} />
							<div style={{fontFamily: JFONTS.brand, fontWeight: 700, fontSize: size, color: RACER_COLORS[i], lineHeight: 1, textShadow: '0 4px 18px rgba(0,0,0,0.8)', whiteSpace: 'nowrap'}}>{x.name}</div>
						</div>
					</React.Fragment>
				))}
			</div>
			<div style={{position: 'absolute', left: 64, bottom: 62, fontFamily: JFONTS.serif, fontStyle: 'italic', fontSize: 62, color: HX.goldLight, textShadow: '0 3px 14px rgba(0,0,0,0.85)'}}>{`Who reaches ${r.finish.name} first?`}</div>
			<div style={{position: 'absolute', right: 34, top: 30}}>
				<LogoMark size={96} />
			</div>
		</AbsoluteFill>
	);
};
