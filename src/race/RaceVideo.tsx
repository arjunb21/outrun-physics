/**
 * The RACE video: a race broadcast in the channel's instrument-panel style.
 *  - one wide LANE per racer (its own world, its own distance), stacked;
 *  - the RACE LADDER (right): every checkpoint, a coloured marker per racer,
 *    the real race clock and who leads;
 *  - LEAD CHANGE banners, Reality Checks, Big Pictures with every racer,
 *    a photo finish, the bet's answer, the field log.
 */
import React, {useMemo} from 'react';
import {AbsoluteFill, Sequence, staticFile, useCurrentFrame, useVideoConfig} from 'remotion';
import {Audio} from '@remotion/media';
import type {RaceStoryboard} from './schema';
import {planRace, type RacePlan, type RaceState} from './plan';
import {END_CARD_SEC, HOOK_SEC} from '../journey/plan';
import {LookContext, SceneContext, type VideoLook} from '../engine/core/context';
import {makePalette} from '../storyboard/palette';
import {FONT_SETS} from '../engine/core/fonts';
import {Grain} from '../engine/core/Overlay';
import {EASE, ramp} from '../engine/core/motion';
import {EndCard, LogoMark, Wordmark, BRAND} from '../engine/brand/Brand';
import {TextAudit} from '../engine/audit/TextAudit';
import {AuditText} from '../engine/core/Text';
import {WorldView, worldFamily} from '../journey/worlds';
import {approaching, LandmarkLayer} from '../journey/Landmarks';
import {EarthBelow} from '../journey/Companion';
import {HouseGrade} from '../journey/Identity';
import {LogPanel, PanelBackground} from '../journey/Panel';
import {AnswerReveal, BetCard, RealityCheck, rcAmount} from '../journey/Signature';
import {BigPicture} from '../journey/BigPicture';
import {formatDistance, formatDuration} from '../journey/format';
import {HX, JFONTS} from '../journey/fonts';
import type {Landmark} from '../journey/schema';
import {RacerFace, moodOf} from './fx/RacerFace';
import {GapMeter, OvertakeChip, POP_SEC, PopCard, SpaceMood, TargetBody, nextOvertake, punch} from './fx/Fx';
import {popEvents, type PopEvent} from './fx/compare';

export type RaceProps = {storyboard: RaceStoryboard; audioSrc: string | null; hideText: boolean; audit: boolean; fps: number; startYear: number};

export const RACER_COLORS = ['#e9c46a', '#5fd0e0', '#ff8a6b'];
const SHADOW = '0 1px 3px rgba(0,0,0,0.85), 0 0 18px rgba(0,0,0,0.6)';
const LANES = {x: 64, y: 64, w: 1248, h: 702, gap: 12};
const PX = 1368;
const PW = 1856 - PX;

