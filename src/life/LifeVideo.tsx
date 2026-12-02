/**
 * The LIFE video: a narrated day in the life of a stickman, as a flat cartoon.
 *   title card  - the question, the hero waking up, the hook read aloud
 *   scenes      - one place per scene (iris wipe in), the clock in the corner,
 *                 the hero and up to three others acting each line, bubbles,
 *                 writing on the board, comic pop-ups, captions of the narration
 *   ask         - the comment question, the hero waving
 *   end card    - the channel's end card (same as every other video)
 * The narration and sound are added by the pipeline (audioSrc only for previews).
 */
import React, {useMemo} from 'react';
import {AbsoluteFill, Img, Sequence, staticFile, useCurrentFrame, useVideoConfig} from 'remotion';
import {Audio} from '@remotion/media';
import {loadFont as loadFredoka} from '@remotion/google-fonts/Fredoka';
import {loadFont as loadGochi} from '@remotion/google-fonts/GochiHand';
import type {LifeBeat, LifeStoryboard, Who} from './schema';
import {planLife, SCENE_IN_SEC, type LifePlan, type PlannedBeat, type PlannedScene} from './plan';
import {Crowd, Dog, Stickman} from './Stickman';
import {BOARD, FLOOR_Y, Place, Seat, plateKey, type BoardSpot} from './Settings';
import {END_CARD_SEC} from '../journey/plan';
import {LookContext, SceneContext, type VideoLook} from '../engine/core/context';
import {makePalette} from '../storyboard/palette';
import {FONT_SETS} from '../engine/core/fonts';
import {EASE, ramp} from '../engine/core/motion';
import {EndCard} from '../engine/brand/Brand';
import {AuditText} from '../engine/core/Text';
import {TextAudit} from '../engine/audit/TextAudit';
import BRAND from '../brand.json';

const fredoka = loadFredoka('normal', {weights: ['500', '600', '700'], subsets: ['latin']});
const gochi = loadGochi('normal', {weights: ['400'], subsets: ['latin']});
export const LFONT = fredoka.fontFamily;
export const HAND = gochi.fontFamily;
export const LINK = '#1f1d24';
export const SUN = '#ffd43b';

/** plates: Blender-rendered 3D rooms (public/ paths) by plateKey(setting, clock); without them the rooms are drawn in SVG. */
export type LifeProps = {storyboard: LifeStoryboard; audioSrc: string | null; hideText: boolean; audit: boolean; fps: number; plates?: Record<string, string>};

const Plate: React.FC<{src: string}> = ({src}) => <Img src={staticFile(src)} style={{position: 'absolute', left: 0, top: 0, width: 1920, height: 1080}} />;

const FIG_SCALE = 1.55;
const HERO_SOLO_X = 900;
const HERO_X = 520;
const OTHER_X = [1010, 1350, 1690];

const pill = (size: number): React.CSSProperties => ({fontFamily: LFONT, fontWeight: 600, fontSize: size, color: LINK, background: '#ffffff', border: `5px solid ${LINK}`, borderRadius: 999, padding: '6px 26px', whiteSpace: 'nowrap', boxShadow: `0 6px 0 ${LINK}`});

