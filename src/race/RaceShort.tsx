/**
 * The vertical race SHORT (1080x1920): the same simulated race as the long
 * video, re-cut for phones. Racer lanes stacked down the middle, the
 * question on top, the race clock and a progress bar underneath, lead-change
 * banners, a few lines of the long video's commentary, a photo finish and an
 * end card that sends viewers to the full race.
 *
 * Everything that matters sits inside the Shorts safe area: below the top
 * ~8% (search bar) and above the bottom ~22% (title, channel name, buttons).
 */
import React, {useMemo} from 'react';
import {AbsoluteFill, Sequence, staticFile, useCurrentFrame, useVideoConfig} from 'remotion';
import {Audio} from '@remotion/media';
import type {RaceStoryboard} from './schema';
import type {RaceState} from './plan';
import {planRaceShort, SHORT, type RaceShortPlan, type ShortVariant} from './shortPlan';
import {RACER_COLORS} from './RaceVideo';
import {RacerFace, moodOf} from './fx/RacerFace';
import {OvertakeChip, PopCard, SpaceMood, TargetBody, nextOvertake} from './fx/Fx';
import {LookContext, type VideoLook} from '../engine/core/context';
import {makePalette} from '../storyboard/palette';
import {FONT_SETS} from '../engine/core/fonts';
import {Grain} from '../engine/core/Overlay';
import {EASE, ramp} from '../engine/core/motion';
import {LogoMark, Wordmark} from '../engine/brand/Brand';
import {TextAudit} from '../engine/audit/TextAudit';
import {AuditText} from '../engine/core/Text';
import {WorldView, worldFamily} from '../journey/worlds';
import {approaching, LandmarkLayer} from '../journey/Landmarks';
import {EarthBelow} from '../journey/Companion';
import {HouseGrade} from '../journey/Identity';
import {formatDistance, formatDuration} from '../journey/format';
import {HX, JFONTS} from '../journey/fonts';
import type {Landmark} from '../journey/schema';

export type RaceShortProps = {storyboard: RaceStoryboard; variant: ShortVariant; episode?: number; audioSrc: string | null; hideText: boolean; audit: boolean; fps: number};

const SHADOW = '0 2px 4px rgba(0,0,0,0.9), 0 0 22px rgba(0,0,0,0.65)';
const LANES = {x: 32, y: 436, w: 1016, h: 856, gap: 14};
const CLOCK_Y = 1308;
const CAPTION_Y = 1440;
const BACKING = 'rgba(4,6,12,0.8)';

