/**
 * Outrun Physics branding: the logo mark (a world with a tilted orbit and a
 * single moon, the "what if" of every story), the wordmark, the intro
 * sting and the end card. The same mark is used for the channel logo,
 * banner and thumbnails so the channel looks consistent.
 */
import React from 'react';
import {AbsoluteFill} from 'remotion';
import {alpha, mix} from '../../storyboard/palette';
import {GlowClouds, GradientSky} from '../core/Backdrop';
import {Particles} from '../core/Particles';
import {useLook, useSceneTime} from '../core/context';
import {BRAND_FONT} from '../core/fonts';
import {EASE, ramp} from '../core/motion';
import BRAND_SETTINGS from '../../brand.json';

export const BRAND = {
	name: BRAND_SETTINGS.name.toUpperCase(),
	tagline: 'WHAT IF…?',
	gold: '#e9c46a',
	ink: '#070a12',
	ivory: '#f4efe4',
};

/**
 * The mark. progress 0..1 draws it (orbit stroke, planet, moon).
 * orbitAngle moves the moon along the orbit.
 */
export const LogoMark: React.FC<{size: number; progress?: number; orbitAngle?: number; color?: string; accent?: string; glow?: number}> = ({
	size,
	progress = 1,
	orbitAngle = -0.55,
	color = BRAND.ivory,
	accent = BRAND.gold,
	glow = 1,
}) => {
	const r = 100;
	const orbitLen = 2 * Math.PI * Math.sqrt((170 ** 2 + 58 ** 2) / 2);
	const orbitP = ramp(progress, 0, 0.75, EASE.inOut);
	const planetP = ramp(progress, 0.1, 0.6, EASE.out);
	const moonP = ramp(progress, 0.55, 1, EASE.back);
	const mx = Math.cos(orbitAngle) * 170;
	const my = Math.sin(orbitAngle) * 58;
	const rot = -18;
	const rad = (rot * Math.PI) / 180;
	const moonX = mx * Math.cos(rad) - my * Math.sin(rad);
	const moonY = mx * Math.sin(rad) + my * Math.cos(rad);
	// The moon is hidden behind the planet on the back half of the orbit
	const behind = Math.sin(orbitAngle) < 0 && Math.hypot(moonX, moonY) < r + 8;
	return (
		<svg width={size} height={size} viewBox="-220 -220 440 440" style={{overflow: 'visible'}}>
			<defs>
				<radialGradient id="hx-planet" cx="35%" cy="30%" r="80%">
					<stop offset="0" stopColor={mix(color, '#ffffff', 0.3)} />
					<stop offset="0.55" stopColor={mix(color, BRAND.ink, 0.55)} />
					<stop offset="1" stopColor={mix(color, BRAND.ink, 0.92)} />
				</radialGradient>
				<radialGradient id="hx-glow">
					<stop offset="0" stopColor={accent} stopOpacity={0.35 * glow} />
					<stop offset="1" stopColor={accent} stopOpacity={0} />
				</radialGradient>
			</defs>
			<circle r={210} fill="url(#hx-glow)" opacity={planetP} />
			{/* back half of orbit */}
			<g transform={`rotate(${rot})`}>
				<ellipse rx={170} ry={58} fill="none" stroke={alpha(accent, 0.45)} strokeWidth={5} strokeDasharray={`${orbitLen * orbitP} ${orbitLen}`} strokeLinecap="round" />
			</g>
			<circle r={r * planetP} fill="url(#hx-planet)" stroke={alpha(color, 0.9)} strokeWidth={4} />
			{/* terminator line: day / night: "what if" the world were different */}
			<path d={`M0,${-r * planetP} A ${r * planetP * 0.42} ${r * planetP} 0 0 1 0 ${r * planetP}`} fill="none" stroke={alpha(color, 0.55)} strokeWidth={3} />
			{/* front half of orbit drawn over the planet */}
			<g transform={`rotate(${rot})`}>
				<path d="M -170 0 A 170 58 0 0 0 170 0" fill="none" stroke={accent} strokeWidth={6} strokeLinecap="round" strokeDasharray={`${(orbitLen / 2) * orbitP} ${orbitLen}`} />
			</g>
			{!behind ? <circle cx={moonX} cy={moonY} r={20 * moonP} fill={accent} stroke={BRAND.ink} strokeWidth={4} /> : null}
		</svg>
	);
};

export const Wordmark: React.FC<{size: number; progress?: number; color?: string; tracking?: number}> = ({size, progress = 1, color = BRAND.ivory, tracking = 0.32}) => {
	const p = ramp(progress, 0, 1, EASE.out);
	return (
		<div
			style={{
				fontFamily: BRAND_FONT,
				fontWeight: 700,
				fontSize: size,
				letterSpacing: `${tracking + (1 - p) * 0.4}em`,
				paddingLeft: `${tracking + (1 - p) * 0.4}em`,
				color,
				opacity: p,
				whiteSpace: 'nowrap',
				textShadow: `0 0 ${size * 0.6}px ${alpha(BRAND.gold, 0.25)}`,
			}}
		>
			{BRAND.name}
		</div>
	);
};