/** A speech or thought bubble pointing down at (x, y). */
const Bubble: React.FC<{x: number; y: number; text: string; kind: 'thought' | 'speech'; t: number; side?: 'left' | 'right'}> = ({x, y, text, kind, t, side = 'right'}) => {
	const k = ramp(t, 0, 0.28, EASE.back);
	const w = Math.min(560, 90 + text.length * 17);
	const left = side === 'right' ? x - 60 : x - w + 60;
	return (
		<div style={{position: 'absolute', left, top: y - 170, width: w, transform: `scale(${k.toFixed(3)})`, transformOrigin: `${side === 'right' ? 60 : w - 60}px 170px`}}>
			<div style={{background: '#fff', border: `5px solid ${LINK}`, borderRadius: kind === 'thought' ? 60 : 28, padding: '14px 22px', textAlign: 'center', boxShadow: `0 6px 0 ${LINK}`}}>
				<AuditText kind="bubble" color={LINK} style={{fontFamily: LFONT, fontWeight: 600, fontSize: 38, color: LINK, lineHeight: 1.12, textWrap: 'balance'}}>
					{text}
				</AuditText>
			</div>
			{kind === 'speech' ? (
				<svg width={60} height={50} style={{position: 'absolute', left: side === 'right' ? 40 : w - 100, top: '100%', marginTop: -6}}>
					<path d={side === 'right' ? 'M 6 0 L 40 0 L 10 44 Z' : 'M 54 0 L 20 0 L 50 44 Z'} fill="#fff" stroke={LINK} strokeWidth={5} strokeLinejoin="round" />
					<rect x={8} y={0} width={30} height={7} fill="#fff" transform={side === 'right' ? '' : 'translate(14 0)'} />
				</svg>
			) : (
				<svg width={80} height={70} style={{position: 'absolute', left: side === 'right' ? 30 : w - 110, top: '100%'}}>
					<circle cx={side === 'right' ? 22 : 58} cy={16} r={13} fill="#fff" stroke={LINK} strokeWidth={4} />
					<circle cx={side === 'right' ? 12 : 68} cy={48} r={8} fill="#fff" stroke={LINK} strokeWidth={4} />
				</svg>
			)}
		</div>
	);
};

/** "1/2^s" -> 1/2 with a raised s: powers written with ^ become superscripts. */
const withPowers = (t: string): React.ReactNode =>
	t.split(/(\^\(?[\w.+-]+\)?)/).map((part, i) => (part.startsWith('^') ? <sup key={i} style={{fontSize: '0.62em', verticalAlign: '0.75em', lineHeight: 0}}>{part.slice(1).replace(/^\((.*)\)$/, '$1')}</sup> : part));

/** Text written on the place's board, screen, note or sign. */
const BoardText: React.FC<{spot: BoardSpot; text: string; t: number}> = ({spot, text, t}) => {
	const shown = Math.max(1, Math.round(text.length * ramp(t, 0.1, 0.1 + Math.min(1.4, text.length * 0.05), EASE.soft)));
	const style: React.CSSProperties =
		spot.style === 'chalk'
			? {fontFamily: HAND, color: '#f8f9fa'}
			: spot.style === 'screen'
				? {fontFamily: LFONT, fontWeight: 700, color: '#ffffff'}
				: spot.style === 'white'
					? {fontFamily: HAND, color: '#1c4ba0'}
					: {fontFamily: HAND, color: LINK};
	const size = Math.max(40, Math.min(spot.h * 0.42, (spot.w / Math.max(6, text.length)) * 1.9, 110));
	const backing = spot.style === 'paper' ? {background: '#fffdf4', border: `5px solid ${LINK}`, transform: 'rotate(-2deg)', boxShadow: `0 6px 0 ${LINK}`} : spot.style === 'sign' ? {background: '#2b9348', border: `6px solid ${LINK}`, borderRadius: 16, boxShadow: `0 6px 0 ${LINK}`} : {};
	return (
		<div style={{position: 'absolute', left: spot.x, top: spot.y, width: spot.w, height: spot.h, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 18, boxSizing: 'border-box', ...backing}}>
			<AuditText kind="board" color={spot.style === 'sign' ? '#ffffff' : (style.color as string)} style={{...style, ...(spot.style === 'sign' ? {color: '#fff', fontFamily: LFONT, fontWeight: 700} : {}), fontSize: size, lineHeight: 1.05, textAlign: 'center', textWrap: 'balance'}}>
				{withPowers(text.slice(0, shown))}
			</AuditText>
		</div>
	);
};

