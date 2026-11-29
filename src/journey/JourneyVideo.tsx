/**
 * The journey composition: hook (flash-forward) -> short sting -> one
 * continuous trip past every landmark -> outro -> end card.
 * Everything on screen is a pure function of the frame, computed from the
 * journey plan, so frames can be rendered in any order and in parallel.
 */
import React, {useMemo} from 'react';
import {AbsoluteFill, Sequence, staticFile, useCurrentFrame, useVideoConfig} from 'remotion';
import {Audio} from '@remotion/media';
import type {JourneyStoryboard, World} from './schema';
import {planOf, END_CARD_SEC, HOOK_SEC, STING_SEC} from './plan';
import {LookContext, SceneContext, type VideoLook} from '../engine/core/context';
import {makePalette} from '../storyboard/palette';
import {FONT_SETS} from '../engine/core/fonts';
import {Grain, Vignette} from '../engine/core/Overlay';
import {EASE, ramp, smoothNoise} from '../engine/core/motion';
import {EndCard, LogoMark, Wordmark, BRAND} from '../engine/brand/Brand';
import {TextAudit} from '../engine/audit/TextAudit';
import {WorldView, worldFamily} from './worlds';
import {approaching, LandmarkLayer} from './Landmarks';
import {AnswerReveal, BetCard, RealityCheck, rcAmount} from './Signature';
import {HouseGrade, LandmarkCard, Viewfinder} from './Identity';
import {LogPanel, PanelBackground, ReadoutPanel, RouteLadder, VIEW, Viewport} from './Panel';
import {BigPicture} from './BigPicture';
import {AuditText} from '../engine/core/Text';
import {JFONTS} from './fonts';
import {EarthBelow, Kite, earthBelowGeometry} from './Companion';
import {Newt} from './Character';
import {AskedByCard} from './AskedBy';
import {formatDistance} from './format';

export type JourneyProps = {
	storyboard: JourneyStoryboard;
	audioSrc: string | null;
	hideText: boolean;
	audit: boolean;
	fps: number;
	startYear: number;
};

type Span = {world: World; start: number; end: number};

const Sting: React.FC<{t: number; hideText: boolean}> = ({t, hideText}) => {
	const dur = STING_SEC;
	const draw = ramp(t, 0.05, 1.3, EASE.inOut);
	const word = ramp(t, 0.5, 1.5, EASE.out);
	const o = ramp(t, 0, 0.25, EASE.out) * (1 - ramp(t, dur - 0.45, dur, EASE.in));
	return (
		<AbsoluteFill style={{background: BRAND.ink, justifyContent: 'center', alignItems: 'center'}}>
			<div style={{opacity: o, display: 'flex', flexDirection: 'column', alignItems: 'center', transform: `scale(${(0.97 + 0.04 * (t / dur)).toFixed(4)})`}}>
				<LogoMark size={200} progress={draw} orbitAngle={-0.6 + t * 0.5} />
				<div data-audit="text" data-audit-kind="brand" data-audit-color={BRAND.ivory} style={{marginTop: 16, visibility: hideText ? 'hidden' : undefined}}>
					<Wordmark size={64} progress={word} />
				</div>
			</div>
		</AbsoluteFill>
	);
};