/** ~4.5 s channel sting between the cold open and chapter 1. */
export const IntroSting: React.FC = () => {
	const {palette, hideText} = useLook();
	const {t, dur} = useSceneTime();
	const draw = ramp(t, 0.2, 2.2, EASE.inOut);
	const word = ramp(t, 1.2, 2.6, EASE.out);
	const tag = ramp(t, 2.2, 3.0, EASE.out);
	const out = ramp(t, dur - 0.9, dur, EASE.in);
	const scale = 0.96 + 0.06 * ramp(t, 0, dur, EASE.soft);
	return (
		<AbsoluteFill style={{background: BRAND.ink}}>
			<GradientSky top={BRAND.ink} bottom={mix(BRAND.ink, palette.bg1, 0.6)} glowColor={BRAND.gold} glowSize={0.5} glowAt={[0.5, 0.42]} />
			<Particles kind="stars" seed="sting" intensity={0.5} opacity={0.7} />
			<GlowClouds color={BRAND.gold} strength={0.06} seed="sting" />
			<AbsoluteFill style={{justifyContent: 'center', alignItems: 'center', opacity: 1 - out, transform: `scale(${scale.toFixed(5)})`}}>
				<div style={{marginTop: -60}}>
					<LogoMark size={300} progress={draw} orbitAngle={-0.6 + t * 0.35} />
				</div>
				<div data-audit="text" data-audit-kind="brand" data-audit-color={BRAND.ivory} style={{marginTop: 18, visibility: hideText ? 'hidden' : undefined}}>
					<Wordmark size={84} progress={word} />
				</div>
				<div
					data-audit="text"
					data-audit-kind="brand-tagline"
					data-audit-color={BRAND.gold}
					style={{fontFamily: BRAND_FONT, fontWeight: 500, fontSize: 30, letterSpacing: '0.6em', paddingLeft: '0.6em', color: BRAND.gold, marginTop: 22, opacity: tag, visibility: hideText ? 'hidden' : undefined}}
				>
					{BRAND.tagline}
				</div>
			</AbsoluteFill>
		</AbsoluteFill>
	);
};

/** 12 s end card with clear space for YouTube's end-screen elements. */
export const EndCard: React.FC<{title: string}> = ({title}) => {
	const {palette, fonts, hideText} = useLook();
	const {t, dur} = useSceneTime();
	const a = ramp(t, 0.6, 2.0, EASE.out);
	const b = ramp(t, 1.4, 2.8, EASE.out);
	const out = ramp(t, dur - 1.2, dur, EASE.in);
	return (
		<AbsoluteFill style={{background: BRAND.ink, opacity: 1 - out}}>
			<GradientSky top={BRAND.ink} bottom={mix(BRAND.ink, palette.bg1, 0.7)} glowColor={palette.glow} glowSize={0.6} glowAt={[0.5, 0.3]} />
			<Particles kind="stars" seed="end" intensity={0.5} opacity={0.6} />
			<AbsoluteFill style={{alignItems: 'center', paddingTop: 110, opacity: a}}>
				<LogoMark size={150} progress={1} orbitAngle={-0.6 + t * 0.25} />
				<div data-audit="text" data-audit-kind="brand" data-audit-color={BRAND.ivory} style={{marginTop: 6, visibility: hideText ? 'hidden' : undefined}}>
					<Wordmark size={56} />
				</div>
				<div
					data-audit="text"
					data-audit-kind="endcard-line"
					data-audit-color={palette.textDim}
					style={{fontFamily: fonts.body, fontWeight: 500, fontSize: 38, color: palette.textDim, marginTop: 26, opacity: b, visibility: hideText ? 'hidden' : undefined, textAlign: 'center', maxWidth: 1400}}
				>
					{`You just watched: ${title}`}
				</div>
			</AbsoluteFill>
			{/* Space for YouTube end-screen elements (added in YouTube Studio) */}
			<AbsoluteFill style={{flexDirection: 'row', justifyContent: 'center', alignItems: 'flex-end', gap: 120, paddingBottom: 150, opacity: b * 0.55}}>
				<div style={{width: 640, height: 360, border: `2px solid ${alpha(palette.text, 0.18)}`, borderRadius: 14, background: alpha('#000000', 0.25)}} />
				<div style={{width: 260, height: 260, marginBottom: 50, border: `2px solid ${alpha(palette.text, 0.18)}`, borderRadius: '50%', background: alpha('#000000', 0.25)}} />
			</AbsoluteFill>
		</AbsoluteFill>
	);
};