/** A comic pop-up: a sun-yellow burst with a big word, bouncing in. */
const Pop: React.FC<{text: string; t: number; x: number; y: number}> = ({text, t, x, y}) => {
	if (t < 0 || t > 2.2) return null;
	const s = ramp(t, 0, 0.18, EASE.out) * (1 + 0.15 * Math.sin(Math.min(1, t / 0.5) * Math.PI)) * (1 - ramp(t, 1.9, 2.2, EASE.in));
	const pts = Array.from({length: 24}, (_, i) => {
		const r = i % 2 ? 150 : 210;
		const a = (i / 24) * Math.PI * 2 + t * 0.4;
		return `${(Math.cos(a) * r * 1.5).toFixed(1)},${(Math.sin(a) * r).toFixed(1)}`;
	}).join(' ');
	return (
		<div style={{position: 'absolute', left: x - 330, top: y - 220, width: 660, height: 440, transform: `scale(${(0.78 * s).toFixed(3)}) rotate(-6deg)`, display: 'flex', alignItems: 'center', justifyContent: 'center'}}>
			<svg width={660} height={440} viewBox="-330 -220 660 440" style={{position: 'absolute', inset: 0}}>
				<polygon points={pts} fill={SUN} stroke={LINK} strokeWidth={7} strokeLinejoin="round" />
			</svg>
			<AuditText kind="pop" color={LINK} style={{position: 'relative', fontFamily: LFONT, fontWeight: 700, fontSize: Math.min(74, 640 / Math.max(5, text.length)), color: LINK, textAlign: 'center', maxWidth: 420, lineHeight: 1, WebkitTextStroke: '0px', textTransform: 'uppercase'}}>
				{text}
			</AuditText>
		</div>
	);
};

const Captions: React.FC<{text: string | null; opacity?: number}> = ({text, opacity = 1}) =>
	text ? (
		<div style={{position: 'absolute', left: 0, right: 0, bottom: 46, display: 'flex', justifyContent: 'center', opacity}}>
			<AuditText kind="caption" color={LINK} style={{fontFamily: LFONT, fontWeight: 600, fontSize: 52, color: LINK, background: 'rgba(255,255,255,0.94)', border: `5px solid ${LINK}`, borderRadius: 22, padding: '8px 30px', maxWidth: 1500, textAlign: 'center', boxShadow: `0 6px 0 ${LINK}`}}>
				{text}
			</AuditText>
		</div>
	) : null;

const figureX = (n: number) => (n === 0 ? HERO_SOLO_X : HERO_X);
const DARK = new Set(['newsroom', 'stage']);