export const JourneyVideo: React.FC<JourneyProps> = ({storyboard, audioSrc, hideText, audit, startYear}) => {
	const frame = useCurrentFrame();
	const {fps} = useVideoConfig();
	const j = storyboard.journey;
	const plan = useMemo(() => planOf(storyboard), [storyboard]);
	const look = useMemo<VideoLook>(
		() => ({palette: makePalette(storyboard.meta.palette), fonts: FONT_SETS['bebas-inter'], seed: storyboard.meta.seed, hideText, audit}),
		[storyboard, hideText, audit],
	);
	const spans = useMemo(() => {
		const out: Span[] = [];
		j.landmarks.forEach((l, i) => {
			const start = i === 0 ? plan.storyStart : plan.passTimes[i - 1];
			const end = i === j.landmarks.length - 1 ? plan.endCardStart : plan.passTimes[i];
			const last = out[out.length - 1];
			if (last && last.world === l.world) last.end = end;
			else out.push({world: l.world, start, end});
		});
		return out;
	}, [j, plan]);

	const t = frame / fps;
	const s = plan.state(t);
	const tt = plan.journeyTime(t);
	const seed = `j${storyboard.meta.seed}`;
	const spanOf = (w: World) => spans.find((sp) => sp.world === w && tt >= sp.start - 0.01 && tt <= sp.end + 3) ?? spans.find((sp) => sp.world === w);
	const progressIn = (w: World) => {
		const sp = spanOf(w);
		return sp ? Math.min(1, Math.max(0, (tt - sp.start) / (sp.end - sp.start))) : 0.5;
	};

	// Camera shake: a little with speed, more when passing a dramatic landmark
	let shakeAmp = Math.min(1, s.flowSpeed / 3.5) * 2;
	j.landmarks.forEach((l, i) => {
		const dt = tt - plan.passTimes[i];
		if (Math.abs(dt) < 2) shakeAmp += (l.dramatic ? 12 : 4) * Math.exp(-(dt * dt) / 0.25);
	});
	const sx = smoothNoise(seed + 'shx', tt, 7) * shakeAmp;
	const sy = smoothNoise(seed + 'shy', tt, 7) * shakeAmp;
	const flash = j.landmarks.reduce((a, l, i) => (l.dramatic ? Math.max(a, Math.exp(-(((tt - plan.passTimes[i]) / 0.18) ** 2))) : a), 0);

	const common = {ground: s.ground, groundSpeed: s.groundSpeed, flow: s.flow, flowSpeed: s.flowSpeed, t: tt, seed, tint: look.palette.glow, kind: j.kind, pos: s.pos};
	const takeOff = worldFamily(s.prevWorld) === 'road' && worldFamily(s.world) !== 'road';
	const items = approaching(j.landmarks, plan.passTimes, tt, plan.spacing);
	const nextName = s.next !== null ? j.landmarks[s.next].name : null;

	// Reality Check: grey world, dimmed HUD, the stamp
	const rc = plan.realityChecks.find((r) => t >= r.start && t < r.end);
	const rcAmt = rc ? rcAmount(t, rc) : 0;
	const bet = j.bet;
	// The kite steps aside for text-heavy cards; its string ends on the Earth below when it is in view
	const answerAmt = bet && t >= plan.answerStart ? ramp(t, plan.answerStart, plan.answerStart + 0.6, EASE.out) : 0;
	const kiteOpacity = (1 - 0.85 * rcAmt) * (1 - 0.85 * answerAmt);
	const earthShown = j.kind === 'up' && ['orbit', 'space'].includes(worldFamily(s.world));
	const eg = earthBelowGeometry(s.pos);
	const earthAnchor: [number, number] | undefined = earthShown && eg.r < 700 ? [eg.cx, eg.cy - eg.r] : undefined;
	// Which way the second readout is moving (it can go down as well as up)
	const prevSec = j.secondary.mode === 'custom' && s.phase !== 'hook' ? plan.state(t - 0.8).secondary : null;
	const trend = s.secondary !== null && prevSec !== null && Math.abs(s.secondary) > 0 ? ((s.secondary - prevSec) / Math.abs(s.secondary) > 0.003 ? 1 : (s.secondary - prevSec) / Math.abs(s.secondary) < -0.003 ? -1 : 0) : 0;
	// Identity: progress gauge and the card for the landmark just passed
	const progress = (tt - plan.storyStart) / (plan.lastPass - plan.storyStart);
	const cardIdx = s.phase === 'story' || s.phase === 'outro' ? plan.passTimes.findIndex((p) => t >= p && t < p + 4.3) : -1;
	const cardBlocked = cardIdx >= 0 && plan.realityChecks.some((r) => r.start < plan.passTimes[cardIdx] + 4.3 && r.end > plan.passTimes[cardIdx]);
	const storyPhase = s.phase === 'story' || s.phase === 'outro' || s.phase === 'hook';
	const outroFade = s.phase === 'outro' ? ramp(t, plan.endCardStart - 2.5, plan.endCardStart, EASE.in) : 0;
	const hookFade = s.phase === 'hook' ? ramp(t, 0, 0.5, EASE.out) * (1 - ramp(t, HOOK_SEC - 0.35, HOOK_SEC, EASE.in)) : 1;
	const storyIn = s.phase === 'story' ? ramp(t, plan.storyStart, plan.storyStart + 0.8, EASE.out) : 1;
	const hudOpacity = (1 - 0.65 * rcAmt) * (s.phase === 'outro' && plan.hasBet ? 1 - ramp(t, plan.answerStart - 0.5, plan.answerStart + 0.4, EASE.inOut) : 1) * (s.phase === 'hook' ? hookFade : ramp(t, plan.storyStart + 0.4, plan.storyStart + 1.4, EASE.out) * (s.phase === 'outro' ? 1 - ramp(t, plan.lastPass + 14, plan.lastPass + 17, EASE.inOut) : 1));

	// THE BIG PICTURE: frozen at the moment it starts
	const tw = plan.twists.find((w) => t >= w.start && t < w.end);
	const twAmt = tw ? ramp(t, tw.start, tw.start + 0.6, EASE.out) * (1 - ramp(t, tw.end - 0.6, tw.end, EASE.in)) : 0;
	// Cold open full screen; when the story starts the window settles into the panel
	const full = s.phase === 'hook' ? 1 : 1 - ramp(t, plan.storyStart + 0.2, plan.storyStart + 1.6, EASE.inOut);
	const panelOpacity = (s.phase === 'hook' ? 0 : ramp(t, plan.storyStart + 0.9, plan.storyStart + 2.0, EASE.out)) * (1 - twAmt);
	const hookCaption = plan.captions.find((c) => c.kind === 'hook' && t >= c.start && t < c.end);

	return (
		<LookContext.Provider value={look}>
			<AbsoluteFill style={{background: '#000', overflow: 'hidden'}}>
				{storyPhase ? (
					<AbsoluteFill style={{opacity: storyIn * (1 - outroFade)}}>
						<PanelBackground />
						<div style={{opacity: hookFade}}>
							<Viewport full={full} filter={rcAmt > 0.001 ? `grayscale(${(0.9 * rcAmt).toFixed(3)}) brightness(${(1 - 0.4 * rcAmt).toFixed(3)})` : undefined}>
								<AbsoluteFill style={{transform: `translate(${sx.toFixed(2)}px, ${sy.toFixed(2)}px) scale(1.02)`}}>
									{s.worldMix < 1 ? <WorldView world={s.prevWorld} progress={1} lift={takeOff ? s.worldMix : 0} {...common} /> : null}
									<AbsoluteFill style={{opacity: s.worldMix}}>
										<WorldView world={s.world} progress={progressIn(s.world)} lift={0} {...common} />
									</AbsoluteFill>
									{j.kind === 'up' && ['orbit', 'space'].includes(worldFamily(s.world)) ? (
										<AbsoluteFill style={{opacity: worldFamily(s.prevWorld) === worldFamily(s.world) || ['orbit', 'space'].includes(worldFamily(s.prevWorld)) ? 1 : s.worldMix}}>
											<EarthBelow pos={s.pos} t={tt} seed={seed} />
										</AbsoluteFill>
									) : null}
									<LandmarkLayer items={items} world={s.world} t={tt} seed={seed} labels={false} kind={j.kind} />
									{j.companion === 'newt' ? (
										<AbsoluteFill style={{opacity: 1 - 0.3 * answerAmt}}>
											<Newt t={tt} seed={seed} mood={rcAmt > 0.05 ? 'scared' : j.landmarks.some((l, i) => l.dramatic && Math.abs(tt - plan.passTimes[i]) < 2.5) ? 'wow' : 'calm'} storm={Math.min(1, s.flowSpeed / 3.5)} />
										</AbsoluteFill>
									) : null}
									{j.companion === 'kite' ? (
										<AbsoluteFill style={{opacity: kiteOpacity}}>
											<Kite t={tt} seed={seed} storm={Math.min(1, s.flowSpeed / 3.5)} anchor={earthAnchor} />
										</AbsoluteFill>
									) : null}
								</AbsoluteFill>
								<HouseGrade />
								{flash > 0.01 ? <AbsoluteFill style={{background: '#ffffff', opacity: flash * 0.5}} /> : null}
								<Vignette strength={0.45} />
								<Viewfinder />
								{cardIdx >= 0 && !cardBlocked ? (
									<LandmarkCard
										t={t - plan.passTimes[cardIdx]}
										index={cardIdx + 1}
										name={j.landmarks[cardIdx].name}
										value={`${formatDistance(plan.values[cardIdx]).value} ${formatDistance(plan.values[cardIdx]).unit}`}
										dramatic={j.landmarks[cardIdx].dramatic}
									/>
								) : null}
							</Viewport>
							{hookCaption ? (
								<div style={{position: 'absolute', inset: 0, display: 'flex', alignItems: 'center', justifyContent: 'center'}}>
									<AuditText kind="caption" color="#ffffff" style={{fontFamily: JFONTS.serif, fontStyle: 'italic', fontSize: 80, color: '#fff', textAlign: 'center', maxWidth: 1100, textShadow: '0 2px 6px rgba(0,0,0,0.85), 0 0 30px rgba(0,0,0,0.65)', opacity: Math.min(1, (t - hookCaption.start) / 0.35, (hookCaption.end - t) / 0.35)}}>
										{hookCaption.text}
									</AuditText>
								</div>
							) : null}
						</div>
						<ReadoutPanel j={j} s={s} nextName={nextName} startYear={startYear} trend={trend} opacity={panelOpacity * hudOpacity} />
						<RouteLadder j={j} s={s} values={plan.values} opacity={s.phase === 'hook' ? 0 : panelOpacity * (1 - 0.6 * rcAmt)} />
						<LogPanel captions={plan.captions} t={t} watch={(x) => plan.journeyTime(x) - plan.storyStart} progress={progress} opacity={s.phase === 'hook' ? 0 : panelOpacity} />
						{storyboard.askedBy ? <AskedByCard t={t - plan.storyStart - 1.5} name={storyboard.askedBy.name} question={storyboard.askedBy.question} /> : null}
						{rc ? (
							<div style={{position: 'absolute', left: VIEW.x, top: VIEW.y, width: VIEW.w, height: VIEW.h, borderRadius: 18, overflow: 'hidden'}}>
								<RealityCheck t={t - rc.start} dur={rc.end - rc.start} text={rc.text} tag={rc.tag} seed={`${seed}rc${rc.landmark}`} />
							</div>
						) : null}
						{tw && twAmt > 0.001 ? <BigPicture t={t - tw.start} dur={tw.end - tw.start} kind={j.kind} pos={plan.state(tw.start).pos} text={tw.text} index={tw.index} /> : null}
						{bet && t >= plan.answerStart && t < plan.endCardStart ? <AnswerReveal t={t - plan.answerStart} dur={plan.endCardStart - plan.answerStart} question={bet.question} options={bet.options} answer={bet.answer} /> : null}
					</AbsoluteFill>
				) : null}
				{s.phase === 'bet' && bet ? <BetCard t={t - HOOK_SEC} dur={plan.stingStart - HOOK_SEC} question={bet.question} options={bet.options} /> : null}
				{s.phase === 'sting' ? <Sting t={t - plan.stingStart} hideText={hideText} /> : null}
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