const smallCaps = (size: number, color: string = HX.ivory): React.CSSProperties => ({fontFamily: JFONTS.brand, fontWeight: 700, fontSize: size, letterSpacing: '0.16em', color, whiteSpace: 'nowrap', textShadow: SHADOW});
const mono = (size: number, color = '#ffffff', weight = 300): React.CSSProperties => ({fontFamily: JFONTS.mono, fontWeight: weight, fontSize: size, color, whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums', letterSpacing: '-0.02em'});

const Sting: React.FC<{t: number}> = ({t}) => {
	const o = ramp(t, 0, 0.25, EASE.out) * (1 - ramp(t, 2.05, 2.5, EASE.in));
	return (
		<AbsoluteFill style={{background: BRAND.ink, justifyContent: 'center', alignItems: 'center'}}>
			<div style={{opacity: o, display: 'flex', flexDirection: 'column', alignItems: 'center'}}>
				<LogoMark size={200} progress={ramp(t, 0.05, 1.3, EASE.inOut)} orbitAngle={-0.6 + t * 0.5} />
				<div style={{marginTop: 16}}>
					<Wordmark size={64} progress={ramp(t, 0.5, 1.5, EASE.out)} />
				</div>
			</div>
		</AbsoluteFill>
	);
};

/** One racer's lane: a horizontal slice of its own world, with its tag and distance. */
const Lane: React.FC<{sb: RaceStoryboard; plan: RacePlan; s: RaceState; i: number; y: number; h: number; tt: number; leaderGlow: number; textOpacity: number; pops: PopEvent[]; fxOpacity: number}> = ({sb, plan, s, i, y, h, tt, leaderGlow, textOpacity, pops, fxOpacity}) => {
	const r = sb.race;
	const rs = s.racers[i];
	const color = RACER_COLORS[i];
	const scale = LANES.w / 1920;
	const worldH = 1080 * scale;
	const offset = -(worldH - h) / 2;
	const seed = `r${sb.meta.seed}-${i}`;
	const common = {ground: rs.ground, groundSpeed: rs.groundSpeed, flow: rs.flow, flowSpeed: rs.flowSpeed, t: tt, seed, tint: '#e9c46a', kind: r.kind, pos: rs.x};
	const cpTimes = plan.crossT[i].map((x) => (Number.isFinite(x) ? x : 1e9));
	const items = approaching(r.checkpoints as unknown as Landmark[], cpTimes, tt, plan.raceSec / Math.max(4, r.checkpoints.length + 1));
	const d = formatDistance(rs.x);
	const isLeader = s.leader === i;
	const pop = pops.find((e) => tt >= e.t && tt < e.t + POP_SEC);
	const ot = nextOvertake(plan, i, tt);
	// The rule line shows at the start only; after that the lane belongs to the race
	const lawAmt = 1 - ramp(tt, plan.storyStart + 7, plan.storyStart + 8, EASE.inOut);
	const faceSize = h * 0.46;
	// Pop-ups start right after the name/number box, however wide the number gets
	const popLeft = Math.max(380, 14 + 32 + 26 + Math.max(r.racers[i].name.length * 26 * 0.72 + 90, d.value.length * 54 * 0.62 + d.unit.length * 22 * 0.8 + 10) + 24);
	const popW = LANES.w - 56 - faceSize * 1.4 - 44 - popLeft;
	return (
		<div style={{position: 'absolute', left: LANES.x, top: y, width: LANES.w, height: h, borderRadius: 14, overflow: 'hidden', boxShadow: `0 0 0 2px ${color}${isLeader ? 'ff' : '88'}, 0 0 ${(30 * leaderGlow).toFixed(1)}px ${color}`, background: '#000'}}>
			<div style={{position: 'absolute', left: 0, top: offset, width: 1920, height: 1080, transform: `scale(${scale})`, transformOrigin: '0 0'}}>
				{rs.worldMix < 1 ? <WorldView world={rs.prevWorld} progress={1} lift={worldFamily(rs.prevWorld) === 'road' && worldFamily(rs.world) !== 'road' ? rs.worldMix : 0} {...common} /> : null}
				<AbsoluteFill style={{opacity: rs.worldMix}}>
					<WorldView world={rs.world} progress={0.5} lift={0} {...common} />
				</AbsoluteFill>
				{r.kind === 'up' && ['orbit', 'space'].includes(worldFamily(rs.world)) ? <EarthBelow pos={rs.x} t={tt} seed={seed} /> : null}
				<LandmarkLayer items={items} world={rs.world} t={tt} seed={seed} labels={false} kind={r.kind} />
				<HouseGrade />
			</div>
			{['road', 'air'].includes(worldFamily(rs.world)) ? <div style={{position: 'absolute', inset: 0, background: 'linear-gradient(180deg, rgba(4,6,12,0.42) 0%, rgba(4,6,12,0.12) 45%, rgba(4,6,12,0.22) 100%)'}} /> : null}
			{['orbit', 'space'].includes(worldFamily(rs.world)) ? <SpaceMood x={rs.x} finishX={plan.finishX} finishName={r.finish.name} flow={rs.flow} w={LANES.w} h={h} seed={seed} /> : null}
			{['orbit', 'space'].includes(worldFamily(rs.world)) ? <TargetBody finishName={r.finish.name} finishX={plan.finishX} x={rs.x} w={LANES.w} h={h} t={tt} /> : null}
			<div style={{position: 'absolute', right: 56, top: h / 2 - 0.57 * faceSize * 1.4 + 6, opacity: fxOpacity}}>
				<RacerFace color={color} mood={moodOf(plan, s, i, tt)} t={tt} seed={seed} size={faceSize} speed={Math.min(1, rs.flowSpeed / 3.5)} />
			</div>
			{pop ? (
				<div style={{position: 'absolute', left: popLeft, width: popW, top: 0, height: h, display: 'flex', alignItems: 'center', justifyContent: 'center', opacity: fxOpacity}}>
					<PopCard e={pop} t={tt} name={r.racers[i].name} color={color} scale={Math.min(1, h / 250)} maxWidth={popW} />
				</div>
			) : ot ? (
				<div style={{position: 'absolute', left: popLeft + 20, top: 12, opacity: fxOpacity}}>
					<OvertakeChip t={tt} left={ot.realLeft} color={color} scale={Math.min(1, h / 250)} />
				</div>
			) : null}
			<div style={{position: 'absolute', left: 14, top: Math.max(8, h / 2 - 66), opacity: textOpacity, background: 'rgba(4,6,12,0.78)', borderRadius: 10, padding: '8px 16px 10px', boxShadow: '0 0 24px 8px rgba(4,6,12,0.45)'}}>
				<AuditText kind="lane-name" color={color} style={{...smallCaps(26, color), display: 'flex', alignItems: 'center', gap: 12}}>
					<span style={{display: 'inline-block', width: 14, height: 14, borderRadius: 7, background: color}} />
					{r.racers[i].name}
					{isLeader ? <span style={{...smallCaps(18, '#0b0e18'), background: color, padding: '2px 8px', borderRadius: 4, textShadow: 'none'}}>LEADS</span> : null}
				</AuditText>
				<AuditText kind="lane-value" color="#ffffff" style={{...mono(54), marginTop: 4, textShadow: SHADOW}}>
					{d.value}
					<span style={{...smallCaps(22, HX.goldLight), marginLeft: 10}}>{d.unit.toUpperCase()}</span>
				</AuditText>
				{lawAmt > 0.01 ? (
					<AuditText kind="lane-law" color={HX.ivory} style={{fontFamily: JFONTS.serif, fontStyle: 'italic', fontSize: 22, color: 'rgba(244,239,228,0.85)', textShadow: SHADOW, marginTop: 2, opacity: lawAmt}}>
						{r.racers[i].lawText}
					</AuditText>
				) : null}
			</div>
			<div style={{position: 'absolute', right: 14, top: 10, ...smallCaps(30, color), fontFamily: JFONTS.mono, fontWeight: 500, opacity: textOpacity, background: 'rgba(4,6,12,0.78)', borderRadius: 8, padding: '2px 10px'}}>{`#${rs.rank}`}</div>
		</div>
	);
};

/** The race ladder: checkpoints bottom to top, the finish at the top, a marker per racer. */
const RaceLadder: React.FC<{sb: RaceStoryboard; s: RaceState; opacity: number}> = ({sb, s, opacity}) => {
	const r = sb.race;
	const n = r.checkpoints.length + 1;
	const top = 300;
	const bottom = 1000;
	const lineX = PX + 26;
	const yOf = (k: number) => bottom - (k / n) * (bottom - top);
	const T = formatDuration(s.T);
	return (
		<div style={{position: 'absolute', inset: 0, opacity}}>
			<div style={{position: 'absolute', left: PX, top: 60, width: PW}}>
				<AuditText kind="race-clock-label" color={HX.ivory} style={smallCaps(22)}>
					Race clock
				</AuditText>
				<div style={{height: 2, width: PW, margin: '10px 0', background: `linear-gradient(90deg, ${HX.gold}, rgba(233,196,106,0))`}} />
				<AuditText kind="race-clock" color="#ffffff" style={mono(52)}>
					{T}
				</AuditText>
				<AuditText kind="race-leader-label" color={HX.ivory} style={{...smallCaps(19), marginTop: 18}}>
					◆ In the lead
				</AuditText>
				<AuditText kind="race-leader" color={RACER_COLORS[s.leader]} style={{...smallCaps(Math.min(30, Math.floor(PW / Math.max(8, r.racers[s.leader].name.length * 0.82))), RACER_COLORS[s.leader]), marginTop: 6}}>
					{r.racers[s.leader].name}
				</AuditText>
			</div>
			<svg width={1920} height={1080} style={{position: 'absolute', inset: 0}}>
				<line x1={lineX} y1={yOf(0)} x2={lineX} y2={yOf(n)} stroke="rgba(244,239,228,0.3)" strokeWidth={3} />
				{Array.from({length: n + 1}, (_, k) => (
					<circle key={k} cx={lineX} cy={yOf(k)} r={k === n ? 10 : 6} fill={k === n ? HX.gold : HX.ink} stroke={k === n ? HX.gold : 'rgba(244,239,228,0.55)'} strokeWidth={2} />
				))}
				{s.racers.map((rs, i) => {
					const y = yOf(Math.min(n, rs.ladder));
					const x = lineX - 16 - i * 0;
					return (
						<g key={i} transform={`translate(${x + (i - (s.racers.length - 1) / 2) * 0}, ${y})`}>
							<polygon points={`${-12 - i * 14},-9 ${-i * 14},0 ${-12 - i * 14},9`} fill={RACER_COLORS[i]} />
						</g>
					);
				})}
			</svg>
			{r.checkpoints.map((c, k) => (
				<AuditText key={k} kind="race-cp" color={HX.ivory} style={{...smallCaps(Math.max(15, Math.min(21, Math.floor(430 / Math.max(8, c.name.length * 0.72))))), position: 'absolute', left: lineX + 20, top: yOf(k + 1) - 12, width: PW - 50, whiteSpace: 'normal', lineHeight: 1.1, opacity: 0.85, letterSpacing: '0.06em'}}>
					{c.name.toUpperCase()}
				</AuditText>
			))}
			<AuditText kind="race-cp" color={HX.goldLight} style={{...smallCaps(21, HX.goldLight), position: 'absolute', left: lineX + 22, top: yOf(n) - 13, width: PW - 50, whiteSpace: 'normal', lineHeight: 1.3}}>
				{`FINISH · ${r.finish.name.toUpperCase()} · ${formatDistance(typeof r.finish.value === 'number' ? r.finish.value : 0).value} ${formatDistance(typeof r.finish.value === 'number' ? r.finish.value : 0).unit.toUpperCase()}`}
			</AuditText>
		</div>
	);
};

const LeadBanner: React.FC<{t: number; name: string; color: string}> = ({t, name, color}) => {
	const dur = 3.2;
	if (t < 0 || t > dur) return null;
	const o = ramp(t, 0, 0.2, EASE.out) * (1 - ramp(t, dur - 0.5, dur, EASE.in));
	const s = 1.25 - 0.25 * ramp(t, 0, 0.3, EASE.out);
	return (
		<div style={{position: 'absolute', left: LANES.x, top: LANES.y, width: LANES.w, height: LANES.h, display: 'flex', alignItems: 'center', justifyContent: 'center', opacity: o, background: `rgba(4,6,12,${(0.45 * o).toFixed(3)})`}}>
			<div style={{transform: `scale(${s.toFixed(4)})`, border: `6px solid ${color}`, borderRadius: 12, padding: '18px 30px', background: 'rgba(6,8,14,0.92)', textAlign: 'center', boxShadow: `0 0 50px ${color}66`}}>
				<AuditText kind="lead-title" color={color} style={{...smallCaps(30, color), letterSpacing: '0.3em'}}>
					Lead change
				</AuditText>
				<AuditText kind="lead-name" color="#ffffff" style={{fontFamily: JFONTS.brand, fontWeight: 700, fontSize: 64, color: '#ffffff', marginTop: 10, letterSpacing: '0.04em', maxWidth: 1080, textWrap: 'balance', lineHeight: 1.05}}>
					{`${name} TAKES THE LEAD`}
				</AuditText>
			</div>
		</div>
	);
};

const PhotoFinish: React.FC<{t: number; dur: number; sb: RaceStoryboard; s: RaceState; plan: RacePlan}> = ({t, dur, sb, s, plan}) => {
	const o = ramp(t, 0, 0.4, EASE.out) * (1 - ramp(t, dur - 0.5, dur, EASE.in));
	const flash = Math.exp(-((t / 0.15) ** 2));
	const order = s.racers.map((rs, i) => ({i, x: rs.x})).sort((a, b) => b.x - a.x);
	return (
		<AbsoluteFill style={{opacity: o, background: 'radial-gradient(ellipse at 50% 40%, rgba(22,32,58,0.96) 0%, rgba(7,10,18,0.97) 70%)', justifyContent: 'center', alignItems: 'center'}}>
			<AuditText kind="pf-title" color={HX.goldLight} style={{...smallCaps(30, HX.goldLight), letterSpacing: '0.34em'}}>
				Photo finish
			</AuditText>
			<AuditText kind="pf-winner" color="#ffffff" style={{fontFamily: JFONTS.brand, fontWeight: 700, fontSize: 92, color: '#ffffff', marginTop: 14}}>
				{`${sb.race.racers[plan.winner].name} WINS`}
			</AuditText>
			<AuditText kind="pf-time" color={HX.ivory} style={{...mono(30, HX.ivory, 400), marginTop: 8}}>
				{`reached ${sb.race.finish.name} in ${formatDuration(plan.Tf)}`}
			</AuditText>
			<div style={{marginTop: 46, display: 'flex', flexDirection: 'column', gap: 18}}>
				{order.map((o2, k) => {
					const d = formatDistance(s.racers[o2.i].x);
					const pct = (100 * s.racers[o2.i].x) / plan.finishX;
					return (
						<div key={o2.i} style={{display: 'flex', alignItems: 'baseline', gap: 26, opacity: ramp(t, 0.6 + k * 0.4, 1.0 + k * 0.4, EASE.out)}}>
							<AuditText kind="pf-rank" color={RACER_COLORS[o2.i]} style={{...mono(40, RACER_COLORS[o2.i], 500), width: 70}}>
								{`#${k + 1}`}
							</AuditText>
							<AuditText kind="pf-name" color={RACER_COLORS[o2.i]} style={{...smallCaps(34, RACER_COLORS[o2.i]), width: 520}}>
								{sb.race.racers[o2.i].name}
							</AuditText>
							<AuditText kind="pf-dist" color="#ffffff" style={mono(36)}>
								{k === 0 ? 'FINISHED' : `${d.value} ${d.unit} · ${pct < 1 ? pct.toPrecision(2) : Math.round(pct)}% of the way`}
							</AuditText>
						</div>
					);
				})}
			</div>
			{flash > 0.01 ? <AbsoluteFill style={{background: '#ffffff', opacity: flash * 0.7}} /> : null}
		</AbsoluteFill>
	);
};

export const RaceVideo: React.FC<RaceProps> = ({storyboard, audioSrc, hideText, audit}) => {
	const frame = useCurrentFrame();
	const {fps} = useVideoConfig();
	const r = storyboard.race;
	const plan = useMemo(() => planRace(storyboard), [storyboard]);
	const pops = useMemo(() => {
		const busy = (a: number, b: number) => plan.leadEvents.some((e) => a < e.t + 3.4 && b > e.t - 0.3) || plan.realityChecks.some((w) => a < w.end + 0.3 && b > w.start - 0.3) || plan.twists.some((w) => a < w.end + 0.3 && b > w.start - 0.3);
		return popEvents(storyboard, plan, {from: plan.storyStart + 1.5, to: plan.raceEnd - 1, gap: 3.0, busy, dur: POP_SEC});
	}, [storyboard, plan]);
	const look = useMemo<VideoLook>(() => ({palette: makePalette(storyboard.meta.palette), fonts: FONT_SETS['bebas-inter'], seed: storyboard.meta.seed, hideText, audit}), [storyboard, hideText, audit]);
	const t = frame / fps;
	const s = plan.state(t);
	const tt = plan.storyTime(t);
	const n = r.racers.length;
	const laneH = (LANES.h - LANES.gap * (n - 1)) / n;
	const rc = plan.realityChecks.find((w) => t >= w.start && t < w.end);
	const rcAmt = rc ? rcAmount(t, rc) : 0;
	const tw = plan.twists.find((w) => t >= w.start && t < w.end);
	const lead = plan.leadEvents.find((e) => t >= e.t && t < e.t + 3.2);
	const story = s.phase === 'hook' || s.phase === 'story' || s.phase === 'outro';
	const hookFade = s.phase === 'hook' ? ramp(t, 0, 0.5, EASE.out) * (1 - ramp(t, HOOK_SEC - 0.35, HOOK_SEC, EASE.in)) : 1;
	const panelIn = s.phase === 'hook' ? 1 : ramp(t, plan.storyStart, plan.storyStart + 1.2, EASE.out);
	const outroFade = s.phase === 'outro' ? ramp(t, plan.endCardStart - 2.5, plan.endCardStart, EASE.in) : 0;
	const bet = {question: `Who reaches ${r.finish.name} first?`, options: r.racers.map((x) => x.name), answer: plan.winner};
	const hookCaption = plan.captions.find((c) => c.kind === 'hook' && t >= c.start && t < c.end);
	const twistState = tw ? plan.state(tw.start) : null;
	// Full-screen cards hide the panel underneath (so nothing shows through)
	const twAmt = tw ? Math.min(1, (t - tw.start) / 0.6, (tw.end - t) / 0.6) : 0;
	const pfAmt = s.phase === 'outro' ? Math.min(1, (t - plan.raceEnd) / 0.4) : 0;
	const under = 1 - Math.max(twAmt, pfAmt);
	const leadAmt = lead && s.phase === 'story' ? Math.min(1, (t - lead.t) / 0.2, (lead.t + 3.2 - t) / 0.5) : 0;
	const cam = s.phase === 'story' ? punch(plan, t) : {scale: 1, dx: 0, dy: 0, flash: 0, racer: -1};
	const filter = rcAmt > 0.001 ? `grayscale(${(0.9 * rcAmt).toFixed(3)}) brightness(${(1 - 0.4 * rcAmt).toFixed(3)})` : undefined;

	return (
		<LookContext.Provider value={look}>
			<AbsoluteFill style={{background: '#000', overflow: 'hidden'}}>
				{story ? (
					<AbsoluteFill style={{opacity: hookFade * panelIn * (1 - outroFade)}}>
						<PanelBackground />
						<AbsoluteFill style={{filter, opacity: under, transform: `translate(${cam.dx.toFixed(2)}px, ${cam.dy.toFixed(2)}px) scale(${cam.scale.toFixed(4)})`, transformOrigin: `${LANES.x + LANES.w / 2}px ${LANES.y + LANES.h / 2}px`}}>
							{r.racers.map((_, i) => (
								<Lane key={i} sb={storyboard} plan={plan} s={s} i={i} y={LANES.y + i * (laneH + LANES.gap)} h={laneH} tt={tt} leaderGlow={lead && lead.racer === i ? 1 - (t - lead.t) / 3.2 : 0} textOpacity={(1 - 0.85 * leadAmt) * (1 - rcAmt) * (s.phase === 'hook' ? 0.15 : 1)} pops={pops.filter((e) => e.racer === i)} fxOpacity={(1 - 0.9 * leadAmt) * (1 - rcAmt) * (s.phase === 'hook' ? 0.25 : 1)} />
							))}
						</AbsoluteFill>
						{cam.flash > 0.01 && cam.racer >= 0 ? <div style={{position: 'absolute', left: LANES.x, top: LANES.y, width: LANES.w, height: LANES.h, borderRadius: 14, background: RACER_COLORS[cam.racer], opacity: 0.45 * cam.flash}} /> : null}
						{s.phase === 'story' ? (
							<div style={{position: 'absolute', left: LANES.x + 520, top: 22}}>
								<GapMeter s={s} names={r.racers.map((x) => x.name)} colors={RACER_COLORS} width={LANES.w - 540} opacity={under * (1 - rcAmt)} />
							</div>
						) : null}
						<RaceLadder sb={storyboard} s={s} opacity={(1 - 0.6 * rcAmt) * under} />
						<LogPanel captions={plan.captions} t={t} watch={(x) => plan.realTime(plan.storyTime(x))} progress={(tt - plan.storyStart) / plan.raceSec} opacity={s.phase === 'hook' ? 0 : under} />
						{hookCaption ? (
							<div style={{position: 'absolute', left: LANES.x, top: LANES.y, width: LANES.w, height: LANES.h, display: 'flex', alignItems: 'center', justifyContent: 'center', background: 'rgba(4,6,12,0.35)'}}>
								<AuditText kind="caption" color="#ffffff" style={{fontFamily: JFONTS.serif, fontStyle: 'italic', fontSize: 72, color: '#fff', textAlign: 'center', maxWidth: 1100, textWrap: 'balance', textShadow: SHADOW, background: 'rgba(4,6,12,0.78)', borderRadius: 18, padding: '18px 40px', opacity: Math.min(1, (t - hookCaption.start) / 0.35, (hookCaption.end - t) / 0.35)}}>
									{hookCaption.text}
								</AuditText>
							</div>
						) : null}
						{lead && s.phase === 'story' ? <LeadBanner t={t - lead.t} name={r.racers[lead.racer!].name} color={RACER_COLORS[lead.racer!]} /> : null}
						{rc ? (
							<div style={{position: 'absolute', left: LANES.x, top: LANES.y, width: LANES.w, height: LANES.h, borderRadius: 14, overflow: 'hidden'}}>
								<RealityCheck t={t - rc.start} dur={rc.end - rc.start} text={rc.text} tag={rc.tag} seed={`race-rc-${rc.start}`} />
							</div>
						) : null}
						{tw && twistState ? (
							<BigPicture t={t - tw.start} dur={tw.end - tw.start} kind={r.kind} pos={Math.max(...twistState.racers.map((x) => x.x))} text={tw.text} index={tw.index} markers={twistState.racers.map((x, i) => ({pos: x.x, color: RACER_COLORS[i], label: r.racers[i].name}))} />
						) : null}
						{s.phase === 'outro' && t < plan.answerStart ? <PhotoFinish t={t - plan.raceEnd} dur={plan.answerStart - plan.raceEnd} sb={storyboard} s={s} plan={plan} /> : null}
						{t >= plan.answerStart && t < plan.endCardStart ? <AnswerReveal t={t - plan.answerStart} dur={plan.endCardStart - plan.answerStart} question={bet.question} options={bet.options} answer={bet.answer} /> : null}
					</AbsoluteFill>
				) : null}
				{s.phase === 'bet' ? <BetCard t={t - HOOK_SEC} dur={plan.stingStart - HOOK_SEC} question={bet.question} options={r.racers.map((x) => x.name)} subs={r.racers.map((x) => x.lawText)} /> : null}
				{s.phase === 'sting' ? <Sting t={t - plan.stingStart} /> : null}
				<Sequence from={Math.round(plan.endCardStart * fps)} durationInFrames={Math.round(END_CARD_SEC * fps)} name="end card">
					<SceneContext.Provider value={{dur: END_CARD_SEC, transIn: 0, seed: 'end', intensity: 0.5}}>
						<EndCard title={storyboard.meta.title} />
					</SceneContext.Provider>
				</Sequence>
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