/** Everything in one scene at time t. */
const SceneView: React.FC<{sb: LifeStoryboard; ps: PlannedScene; plan: LifePlan; t: number; hideText: boolean; plates?: Record<string, string>}> = ({sb, ps, plan, t, hideText, plates}) => {
	const plate = plates?.[plateKey(ps.scene.setting, ps.scene.clock)];
	const pb = plan.beatAt(ps, t);
	const b = pb.beat;
	const tb = t - pb.start;
	const ts = t - ps.start;
	const setting = ps.scene.setting;
	const others = b.others.filter((o) => o.who !== 'crowd' && o.who !== 'dog').slice(0, 3);
	const crowd = b.others.some((o) => o.who === 'crowd');
	const dog = b.others.some((o) => o.who === 'dog');
	const heroX = figureX(others.length + (crowd ? 1 : 0));
	const heroSleepsInBed = b.hero.pose === 'sleep' && setting === 'bedroom';
	const heroPos = heroSleepsInBed ? {x: 470, y: FLOOR_Y - 150} : {x: heroX, y: FLOOR_Y};
	// the latest board text so far in this scene stays written
	const boardBeat = [...ps.beats].reverse().find((x) => x.start <= t && x.beat.board);
	const zoom = 1 + 0.05 * ramp(ts, 0, ps.end - ps.start, EASE.inOut) + 0.025 * (b.pop ? Math.max(0, 1 - Math.abs(tb - 0.35) / 0.5) : 0);
	const iris = ramp(ts, 0, SCENE_IN_SEC, EASE.out);
	const cap = pb.captions.find((c) => t >= c.start && t < c.end) ?? (tb < 0.2 ? null : pb.captions[pb.captions.length - 1]);
	const headY = (pose: string) => FLOOR_Y - (pose === 'sit' ? 270 : 360) * FIG_SCALE;
	return (
		<AbsoluteFill style={{clipPath: iris < 1 ? `circle(${(iris * 120).toFixed(2)}% at ${heroPos.x}px ${heroPos.y - 200}px)` : undefined}}>
			<AbsoluteFill style={{transform: `scale(${zoom.toFixed(4)})`, transformOrigin: `${heroPos.x}px ${FLOOR_Y - 220}px`}}>
				{plate ? <Plate src={plate} /> : null}
				<svg width={1920} height={1080} viewBox="0 0 1920 1080" style={{position: 'absolute', inset: 0}}>
					{plate ? null : <Place setting={setting} clock={ps.scene.clock ?? '12:00 PM'} t={t} id={`${ps.scene.id}`} />}
					{crowd ? (
						<g transform={`translate(1260 ${FLOOR_Y - 20}) scale(2.1)`}>
							<Crowd t={t} seed={ps.index} />
						</g>
					) : null}
					{others.map((o, i) =>
						o.pose === 'sit' && setting !== 'bus' ? (
							<Seat key={`seat${i}`} x={OTHER_X[i]} scale={FIG_SCALE} />
						) : null,
					)}
					{b.hero.pose === 'sit' && !heroSleepsInBed && setting !== 'bus' ? <Seat x={heroPos.x} scale={FIG_SCALE} /> : null}
					{others.map((o, i) => (
						<g key={i} transform={`translate(${OTHER_X[i]} ${FLOOR_Y}) scale(${FIG_SCALE})`}>
							<Stickman pose={o.pose} face={o.face} who={o.who as Who} t={tb + i * 0.7} seed={ps.index * 10 + i + 1} talk={o.says ? 1 : 0} flip halo={DARK.has(setting)} />
						</g>
					))}
					{dog ? (
						<g transform={`translate(${others.length ? heroPos.x + 240 : Math.min(1700, heroPos.x + 330)} ${FLOOR_Y}) scale(1.7)`}>
							<Dog t={t} seed={ps.index} />
						</g>
					) : null}
					<g transform={`translate(${heroPos.x} ${heroPos.y}) scale(${FIG_SCALE})`}>
						<Stickman pose={b.hero.pose} face={b.hero.face} prop={b.hero.prop} who="hero" accessory={sb.life.accessory} t={tb} seed={ps.index} talk={b.bubble?.kind === 'speech' ? 1 : 0} halo={DARK.has(setting)} />
					</g>
				</svg>
				{boardBeat && !hideText ? <BoardText spot={BOARD[setting]} text={boardBeat.beat.board!} t={t - boardBeat.start} /> : null}
				{!hideText && b.bubble ? <Bubble x={heroPos.x + (others.length ? 40 : 60)} y={headY(b.hero.pose) - 10} text={b.bubble.text} kind={b.bubble.kind} t={tb - 0.25} side={others.length ? 'left' : 'right'} /> : null}
				{!hideText
					? others.map((o, i) => (o.says ? <Bubble key={i} x={OTHER_X[i] - 20} y={headY(o.pose) - 10} text={o.says} kind="speech" t={tb - 0.5 - i * 0.4} side={i === others.length - 1 && OTHER_X[i] > 1500 ? 'left' : 'right'} /> : null))
					: null}
			</AbsoluteFill>
			{!hideText && ps.scene.when && ts < 2.2 ? (
				<div style={{position: 'absolute', left: 0, right: 0, top: 380, display: 'flex', justifyContent: 'center', opacity: Math.min(1, ts / 0.25, (2.2 - ts) / 0.4), transform: `scale(${(0.85 + 0.15 * ramp(ts, 0, 0.35, EASE.back)).toFixed(3)}) rotate(-3deg)`}}>
					<AuditText kind="when-card" color="#ffffff" style={{fontFamily: LFONT, fontWeight: 700, fontSize: 110, color: '#ffffff', background: '#c1121f', border: `8px solid ${LINK}`, borderRadius: 30, padding: '10px 50px', boxShadow: `0 12px 0 ${LINK}`, whiteSpace: 'nowrap'}}>
						{ps.scene.when}
					</AuditText>
				</div>
			) : null}
			{!hideText && b.pop ? <Pop text={b.pop} t={tb - 0.2} x={BOARD[setting].x + BOARD[setting].w / 2 > 1150 ? 400 : 1580} y={270} /> : null}
			{!hideText ? (
				<div style={{position: 'absolute', left: 48, top: 40, display: 'flex', gap: 16, alignItems: 'center'}}>
					{ps.scene.when ? (
						<AuditText kind="when" color="#ffffff" style={{...pill(40), background: '#c1121f', color: '#ffffff', fontWeight: 700}}>
							{ps.scene.when}
						</AuditText>
					) : null}
					{ps.scene.clock ? (
						<AuditText kind="clock" color={LINK} style={{...pill(46), fontWeight: 700}}>
							{ps.scene.clock}
						</AuditText>
					) : null}
					<AuditText kind="chapter" color={LINK} style={{...pill(36), background: SUN}}>
						{ps.scene.title}
					</AuditText>
				</div>
			) : null}
			{!hideText ? <Captions text={cap?.text ?? null} /> : null}
		</AbsoluteFill>
	);
};

