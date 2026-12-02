/**
 * Thumbnail for a LIFE video (1280x720): the hero, shocked and starry-eyed, in
 * the first place of the day, with the big words in a sun-yellow burst.
 */
import React from 'react';
import {AbsoluteFill, Img, staticFile} from 'remotion';
import type {LifeStoryboard} from './schema';
import {Stickman} from './Stickman';
import {FLOOR_Y, Place, plateKey} from './Settings';
import {LFONT, LINK, SUN} from './LifeVideo';

export type LifeThumbnailProps = {storyboard: LifeStoryboard; plates?: Record<string, string>};

export const LifeThumbnail: React.FC<LifeThumbnailProps> = ({storyboard, plates}) => {
	const L = storyboard.life;
	const scene = L.scenes.find((s) => s.setting === 'classroom') ?? L.scenes[0];
	const pts = Array.from({length: 28}, (_, i) => {
		const r = i % 2 ? 250 : 330;
		const a = (i / 28) * Math.PI * 2;
		return `${(Math.cos(a) * r * 1.45).toFixed(1)},${(Math.sin(a) * r).toFixed(1)}`;
	}).join(' ');
	return (
		<AbsoluteFill style={{background: '#fff'}}>
			<div style={{position: 'absolute', left: 0, top: 0, width: 1920, height: 1080, transform: 'scale(0.6667)', transformOrigin: '0 0'}}>
				{plates?.[plateKey(scene.setting, scene.clock)] ? <Img src={staticFile(plates[plateKey(scene.setting, scene.clock)])} style={{position: 'absolute', left: 0, top: 0, width: 1920, height: 1080}} /> : null}
				<svg width={1920} height={1080} viewBox="0 0 1920 1080" style={{position: 'absolute', inset: 0}}>
					{plates?.[plateKey(scene.setting, scene.clock)] ? null : <Place setting={scene.setting} clock={scene.clock ?? '12:00 PM'} t={1} id="thumb" />}
					<rect width={1920} height={1080} fill="rgba(31,29,36,0.25)" />
					<g transform="translate(1270 540)">
						<polygon points={pts} fill={SUN} stroke={LINK} strokeWidth={10} strokeLinejoin="round" />
					</g>
					<g transform={`translate(480 ${FLOOR_Y + 160}) scale(2.35)`}>
						<Stickman pose="shocked" face="starry" who="hero" accessory={L.accessory} t={0.2} />
					</g>
				</svg>
				<div style={{position: 'absolute', left: 820, top: 300, width: 900, height: 480, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', transform: 'rotate(-5deg)'}}>
					<div style={{fontFamily: LFONT, fontWeight: 700, fontSize: 64, color: LINK, letterSpacing: '0.06em'}}>{L.kind === 'explainer' ? 'EXPLAINED' : 'WHAT IF…'}</div>
					<div style={{fontFamily: LFONT, fontWeight: 700, fontSize: Math.min(210, 1500 / Math.max(4, L.thumbnailText.length)), color: LINK, lineHeight: 0.95, textAlign: 'center', textTransform: 'uppercase'}}>{L.thumbnailText}</div>
				</div>
			</div>
		</AbsoluteFill>
	);
};
