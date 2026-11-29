/**
 * Channel art in the same style as the videos:
 *  - ChannelLogo  800x800: the mark alone, centred (YouTube crops avatars to a circle)
 *  - ChannelBanner 2560x1440: wordmark + tagline inside YouTube's safe area
 *    (1546x423, centred), with space art bleeding to the edges for TVs.
 */
import React from 'react';
import {AbsoluteFill} from 'remotion';
import {alpha, makePalette} from '../../storyboard/palette';
import {LookContext, SceneContext} from '../core/context';
import {FONT_SETS, BRAND_FONT} from '../core/fonts';
import {Particles} from '../core/Particles';
import {MiniGlobe} from '../scenes/MiniGlobe';
import {BRAND, LogoMark, Wordmark} from './Brand';
import BRAND_SETTINGS from '../../brand.json';
import {JFONTS} from '../../journey/fonts';

const NEWSREADER = JFONTS.serif;

const palette = makePalette('abyss', 0);
const look = {palette, fonts: FONT_SETS['bebas-inter'], seed: 1, hideText: false, audit: false};
const scene = {dur: 10, transIn: 0, seed: 'brand', intensity: 0.5, fixedT: 4};

const Frame: React.FC<{children: React.ReactNode}> = ({children}) => (
	<LookContext.Provider value={look}>
		<SceneContext.Provider value={scene}>{children}</SceneContext.Provider>
	</LookContext.Provider>
);

/** Faint gold drafting grid, as in the videos' instrument panel. */
const Grid: React.FC<{w: number; h: number; step: number; a?: number}> = ({w, h, step, a = 0.08}) => (
	<svg width={w} height={h} style={{position: 'absolute', inset: 0}}>
		<defs>
			<pattern id={`grid-${step}`} width={step} height={step} patternUnits="userSpaceOnUse">
				<path d={`M${step} 0 L0 0 0 ${step}`} fill="none" stroke={alpha(BRAND.gold, a)} strokeWidth={1.5} />
			</pattern>
		</defs>
		<rect width={w} height={h} fill={`url(#grid-${step})`} />
	</svg>
);

/** Gold viewfinder corners around a box (the channel's frame). */
const Corners: React.FC<{x: number; y: number; w: number; h: number; len: number; stroke: number}> = ({x, y, w, h, len, stroke}) => {
	const c = (cx: number, cy: number, dx: number, dy: number) => `M${cx + dx * len},${cy} L${cx},${cy} L${cx},${cy + dy * len}`;
	return (
		<g fill="none" stroke={BRAND.gold} strokeWidth={stroke} strokeLinecap="round" opacity={0.9}>
			<path d={c(x, y, 1, 1)} />
			<path d={c(x + w, y, -1, 1)} />
			<path d={c(x, y + h, 1, -1)} />
			<path d={c(x + w, y + h, -1, -1)} />
		</g>
	);
};

/** 800x800 profile picture: the orbit mark, large and high-contrast, in a gold ring (YouTube crops to a circle). */
export const ChannelLogo: React.FC = () => (
	<Frame>
		<AbsoluteFill style={{background: `radial-gradient(circle at 50% 44%, #16203a 0%, ${BRAND.ink} 68%)`}}>
			<Grid w={800} h={800} step={50} a={0.07} />
			<AbsoluteFill style={{background: `radial-gradient(circle at 50% 50%, ${alpha(BRAND.gold, 0.2)} 0%, transparent 44%)`}} />
			<svg width={800} height={800} style={{position: 'absolute', inset: 0}}>
				<circle cx={400} cy={400} r={372} fill="none" stroke={BRAND.gold} strokeWidth={10} opacity={0.9} />
				<circle cx={400} cy={400} r={352} fill="none" stroke={alpha(BRAND.gold, 0.35)} strokeWidth={3} />
			</svg>
			<AbsoluteFill style={{justifyContent: 'center', alignItems: 'center'}}>
				<LogoMark size={690} orbitAngle={-0.62} glow={1.2} />
			</AbsoluteFill>
		</AbsoluteFill>
	</Frame>
);

/**
 * 2560x1440 banner. Everything that matters sits in YouTube's safe area
 * (1546x423, centred); the desktop strip (2560x423) adds the Big Picture
 * Earth-to-Moon line and the Reality Check stamp; TVs see the whole sky.
 */