const caps = (size: number, color: string = HX.ivory): React.CSSProperties => ({fontFamily: JFONTS.brand, fontWeight: 700, fontSize: size, letterSpacing: '0.12em', color, textShadow: SHADOW});
const mono = (size: number, color = '#ffffff', weight = 400): React.CSSProperties => ({fontFamily: JFONTS.mono, fontWeight: weight, fontSize: size, color, whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums', letterSpacing: '-0.02em', textShadow: SHADOW});

/** Gold corner brackets: the channel's viewfinder, drawn for the vertical frame. */
const Frame: React.FC = () => {
	const L = 64;
	const m = 26;
	const c = (x: number, y: number, dx: number, dy: number, k: number) => <path key={k} d={`M${x},${y + dy * L} L${x},${y} L${x + dx * L},${y}`} stroke={HX.gold} strokeWidth={4} fill="none" opacity={0.75} />;
	return (
		<svg width={SHORT.W} height={SHORT.H} style={{position: 'absolute', inset: 0}}>
			{c(m, m, 1, 1, 0)}
			{c(SHORT.W - m, m, -1, 1, 1)}
			{c(m, SHORT.H - m, 1, -1, 2)}
			{c(SHORT.W - m, SHORT.H - m, -1, -1, 3)}
		</svg>
	);
};

const Background: React.FC = () => (
	<AbsoluteFill style={{background: `radial-gradient(ellipse at 50% 38%, #17213c 0%, ${HX.ink} 72%)`}}>
		<svg width={SHORT.W} height={SHORT.H} style={{position: 'absolute', inset: 0, opacity: 0.12}}>
			{Array.from({length: 13}, (_, i) => (
				<line key={`v${i}`} x1={i * 90} y1={0} x2={i * 90} y2={SHORT.H} stroke={HX.gold} strokeWidth={1} />
			))}
			{Array.from({length: 22}, (_, i) => (
				<line key={`h${i}`} x1={0} y1={i * 90} x2={SHORT.W} y2={i * 90} stroke={HX.gold} strokeWidth={1} />
			))}
		</svg>
	</AbsoluteFill>
);

/** One racer's lane: its own world, cropped to a wide strip, with name, distance and rank. */
const ShortLane: React.FC<{sb: RaceStoryboard; sp: RaceShortPlan; s: RaceState; i: number; y: number; h: number; ts: number; glow: number; textOpacity: number; intro: number; fxOpacity: number}> = ({sb, sp, s, i, y, h, ts, glow, textOpacity, intro, fxOpacity}) => {
	const r = sb.race;
	const rs = s.racers[i];
	const color = RACER_COLORS[i];
	const scale = Math.max(LANES.w / 1920, h / 1080);
	const offX = -(1920 * scale - LANES.w) / 2;
	const offY = -(1080 * scale - h) / 2;
	const seed = `r${sb.meta.seed}-${i}`;
	const tm = sp.mainOf(ts);
	const common = {ground: rs.ground, groundSpeed: rs.groundSpeed, flow: rs.flow, flowSpeed: rs.flowSpeed, t: ts, seed, tint: '#e9c46a', kind: r.kind, pos: rs.x};
	const cpTimes = sp.plan.crossT[i].map((x) => (Number.isFinite(x) ? x : 1e9));
	const items = approaching(r.checkpoints as unknown as Landmark[], cpTimes, tm, sp.plan.raceSec / Math.max(4, r.checkpoints.length + 1));
	const d = formatDistance(rs.x);
	const isLeader = s.leader === i && ts >= sp.raceStart;
	const faceSize = Math.min(220, h * 0.5);
	const pop = ts >= sp.raceStart ? sp.pops.find((e) => e.racer === i && ts >= e.t && ts < e.t + 2.4) : undefined;
	const ot = nextOvertake(sp.plan, i, tm, 40);
	const big = h > 330;
	return (
		<div style={{position: 'absolute', left: LANES.x, top: y, width: LANES.w, height: h, borderRadius: 18, overflow: 'hidden', boxShadow: `0 0 0 3px ${color}${isLeader ? 'ff' : '88'}, 0 0 ${(36 * glow).toFixed(1)}px ${color}`, background: '#000'}}>
			<div style={{position: 'absolute', left: offX, top: offY, width: 1920, height: 1080, transform: `scale(${scale})`, transformOrigin: '0 0'}}>
				{rs.worldMix < 1 ? <WorldView world={rs.prevWorld} progress={1} lift={worldFamily(rs.prevWorld) === 'road' && worldFamily(rs.world) !== 'road' ? rs.worldMix : 0} {...common} /> : null}
				<AbsoluteFill style={{opacity: rs.worldMix}}>
					<WorldView world={rs.world} progress={0.5} lift={0} {...common} />
				</AbsoluteFill>
				{r.kind === 'up' && ['orbit', 'space'].includes(worldFamily(rs.world)) ? <EarthBelow pos={rs.x} t={ts} seed={seed} /> : null}
				<LandmarkLayer items={items} world={rs.world} t={ts} seed={seed} labels={false} kind={r.kind} />
				<HouseGrade />
			</div>
			{['road', 'air'].includes(worldFamily(rs.world)) ? <div style={{position: 'absolute', inset: 0, background: 'linear-gradient(180deg, rgba(4,6,12,0.42) 0%, rgba(4,6,12,0.12) 45%, rgba(4,6,12,0.22) 100%)'}} /> : null}
			{['orbit', 'space'].includes(worldFamily(rs.world)) ? <SpaceMood x={rs.x} finishX={sp.plan.finishX} finishName={r.finish.name} flow={rs.flow} w={LANES.w} h={h} seed={seed} /> : null}
			{['orbit', 'space'].includes(worldFamily(rs.world)) ? <TargetBody finishName={r.finish.name} finishX={sp.plan.finishX} x={rs.x} w={LANES.w} h={h} t={ts} /> : null}
			<div style={{position: 'absolute', right: 62, top: h / 2 - 0.57 * faceSize * 1.4 + 22, opacity: fxOpacity}}>
				<RacerFace color={color} mood={moodOf(sp.plan, s, i, tm)} t={ts} seed={seed} size={faceSize} speed={Math.min(1, rs.flowSpeed / 2.6)} />
			</div>
			{pop ? (
				<div style={{position: 'absolute', left: 16, bottom: 12, width: LANES.w - faceSize * 1.4 - 62 - 70, display: 'flex', justifyContent: 'flex-start', opacity: fxOpacity}}>
					<PopCard e={{...pop, t: 0}} t={ts - pop.t} name={r.racers[i].name} color={color} scale={Math.min(1.1, h / 300)} maxWidth={LANES.w - faceSize * 1.4 - 62 - 70} />
				</div>
			) : ot && ts >= sp.raceStart ? (
				<div style={{position: 'absolute', left: 16, bottom: 16, opacity: fxOpacity}}>
					<OvertakeChip t={ts} left={ot.realLeft} color={color} scale={Math.min(1.1, h / 260)} />
				</div>
			) : null}
			<div style={{position: 'absolute', left: 16, top: 16, maxWidth: LANES.w - 140, opacity: textOpacity, background: BACKING, borderRadius: 12, padding: '10px 18px 12px', boxShadow: '0 0 26px 8px rgba(4,6,12,0.45)'}}>
				<AuditText kind="lane-name" color={color} style={{...caps(big ? 38 : 32, color), display: 'flex', alignItems: 'center', gap: 12, whiteSpace: 'nowrap'}}>
					<span style={{display: 'inline-block', width: 16, height: 16, borderRadius: 8, background: color}} />
					{r.racers[i].name}
				</AuditText>
				{intro > 0.01 ? (
					<AuditText kind="lane-law" color={HX.ivory} style={{fontFamily: JFONTS.serif, fontStyle: 'italic', fontSize: big ? 34 : 30, color: HX.ivory, textShadow: SHADOW, marginTop: 4, opacity: intro, lineHeight: 1.2}}>
						{r.racers[i].lawText}
					</AuditText>
				) : (
					<AuditText kind="lane-value" color="#ffffff" style={{...mono(big ? 66 : 54), marginTop: 2}}>
						{d.value}
						<span style={{...caps(big ? 28 : 24, HX.goldLight), marginLeft: 12}}>{d.unit.toUpperCase()}</span>
					</AuditText>
				)}
			</div>
			{ts >= sp.raceStart ? (
				<div style={{position: 'absolute', right: 16, top: 16, opacity: textOpacity, background: isLeader ? color : BACKING, borderRadius: 10, padding: '4px 14px'}}>
					<AuditText kind="lane-rank" color={isLeader ? '#0b0e18' : color} style={{...mono(40, isLeader ? '#0b0e18' : color, 600), textShadow: 'none'}}>
						{`#${rs.rank}`}
					</AuditText>
				</div>
			) : null}
		</div>
	);
};

/** Race clock and a progress bar to the finish, one marker per racer. */
const ClockBar: React.FC<{sb: RaceStoryboard; s: RaceState; ts: number; sp: RaceShortPlan; opacity: number}> = ({sb, s, ts, sp, opacity}) => {
	const r = sb.race;
	const n = r.checkpoints.length + 1;
	const x0 = 48;
	const x1 = SHORT.W - 48;
	const barY = CLOCK_Y + 96;
	const started = ts >= sp.raceStart;
	return (
		<div style={{position: 'absolute', left: 0, top: 0, width: SHORT.W, height: SHORT.H, opacity}}>
			<div style={{position: 'absolute', left: x0, top: CLOCK_Y, display: 'flex', alignItems: 'baseline', gap: 22}}>
				<AuditText kind="clock-label" color={HX.goldLight} style={caps(28, HX.goldLight)}>
					{started ? 'Race clock' : 'Get ready'}
				</AuditText>
				<AuditText kind="clock" color="#ffffff" style={mono(58)}>
					{started ? formatDuration(s.T) : `${Math.min(3, Math.max(1, Math.ceil(sp.raceStart - ts)))}…`}
				</AuditText>
			</div>
			<svg width={SHORT.W} height={80} style={{position: 'absolute', left: 0, top: barY - 40}}>
				<line x1={x0} y1={40} x2={x1} y2={40} stroke="rgba(244,239,228,0.35)" strokeWidth={6} strokeLinecap="round" />
				{Array.from({length: n}, (_, k) => (
					<circle key={k} cx={x0 + ((k + 1) / n) * (x1 - x0)} cy={40} r={k === n - 1 ? 14 : 6} fill={k === n - 1 ? HX.gold : HX.ink} stroke={k === n - 1 ? HX.gold : 'rgba(244,239,228,0.6)'} strokeWidth={3} />
				))}
				{s.racers.map((rs, i) => {
					const x = x0 + (Math.min(n, rs.ladder) / n) * (x1 - x0);
					const dy = (i - (s.racers.length - 1) / 2) * 14;
					return <circle key={i} cx={x} cy={40 + dy} r={11} fill={RACER_COLORS[i]} stroke={HX.ink} strokeWidth={3} />;
				})}
			</svg>
		</div>
	);
};

const CenterBanner: React.FC<{t: number; dur: number; title: string; line: string; color: string}> = ({t, dur, title, line, color}) => {
	if (t < 0 || t > dur) return null;
	const o = ramp(t, 0, 0.15, EASE.out) * (1 - ramp(t, dur - 0.35, dur, EASE.in));
	const sc = 1.2 - 0.2 * ramp(t, 0, 0.25, EASE.out);
	return (
		<div style={{position: 'absolute', left: LANES.x, top: LANES.y, width: LANES.w, height: LANES.h, display: 'flex', alignItems: 'center', justifyContent: 'center', opacity: o, background: `rgba(4,6,12,${(0.5 * o).toFixed(3)})`, borderRadius: 18}}>
			<div style={{transform: `scale(${sc.toFixed(4)})`, border: `7px solid ${color}`, borderRadius: 16, padding: '22px 34px', background: 'rgba(6,8,14,0.94)', textAlign: 'center', boxShadow: `0 0 60px ${color}77`, maxWidth: 900}}>
				{title ? (
					<AuditText kind="banner-title" color={color} style={{...caps(34, color), letterSpacing: '0.28em'}}>
						{title}
					</AuditText>
				) : null}
				{line ? (
					<AuditText kind="banner-line" color="#ffffff" style={{fontFamily: JFONTS.brand, fontWeight: 700, fontSize: 70, color: '#ffffff', marginTop: 10, letterSpacing: '0.04em', lineHeight: 1.05, textWrap: 'balance'}}>
						{line}
					</AuditText>
				) : null}
			</div>
		</div>
	);
};

const FinishCard: React.FC<{t: number; dur: number; sb: RaceStoryboard; sp: RaceShortPlan}> = ({t, dur, sb, sp}) => {
	const plan = sp.plan;
	const s = plan.state(plan.raceEnd + 0.01);
	const o = ramp(t, 0, 0.35, EASE.out) * (1 - ramp(t, dur - 0.4, dur, EASE.in));
	const flash = Math.exp(-((t / 0.15) ** 2));
	const order = s.racers.map((rs, i) => ({i, x: rs.x})).sort((a, b) => b.x - a.x);
	const w = plan.winner;
	return (
		<AbsoluteFill style={{opacity: o, background: 'radial-gradient(ellipse at 50% 40%, rgba(22,32,58,0.97) 0%, rgba(7,10,18,0.98) 72%)', alignItems: 'center', paddingTop: 420}}>
			<AuditText kind="pf-title" color={HX.goldLight} style={{...caps(36, HX.goldLight), letterSpacing: '0.34em'}}>
				Photo finish
			</AuditText>
			<AuditText kind="pf-winner" color={RACER_COLORS[w]} style={{fontFamily: JFONTS.brand, fontWeight: 700, fontSize: 112, color: RACER_COLORS[w], marginTop: 20, textAlign: 'center', lineHeight: 1, maxWidth: 960, textShadow: SHADOW}}>
				{sb.race.racers[w].name}
			</AuditText>
			<AuditText kind="pf-wins" color="#ffffff" style={{fontFamily: JFONTS.brand, fontWeight: 700, fontSize: 112, color: '#ffffff', lineHeight: 1, marginTop: 8, textShadow: SHADOW}}>
				WINS
			</AuditText>
			<AuditText kind="pf-time" color={HX.ivory} style={{fontFamily: JFONTS.serif, fontStyle: 'italic', fontSize: 46, color: HX.ivory, marginTop: 22, textAlign: 'center', maxWidth: 940, lineHeight: 1.2, textShadow: SHADOW}}>
				{`reached ${sb.race.finish.name} in ${formatDuration(plan.Tf)}`}
			</AuditText>
			<div style={{marginTop: 60, display: 'flex', flexDirection: 'column', gap: 30, width: 920}}>
				{order.slice(1).map((o2, k) => {
					const d = formatDistance(s.racers[o2.i].x);
					const pct = (100 * s.racers[o2.i].x) / plan.finishX;
					return (
						<div key={o2.i} style={{opacity: ramp(t, 0.8 + k * 0.45, 1.2 + k * 0.45, EASE.out)}}>
							<AuditText kind="pf-name" color={RACER_COLORS[o2.i]} style={{...caps(40, RACER_COLORS[o2.i]), whiteSpace: 'nowrap'}}>
								{`#${k + 2}  ${sb.race.racers[o2.i].name}`}
							</AuditText>
							<AuditText kind="pf-dist" color="#ffffff" style={{...mono(40), marginTop: 6}}>
								{`${d.value} ${d.unit} · ${pct < 1 ? pct.toPrecision(2) : Math.round(pct)}% of the way`}
							</AuditText>
						</div>
					);
				})}
			</div>
			{flash > 0.01 ? <AbsoluteFill style={{background: '#ffffff', opacity: flash * 0.7}} /> : null}
		</AbsoluteFill>
	);
};

const EndCardShort: React.FC<{t: number; variant: ShortVariant; episode?: number}> = ({t, variant, episode}) => {
	const o = ramp(t, 0, 0.4, EASE.out);
	const tease = variant === 'tease';
	return (
		<AbsoluteFill style={{opacity: o, background: `radial-gradient(ellipse at 50% 42%, #18223f 0%, ${HX.ink} 75%)`, alignItems: 'center', paddingTop: 420}}>
			<AuditText kind="end-q" color={tease ? HX.goldLight : '#ffffff'} style={{fontFamily: tease ? JFONTS.brand : JFONTS.serif, fontStyle: tease ? 'normal' : 'italic', fontWeight: tease ? 700 : 400, fontSize: tease ? 150 : 92, color: tease ? HX.goldLight : '#ffffff', textAlign: 'center', lineHeight: 1.05, maxWidth: 960, textShadow: SHADOW}}>
				{tease ? 'WHO WINS?' : 'Did you pick right?'}
			</AuditText>
			<AuditText kind="end-line" color={HX.ivory} style={{fontFamily: JFONTS.serif, fontStyle: 'italic', fontSize: 48, color: HX.ivory, textAlign: 'center', maxWidth: 900, lineHeight: 1.25, marginTop: 36, opacity: ramp(t, 0.5, 1.0, EASE.out), textShadow: SHADOW}}>
				{tease ? 'The finish is in the full race on the channel.' : variant === 'solo' ? (episode ? `Daily Race #${episode + 1} is tomorrow. Follow so you don’t miss it.` : 'A new impossible race every day. Follow for tomorrow’s.') : 'The full race, with Reality Checks and The Big Picture, is on the channel.'}
			</AuditText>
			<div style={{marginTop: 70, opacity: ramp(t, 0.9, 1.5, EASE.out), display: 'flex', flexDirection: 'column', alignItems: 'center'}}>
				<LogoMark size={210} progress={ramp(t, 0.6, 1.8, EASE.inOut)} orbitAngle={-0.6 + t * 0.5} />
				<div style={{marginTop: 22}}>
					<Wordmark size={60} progress={ramp(t, 1.0, 1.9, EASE.out)} />
				</div>
				<AuditText kind="end-handle" color={HX.goldLight} style={{...mono(40, HX.goldLight), marginTop: 18}}>
					@OutrunPhysics
				</AuditText>
			</div>
		</AbsoluteFill>
	);
};

export const RaceShort: React.FC<RaceShortProps> = ({storyboard, variant, episode, audioSrc, hideText, audit}) => {
	const frame = useCurrentFrame();
	const {fps} = useVideoConfig();
	const r = storyboard.race;
	const sp = useMemo(() => planRaceShort(storyboard, variant), [storyboard, variant]);
	const look = useMemo<VideoLook>(() => ({palette: makePalette(storyboard.meta.palette), fonts: FONT_SETS['bebas-inter'], seed: storyboard.meta.seed, hideText, audit}), [storyboard, hideText, audit]);
	const ts = frame / fps;
	const n = r.racers.length;
	const laneH = (LANES.h - LANES.gap * (n - 1)) / n;
	const question = `Who reaches ${r.finish.name} first?`;
	const qSize = Math.round(Math.min(104, Math.max(64, 2300 / Math.max(14, question.length))));
	const inHook = ts < sp.hookSec;
	const inFinish = variant !== 'tease' && ts >= sp.finishStart;
	const inOutro = ts >= sp.outroStart;
	const finishAmt = variant !== 'tease' ? ramp(ts, sp.finishStart, sp.finishStart + 0.35, EASE.out) : ramp(ts, sp.outroStart, sp.outroStart + 0.4, EASE.out);
	const loopAmt = ramp(ts, sp.totalSec - SHORT.loopSec, sp.totalSec - 1 / fps, EASE.inOut);

	/** The race view at view time vt (the live race, or the frozen hook moment). */
	const raceView = (vt: number, frozen: boolean) => {
		const s = sp.state(vt);
		const intro = vt < sp.hookSec ? 0 : 1 - ramp(vt, sp.raceStart - 0.3, sp.raceStart + 0.4, EASE.inOut);
		const lead = sp.leads.find((l) => vt >= l.t && vt < l.t + SHORT.leadBannerSec);
		const go = vt >= sp.raceStart && vt < sp.raceStart + 0.9;
		const bannerAmt = lead ? Math.min(1, (vt - lead.t) / 0.15, (lead.t + SHORT.leadBannerSec - vt) / 0.35) : go ? Math.min(1, (vt - sp.raceStart) / 0.1, (sp.raceStart + 0.9 - vt) / 0.3) : 0;
		const cap = frozen ? undefined : sp.captions.find((c) => vt >= c.start && vt < c.end);
		const pl = frozen ? undefined : sp.leads.find((l) => vt >= l.t - 0.05 && vt < l.t + 0.8);
		const pu = pl ? vt - pl.t : 0;
		const pa = pl ? Math.max(0, 1 - pu / 0.8) : 0;
		const pk = pl ? {scale: 1 + 0.06 * pa, dx: Math.sin(pu * 70) * 10 * pa, dy: Math.cos(pu * 57) * 8 * pa, flash: Math.exp(-((pu / 0.12) ** 2)), racer: pl.racer} : {scale: 1, dx: 0, dy: 0, flash: 0, racer: 0};
		const toast = frozen ? undefined : sp.toasts.find((c) => vt >= c.start && vt < c.end);
		return (
			<>
				<div style={{position: 'absolute', left: 48, top: 150, display: 'flex', alignItems: 'center', gap: 14}}>
					<LogoMark size={52} />
					<AuditText kind="brand" color={HX.goldLight} style={caps(26, HX.goldLight)}>
						{episode ? `Outrun Physics · Daily Race #${episode}` : 'Outrun Physics · Race'}
					</AuditText>
				</div>
				<AuditText kind="question" color="#ffffff" style={{position: 'absolute', left: 48, top: 214, width: 984, fontFamily: JFONTS.brand, fontWeight: 700, fontSize: qSize, lineHeight: 1.0, color: '#ffffff', letterSpacing: '0.02em', textShadow: SHADOW}}>
					{question.toUpperCase()}
				</AuditText>
				<div style={{position: 'absolute', inset: 0, transform: `translate(${pk.dx.toFixed(2)}px, ${pk.dy.toFixed(2)}px) scale(${pk.scale.toFixed(4)})`, transformOrigin: `${SHORT.W / 2}px ${LANES.y + LANES.h / 2}px`}}>
				{r.racers.map((_, i) => (
					<ShortLane key={i} sb={storyboard} sp={sp} s={s} i={i} y={LANES.y + i * (laneH + LANES.gap)} h={laneH} ts={frozen ? vt : ts} glow={lead && lead.racer === i ? 1 - (vt - lead.t) / SHORT.leadBannerSec : 0} textOpacity={1 - 0.9 * bannerAmt} intro={intro} fxOpacity={(1 - 0.9 * bannerAmt) * (1 - intro)} />
				))}
				</div>
				{pk.flash > 0.01 ? <div style={{position: 'absolute', left: LANES.x, top: LANES.y, width: LANES.w, height: LANES.h, borderRadius: 18, background: RACER_COLORS[pk.racer], opacity: 0.45 * pk.flash}} /> : null}
				<ClockBar sb={storyboard} s={s} ts={vt} sp={sp} opacity={1} />
				{!frozen && vt >= sp.hookSec && vt < sp.raceStart ? (
					<div style={{position: 'absolute', left: 48, top: CAPTION_Y, width: 984, display: 'flex', justifyContent: 'flex-start'}}>
						<AuditText kind="caption-bet" color={HX.ink} style={{...caps(36, HX.ink), background: HX.gold, borderRadius: 10, padding: '10px 20px', textShadow: 'none', opacity: ramp(vt, sp.hookSec + 0.3, sp.hookSec + 0.7, EASE.out)}}>
							Pick one. Comment your bet.
						</AuditText>
					</div>
				) : null}
				{cap ? (
					<div style={{position: 'absolute', left: 48, top: CAPTION_Y, width: 984, opacity: Math.min(1, (vt - cap.start) / 0.25, (cap.end - vt) / 0.25)}}>
						<AuditText kind="caption" color="#ffffff" style={{fontFamily: JFONTS.serif, fontStyle: 'italic', fontSize: 44, lineHeight: 1.18, color: '#ffffff', background: BACKING, borderRadius: 12, padding: '10px 18px', textShadow: SHADOW, display: 'inline-block'}}>
							{cap.text}
						</AuditText>
					</div>
				) : null}
				{toast && !cap ? (
					<div style={{position: 'absolute', left: 48, top: CAPTION_Y, width: 984, opacity: Math.min(1, (vt - toast.start) / 0.2, (toast.end - vt) / 0.25)}}>
						<AuditText kind="caption-pass" color={RACER_COLORS[toast.racer]} style={{...caps(38, RACER_COLORS[toast.racer]), background: BACKING, borderRadius: 10, padding: '10px 18px', display: 'inline-block', lineHeight: 1.2}}>
							{`${r.racers[toast.racer].name} passes ${toast.name}`}
						</AuditText>
					</div>
				) : null}
				{go ? <CenterBanner t={vt - sp.raceStart} dur={0.9} title="" line="GO!" color={HX.gold} /> : null}
				{lead ? <CenterBanner t={vt - lead.t} dur={SHORT.leadBannerSec} title="Lead change" line={`${r.racers[lead.racer].name} TAKES THE LEAD`} color={RACER_COLORS[lead.racer]} /> : null}
			</>
		);
	};

	// Hook: hold the frozen lead-change moment, then a quick rewind to the start line
	const rewind = inHook ? ramp(ts, sp.hookSec - 0.55, sp.hookSec, EASE.in) : 0;
	const flash = Math.exp(-(((ts - sp.hookSec) / 0.09) ** 2));

	return (
		<LookContext.Provider value={look}>
			<AbsoluteFill style={{background: '#000', overflow: 'hidden'}}>
				<Background />
				{finishAmt < 0.999 ? <AbsoluteFill style={{opacity: 1 - finishAmt, filter: rewind > 0.01 ? `saturate(${(1 - 0.7 * rewind).toFixed(3)}) blur(${(3 * rewind).toFixed(2)}px)` : undefined}}>{raceView(inHook ? sp.hookAt : ts, inHook)}</AbsoluteFill> : null}
				{inHook && ts > sp.hookSec - 0.75 ? (
					<div style={{position: 'absolute', left: 48, top: CAPTION_Y, width: 984, opacity: ramp(ts, sp.hookSec - 0.75, sp.hookSec - 0.6, EASE.out)}}>
						<AuditText kind="caption-rewind" color={HX.ink} style={{...caps(40, HX.ink), background: HX.goldLight, borderRadius: 10, padding: '10px 20px', textShadow: 'none', display: 'inline-block'}}>
							How did this happen? Rewind
						</AuditText>
					</div>
				) : null}
				{flash > 0.01 ? <AbsoluteFill style={{background: '#ffffff', opacity: flash * 0.55}} /> : null}
				{inFinish && !inOutro ? <FinishCard t={ts - sp.finishStart} dur={sp.outroStart - sp.finishStart} sb={storyboard} sp={sp} /> : null}
				{inOutro ? <EndCardShort t={ts - sp.outroStart} variant={variant} episode={episode} /> : null}
				{loopAmt > 0.001 ? <AbsoluteFill style={{opacity: loopAmt}}><Background />{raceView(sp.hookAt, true)}</AbsoluteFill> : null}
				<Frame />
				<Grain opacity={0.04} />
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
