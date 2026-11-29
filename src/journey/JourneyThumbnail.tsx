/**
 * Journey thumbnail (1280x720): the biggest moment of the trip (a planet
 * filling the sky, the edge of space...) with the readout from that moment
 * in huge light serif, the italic question, and the Outrun Physics mark.
 */
import React, {useMemo} from 'react';
import {AbsoluteFill} from 'remotion';
import type {JourneyStoryboard} from './schema';
import {planOf} from './plan';
import {LookContext} from '../engine/core/context';
import {makePalette} from '../storyboard/palette';
import {FONT_SETS} from '../engine/core/fonts';
import {LogoMark} from '../engine/brand/Brand';
import {WorldView} from './worlds';
import {approaching, LandmarkLayer} from './Landmarks';
import {primaryReadout} from './format';
import {HX, JFONTS} from './fonts';
import {RC_RED} from './Signature';
import {Viewfinder} from './Identity';
import {Kite} from './Companion';

export type JourneyThumbnailProps = {storyboard: JourneyStoryboard; landmark: number | null};

const BODY_LOOKS = ['earth', 'moon', 'mars', 'venus', 'mercury', 'sun', 'gasGiant', 'ringedGiant', 'ice', 'star', 'redDwarf', 'nebula', 'galaxy', 'blackHole', 'cloud', 'layer', 'creature', 'city', 'mountain'];

export const pickThumbnailLandmark = (sb: JourneyStoryboard) => {
	const ls = sb.journey.landmarks;
	const idx = (pred: (i: number) => boolean) => [...ls.keys()].reverse().find(pred);
	return idx((i) => ls[i].dramatic && BODY_LOOKS.includes(ls[i].look)) ?? idx((i) => BODY_LOOKS.includes(ls[i].look)) ?? Math.floor(ls.length * 0.7);
};

export const JourneyThumbnail: React.FC<JourneyThumbnailProps> = ({storyboard, landmark}) => {
	const j = storyboard.journey;
	const plan = useMemo(() => planOf(storyboard), [storyboard]);
	const i = landmark ?? pickThumbnailLandmark(storyboard);
	const A = Math.min(15, plan.spacing * 0.5);
	const tt = plan.passTimes[i] - A * 0.24;
	// Landmarks pass on alternating sides; mirror so the big moment sits on the right, away from the text
	const mirror = i % 2 === 1;
	const s = plan.state(tt);
	const look = {palette: makePalette(storyboard.meta.palette), fonts: FONT_SETS['bebas-inter'], seed: storyboard.meta.seed, hideText: false, audit: false, bare: true};
	const seed = `j${storyboard.meta.seed}`;
	const r = primaryReadout(j, s);
	const valueSize = r.value.length > 9 ? 112 : 150;
	return (
		<AbsoluteFill style={{background: '#000', overflow: 'hidden'}}>
			<div style={{position: 'absolute', width: 1920, height: 1080, transform: mirror ? 'translateX(1280px) scale(-0.6667, 0.6667)' : 'scale(0.6667)', transformOrigin: '0 0', filter: 'contrast(1.12) saturate(1.2)'}}>
				<LookContext.Provider value={look}>
					<WorldView world={s.world} progress={0.6} lift={0} ground={s.ground} groundSpeed={s.groundSpeed} flow={s.flow} flowSpeed={s.flowSpeed} t={tt} seed={seed} tint={look.palette.glow} kind={j.kind} pos={s.pos} />
					<LandmarkLayer items={approaching(j.landmarks, plan.passTimes, tt, plan.spacing)} world={s.world} t={tt} seed={seed} labels={false} />
				</LookContext.Provider>
			</div>
			{j.companion === 'kite' ? (
				// Not mirrored: the kite always sits between the text and the big moment
				<div style={{position: 'absolute', width: 1920, height: 1080, transform: 'translateX(-90px) scale(0.6667)', transformOrigin: '0 0'}}>
					<Kite t={tt} seed={seed} storm={0.3} />
				</div>
			) : null}
			<AbsoluteFill style={{background: 'linear-gradient(90deg, rgba(0,0,0,0.7) 0%, rgba(0,0,0,0.35) 45%, rgba(0,0,0,0) 70%)'}} />
			<AbsoluteFill style={{padding: '70px 64px', justifyContent: 'center'}}>
				<div style={{fontFamily: JFONTS.brand, fontWeight: 700, fontSize: 34, letterSpacing: '0.2em', color: HX.ivory, textShadow: '0 2px 8px rgba(0,0,0,0.8)'}}>{j.primary.label.toUpperCase()}</div>
				<div style={{width: 300, height: 3, margin: '10px 0 6px', background: `linear-gradient(90deg, ${HX.gold}, rgba(233,196,106,0))`}} />
				<div style={{fontFamily: JFONTS.mono, fontWeight: 300, fontSize: valueSize * 0.86, letterSpacing: '-0.03em', lineHeight: 1, color: '#fff', textShadow: '0 4px 18px rgba(0,0,0,0.8)', whiteSpace: 'nowrap', marginTop: 4}}>
					{r.value}
					<span style={{fontFamily: JFONTS.brand, fontWeight: 600, fontSize: 36, marginLeft: 14, letterSpacing: '0.06em', color: HX.goldLight}}>{r.unit}</span>
				</div>
				<div style={{fontFamily: JFONTS.serif, fontStyle: 'italic', fontSize: 68, color: '#f3d58a', marginTop: 26, textShadow: '0 3px 14px rgba(0,0,0,0.85)', maxWidth: 820, lineHeight: 1.05}}>{storyboard.meta.thumbnailText}</div>
				{j.realityChecks.length ? (
					<div style={{alignSelf: 'flex-start', marginTop: 30, fontFamily: JFONTS.brand, fontWeight: 700, fontSize: 32, letterSpacing: '0.22em', paddingLeft: '0.22em', color: RC_RED, border: `5px solid ${RC_RED}`, borderRadius: 8, padding: '6px 16px 6px 24px', background: 'rgba(10,4,6,0.72)', transform: 'rotate(-3deg)', boxShadow: '0 0 30px rgba(255,74,58,0.35)'}}>REALITY CHECK</div>
				) : null}
			</AbsoluteFill>
			<div style={{position: 'absolute', inset: 0, transform: 'scale(0.6667)', transformOrigin: '0 0', width: 1920, height: 1080}}>
				<Viewfinder />
			</div>
			<div style={{position: 'absolute', right: 34, top: 30, opacity: 0.95}}>
				<LogoMark size={96} />
			</div>
		</AbsoluteFill>
	);
};