const TitleCard: React.FC<{sb: LifeStoryboard; plan: LifePlan; t: number; hideText: boolean; plates?: Record<string, string>}> = ({sb, plan, t, hideText, plates}) => {
	const first = sb.life.scenes[0];
	const wake = t > plan.title.end * 0.55;
	const k = ramp(t, 0.2, 0.75, EASE.out);
	const cap = plan.hookCaptions.find((c) => t >= c.start && t < c.end);
	return (
		<AbsoluteFill>
			{plates?.[plateKey(sb.life.scenes[0].setting, sb.life.scenes[0].clock)] ? <Plate src={plates[plateKey(sb.life.scenes[0].setting, sb.life.scenes[0].clock)]} /> : null}
			<svg width={1920} height={1080} viewBox="0 0 1920 1080" style={{position: 'absolute', inset: 0}}>
				{plates?.[plateKey(first.setting, first.clock)] ? null : <Place setting={first.setting} clock={first.clock ?? '12:00 PM'} t={t} id="title" />}
				<g transform={`translate(1480 ${FLOOR_Y}) scale(${FIG_SCALE})`}>
					<Stickman pose={wake ? 'shocked' : 'slump'} face={wake ? 'starry' : 'sleepy'} who="hero" accessory={sb.life.accessory} t={t} />
				</g>
			</svg>
			<AbsoluteFill style={{background: `rgba(31,29,36,${(0.35 * k).toFixed(3)})`}} />
			{!hideText ? (
				<div style={{position: 'absolute', left: 90, width: 1060, top: 200, display: 'flex', justifyContent: 'flex-start', transform: `scale(${(0.7 + 0.3 * k).toFixed(3)})`, transformOrigin: '30% 50%', opacity: k}}>
					<AuditText kind="title" color={LINK} style={{fontFamily: LFONT, fontWeight: 700, fontSize: 100, color: LINK, background: SUN, border: `8px solid ${LINK}`, borderRadius: 36, padding: '22px 50px', maxWidth: 1060, textAlign: 'center', lineHeight: 1.05, textWrap: 'balance', boxShadow: `0 12px 0 ${LINK}`, transform: 'rotate(-1.5deg)'}}>
						{sb.life.question}
					</AuditText>
				</div>
			) : null}
			{!hideText && sb.life.age ? (
				<div style={{position: 'absolute', left: 1380, top: 250, opacity: ramp(t, 0.9, 1.3, EASE.out), transform: `rotate(6deg) scale(${(0.8 + 0.2 * ramp(t, 0.9, 1.3, EASE.back)).toFixed(3)})`}}>
					<AuditText kind="age" color={LINK} style={{...pill(52), fontWeight: 700}}>
						{`AGE ${sb.life.age}`}
					</AuditText>
				</div>
			) : null}
			{!hideText ? <Captions text={cap?.text ?? null} /> : null}
		</AbsoluteFill>
	);
};