export const ChannelBanner: React.FC = () => {
	const W = 2560;
	const H = 1440;
	const sx = (W - 1546) / 2;
	const sy = (H - 423) / 2;
	// The line runs along the bottom of the desktop strip, under the text
	const earthX = 360;
	const moonX = W - 330;
	const lineY = sy + 423 - 22;
	const youX = earthX + (moonX - earthX) * 0.82;
	return (
		<Frame>
			<AbsoluteFill style={{background: `radial-gradient(ellipse 70% 60% at 50% 45%, #121b33 0%, ${BRAND.ink} 72%)`}}>
				<AbsoluteFill style={{width: 1920, height: 1080, transform: `scale(${W / 1920})`, transformOrigin: '0 0', opacity: 0.8}}>
					<Particles kind="stars" seed="banner" intensity={0.7} />
				</AbsoluteFill>
				<Grid w={W} h={H} step={64} a={0.07} />
				<svg width={W} height={H} style={{position: 'absolute', inset: 0}}>
					{/* TV-only: the Earth's curve along the bottom */}
					<MiniGlobe x={W * 0.5} y={H + 1450} r={1700} t={0} id="banner-earth" spin={0} lon={10} lat={30} light={[0.2, -1]} />
					<circle cx={W * 0.5} cy={H + 1450} r={1735} fill="none" stroke={alpha('#8fd0ff', 0.25)} strokeWidth={22} />
					{/* The Big Picture: Earth, the Moon, and YOU on the line between */}
					<line x1={earthX + 80} y1={lineY} x2={moonX - 30} y2={lineY} stroke={alpha(BRAND.ivory, 0.22)} strokeWidth={3} strokeDasharray="10 16" />
					<line x1={earthX + 80} y1={lineY} x2={youX} y2={lineY} stroke={BRAND.gold} strokeWidth={5} strokeLinecap="round" opacity={0.85} />
					<circle cx={youX} cy={lineY} r={11} fill={BRAND.gold} />
					<circle cx={youX} cy={lineY} r={22} fill="none" stroke={BRAND.gold} strokeWidth={2} opacity={0.6} />
					<MiniGlobe x={earthX} y={lineY} r={70} t={0} id="banner-small-earth" spin={0} lon={-20} lat={10} light={[0.6, -0.8]} />
					<defs>
						<radialGradient id="banner-moon" cx="38%" cy="35%" r="75%">
							<stop offset="0" stopColor="#efece3" />
							<stop offset="0.6" stopColor="#c9c5ba" />
							<stop offset="1" stopColor="#3a3833" />
						</radialGradient>
					</defs>
					<circle cx={moonX} cy={lineY} r={24} fill="url(#banner-moon)" />
					{/* Viewfinder corners around the safe area */}
					<Corners x={sx - 30} y={sy - 10} w={1546 + 60} h={423 + 20} len={70} stroke={5} />
				</svg>
				<div style={{position: 'absolute', left: youX, top: lineY - 64, transform: 'translateX(-50%)', fontFamily: BRAND_FONT, fontWeight: 700, fontSize: 26, letterSpacing: '0.2em', color: BRAND.gold}}>YOU</div>
				<div style={{position: 'absolute', left: earthX, top: lineY + 88, transform: 'translateX(-50%)', fontFamily: BRAND_FONT, fontWeight: 700, fontSize: 24, letterSpacing: '0.2em', color: alpha(BRAND.ivory, 0.8)}}>EARTH</div>
				<div style={{position: 'absolute', left: moonX, top: lineY + 44, transform: 'translateX(-50%)', fontFamily: BRAND_FONT, fontWeight: 700, fontSize: 24, letterSpacing: '0.2em', color: alpha(BRAND.ivory, 0.8)}}>MOON</div>
				{/* Desktop strip, left: the Reality Check stamp */}
				<div style={{position: 'absolute', left: 44, top: sy + 74, transform: 'rotate(-4deg) scale(0.9)', transformOrigin: '0 50%', border: '6px solid #ff6655', borderRadius: 10, padding: '12px 22px', background: 'rgba(8,3,5,0.85)', boxShadow: '0 0 40px rgba(255,74,58,0.3)'}}>
					<div style={{fontFamily: BRAND_FONT, fontWeight: 700, fontSize: 36, letterSpacing: '0.22em', color: '#ff6655', whiteSpace: 'nowrap'}}>REALITY CHECK</div>
				</div>
				<AbsoluteFill style={{background: `radial-gradient(ellipse 30% 20% at 50% 48%, ${alpha(BRAND.gold, 0.1)} 0%, transparent 70%)`}} />
				{/* Safe area: 1546 x 423 centred */}
				<div style={{position: 'absolute', left: sx, top: sy, width: 1546, height: 423, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 34}}>
					<LogoMark size={220} orbitAngle={-0.62} />
					<div style={{display: 'flex', flexDirection: 'column', alignItems: 'flex-start'}}>
						<Wordmark size={86} tracking={0.14} />
						<div style={{fontFamily: BRAND_FONT, fontWeight: 600, fontSize: 36, letterSpacing: '0.4em', color: BRAND.gold, marginTop: 10, paddingLeft: '0.2em'}}>WHAT IF…?</div>
						<div style={{fontFamily: look.fonts.body, fontWeight: 500, fontSize: 34, color: alpha(BRAND.ivory, 0.9), marginTop: 14, paddingLeft: '0.2em'}}>{BRAND_SETTINGS.line}</div>
						<div style={{fontFamily: NEWSREADER, fontStyle: 'italic', fontSize: 38, color: BRAND.gold, marginTop: 8, paddingLeft: '0.2em'}}>Hypothetically, you’re fine.</div>
					</div>
				</div>
			</AbsoluteFill>
		</Frame>
	);
};

/** Debug overlay showing YouTube's banner safe areas (not used in the final PNG). */
export const BannerSafeGuide: React.FC = () => (
	<AbsoluteFill>
		<ChannelBanner />
		<div style={{position: 'absolute', left: (2560 - 1546) / 2, top: (1440 - 423) / 2, width: 1546, height: 423, border: '4px dashed #ff3b3b'}} />
		<div style={{position: 'absolute', left: (2560 - 2560) / 2, top: (1440 - 423) / 2, width: 2560, height: 423, border: '3px dashed #ffb03b'}} />
	</AbsoluteFill>
);
