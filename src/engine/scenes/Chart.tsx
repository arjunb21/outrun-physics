import React from 'react';
import {AbsoluteFill} from 'remotion';
import type {SceneOf} from '../../storyboard/schema';
import type {TimedCaption} from '../../storyboard/timeline';
import {alpha} from '../../storyboard/palette';
import {Backdrop} from '../core/Backdrop';
import {Layer} from '../core/Camera';
import {useLook, useSceneTime} from '../core/context';
import {EASE, ramp} from '../core/motion';
import {AuditText, Captions} from '../core/Text';
import {asNumber} from '../core/values';
import {formatForCaption} from '../../storyboard/format';

const L = 230;
const R = 1700;
const T = 230;

const niceMax = (v: number) => {
	if (v <= 0) return 1;
	const p = 10 ** Math.floor(Math.log10(v));
	return [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].map((m) => m * p).find((x) => x >= v * 1.05) ?? v * 1.1;
};

/** A line, area or bar chart that draws itself, with an optional danger line. */
export const Chart: React.FC<{scene: SceneOf<'chart'>; captions: TimedCaption[]}> = ({scene, captions}) => {
	const v = scene.visual;
	const {palette, fonts} = useLook();
	const {t, dur, seed, transIn} = useSceneTime();
	// Leave room for up to two caption lines under the x-axis labels
	const B = captions.length > 0 ? 730 : 800;
	const ys = v.points.map((pt, i) => asNumber(pt.y, `${scene.id}.points[${i}]`));
	const yMin = Math.min(0, ...ys);
	const yMax = niceMax(Math.max(...ys, v.danger ?? -Infinity));
	const X = (i: number) => L + (i / Math.max(1, v.points.length - 1)) * (R - L);
	const Y = (y: number) => B - ((y - yMin) / (yMax - yMin)) * (B - T);
	const s0 = transIn * 0.5 + 0.3;
	const draw = ramp(t, s0, Math.min(dur - 1.2, s0 + 3.2), EASE.inOut);
	const exit = ramp(t, dur - 0.5, dur, EASE.in);
	const n = v.points.length;
	const upto = draw * (n - 1);
	const pts: [number, number][] = [];
	for (let i = 0; i < n; i++) {
		if (i <= upto) pts.push([X(i), Y(ys[i])]);
		else {
			const f = upto - (i - 1);
			if (f > 0) pts.push([X(i - 1) + (X(i) - X(i - 1)) * f, Y(ys[i - 1]) + (Y(ys[i]) - Y(ys[i - 1])) * f]);
			break;
		}
	}
	const line = pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');
	const area = pts.length > 1 ? `${line} L${pts[pts.length - 1][0]},${B} L${pts[0][0]},${B} Z` : '';
	const last = pts[pts.length - 1];
	const gridYs = [0, 0.25, 0.5, 0.75, 1].map((k) => yMin + k * (yMax - yMin));
	const id = `ch-${scene.id}`;
	const appear = ramp(t, 0, 0.7, EASE.out) * (1 - exit);
	const labelEvery = n > 8 ? 2 : 1;

	return (
		<AbsoluteFill>
			<Backdrop kind="dust" intensity={0.25} seed={seed} />
			{v.title ? (
				<AuditText kind="chart-title" color={palette.text} style={{position: 'absolute', top: 120, left: L, right: 420, fontFamily: fonts.display, fontWeight: fonts.displayWeight, fontSize: 70, color: palette.text, textTransform: 'uppercase', opacity: appear}}>
					{v.title}
				</AuditText>
			) : null}
			<Layer depth={0.5}>
				<svg width={1920} height={1080} style={{position: 'absolute', opacity: appear}}>
					<defs>
						<linearGradient id={`${id}-a`} x1="0" y1="0" x2="0" y2="1">
							<stop offset="0" stopColor={palette.accent} stopOpacity={0.45} />
							<stop offset="1" stopColor={palette.accent} stopOpacity={0.02} />
						</linearGradient>
					</defs>
					{gridYs.map((gy, i) => (
						<line key={i} x1={L} x2={R} y1={Y(gy)} y2={Y(gy)} stroke={alpha(palette.text, i === 0 ? 0.4 : 0.1)} strokeWidth={i === 0 ? 2 : 1} />
					))}
					{v.danger !== undefined ? <line x1={L} x2={R} y1={Y(v.danger)} y2={Y(v.danger)} stroke={palette.danger} strokeWidth={3} strokeDasharray="16 12" opacity={ramp(t, s0 + 0.5, s0 + 1.2, EASE.out)} /> : null}
					{v.kind === 'bars'
						? v.points.map((_, i) => {
								const g = ramp(t, s0 + i * 0.12, s0 + i * 0.12 + 0.9, EASE.out);
								const w = Math.min(90, ((R - L) / n) * 0.6);
								const h = (B - Y(ys[i])) * g;
								return <rect key={i} x={X(i) - w / 2} y={B - h} width={w} height={h} rx={5} fill={i === n - 1 && v.highlightLast ? palette.accent : alpha(palette.text, 0.55)} />;
							})
						: (
							<>
								{v.kind === 'area' && area ? <path d={area} fill={`url(#${id}-a)`} /> : null}
								<path d={line} fill="none" stroke={palette.accent} strokeWidth={6} strokeLinejoin="round" strokeLinecap="round" />
								{pts.map((p, i) => (i < pts.length - 1 || draw >= 1 ? <circle key={i} cx={p[0]} cy={p[1]} r={6} fill={palette.bg0} stroke={palette.accent} strokeWidth={3} /> : null))}
								{last ? <circle cx={last[0]} cy={last[1]} r={14 + 6 * Math.sin(t * 4)} fill={alpha(palette.accent, 0.3)} /> : null}
							</>
						)}
				</svg>
				{gridYs.map((gy, i) => (
					<AuditText key={i} kind="chart-axis" color={palette.textDim} style={{position: 'absolute', right: 1920 - L + 18, top: Y(gy) - 16, fontFamily: fonts.body, fontWeight: 600, fontSize: 24, color: palette.textDim, opacity: appear, whiteSpace: 'nowrap'}}>
						{formatForCaption(gy)}
						{v.yUnit && i === 4 ? ` ${v.yUnit}` : ''}
					</AuditText>
				))}
				{v.points.map((pt, i) =>
					i % labelEvery === 0 || i === n - 1 ? (
						<AuditText key={'x' + i} kind="chart-x" color={palette.textDim} style={{position: 'absolute', left: X(i) - 90, width: 180, top: B + 16, textAlign: 'center', fontFamily: fonts.body, fontWeight: 700, fontSize: 24, color: palette.textDim, opacity: appear * ramp(t, s0 + (i / n) * 3, s0 + (i / n) * 3 + 0.4, EASE.out)}}>
							{pt.x}
						</AuditText>
					) : null,
				)}
				{v.highlightLast && draw >= 0.999 ? (
					<AuditText kind="chart-last" color={palette.accent} style={{position: 'absolute', left: Math.min(X(n - 1) - 340, 1340), width: 320, textAlign: 'right', top: Y(ys[n - 1]) - 74, fontFamily: fonts.display, fontWeight: fonts.displayWeight, fontSize: 56, color: palette.accent, opacity: ramp(t, s0 + 3.2, s0 + 3.8, EASE.out) * (1 - exit), whiteSpace: 'nowrap', textShadow: '0 2px 12px rgba(0,0,0,0.8)'}}>
						{formatForCaption(ys[n - 1])}
						{v.yUnit ? <span style={{fontSize: 30, marginLeft: 6}}>{v.yUnit}</span> : null}
					</AuditText>
				) : null}
				{v.danger !== undefined && v.dangerLabel ? (
					<AuditText kind="chart-danger" color={palette.danger} style={{position: 'absolute', left: L + 10, top: Y(v.danger) - 40, fontFamily: fonts.body, fontWeight: 800, fontSize: 24, letterSpacing: '0.1em', color: palette.danger, textTransform: 'uppercase', opacity: ramp(t, s0 + 0.6, s0 + 1.3, EASE.out) * (1 - exit)}}>
						{v.dangerLabel}
					</AuditText>
				) : null}
			</Layer>
			<Captions captions={captions} zone="bottom" />
		</AbsoluteFill>
	);
};