const AskCard: React.FC<{sb: LifeStoryboard; plan: LifePlan; t: number; hideText: boolean}> = ({sb, plan, t, hideText}) => {
	const k = ramp(t, 0, 0.5, EASE.out);
	const cap = plan.askCaptions.find((c) => t + plan.ask.start >= c.start && t + plan.ask.start < c.end);
	return (
		<AbsoluteFill style={{background: SUN}}>
			<svg width={1920} height={1080} viewBox="0 0 1920 1080" style={{position: 'absolute', inset: 0}}>
				{Array.from({length: 18}, (_, i) => {
					const a0 = (i / 18) * Math.PI * 2 + t * 0.15;
					const a1 = a0 + Math.PI / 18;
					return <path key={i} d={`M 1460 640 L ${1460 + Math.cos(a0) * 2000} ${640 + Math.sin(a0) * 2000} L ${1460 + Math.cos(a1) * 2000} ${640 + Math.sin(a1) * 2000} Z`} fill="#ffe066" />;
				})}
				<g transform={`translate(1460 ${FLOOR_Y + 20}) scale(1.5)`}>
					<Stickman pose={t < 2.5 ? 'wave' : 'point'} face="happy" who="hero" accessory={sb.life.accessory} t={t} talk={0} flip />
				</g>
			</svg>
			{!hideText ? (
				<div style={{position: 'absolute', left: 110, top: 220, width: 980, opacity: k, transform: `translateY(${(1 - k) * 40}px)`}}>
					<AuditText kind="ask" color={LINK} style={{fontFamily: LFONT, fontWeight: 700, fontSize: 92, color: LINK, lineHeight: 1.08, textWrap: 'balance'}}>
						{sb.life.ask}
					</AuditText>
					{/comment/i.test(sb.life.ask) ? null : (
					<div style={{marginTop: 40}}>
						<AuditText kind="ask-sub" color={LINK} style={{...pill(60), fontWeight: 700}}>
							Tell me in the comments
						</AuditText>
					</div>
					)}
				</div>
			) : null}
			{!hideText ? <Captions text={cap?.text ?? null} opacity={0} /> : null}
		</AbsoluteFill>
	);
};

export const LifeVideo: React.FC<LifeProps> = ({storyboard, audioSrc, hideText, audit, plates}) => {
	const frame = useCurrentFrame();
	const {fps} = useVideoConfig();
	const plan = useMemo(() => planLife(storyboard), [storyboard]);
	const look = useMemo<VideoLook>(() => ({palette: makePalette('abyss'), fonts: FONT_SETS['bebas-inter'], seed: storyboard.meta.seed, hideText, audit}), [storyboard, hideText, audit]);
	const t = frame / fps;
	const ps = plan.sceneAt(t);
	return (
		<LookContext.Provider value={look}>
			<AbsoluteFill style={{background: LINK, overflow: 'hidden'}}>
				{t < plan.title.end ? <TitleCard sb={storyboard} plan={plan} t={t} hideText={hideText} plates={plates} /> : null}
				{ps ? <SceneView sb={storyboard} ps={ps} plan={plan} t={t} hideText={hideText} plates={plates} /> : null}
				{t >= plan.ask.start && t < plan.endCardStart ? <AskCard sb={storyboard} plan={plan} t={t - plan.ask.start} hideText={hideText} /> : null}
				{!hideText && t < plan.endCardStart ? (
					<div style={{position: 'absolute', right: 44, top: 44, fontFamily: LFONT, fontWeight: 700, fontSize: 28, letterSpacing: '0.12em', color: '#ffffff', background: 'rgba(31,29,36,0.75)', borderRadius: 999, padding: '8px 22px', opacity: 0.85}}>
						{BRAND.name.toUpperCase()}
					</div>
				) : null}
				<Sequence from={Math.round(plan.endCardStart * fps)} durationInFrames={Math.round(END_CARD_SEC * fps)} name="end card">
					<SceneContext.Provider value={{dur: END_CARD_SEC, transIn: 0, seed: 'end', intensity: 0.5}}>
						<EndCard title={storyboard.meta.title} />
					</SceneContext.Provider>
				</Sequence>
				{audioSrc ? (
					<Sequence>
						<Audio src={staticFile(audioSrc)} />
					</Sequence>
				) : null}
				{audit ? <TextAudit /> : null}
			</AbsoluteFill>
		</LookContext.Provider>
	);
};

export type LifeBeatProps = {beat: LifeBeat; pb: PlannedBeat};
