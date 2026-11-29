import React from 'react';
import {AbsoluteFill} from 'remotion';
import type {SceneOf} from '../../storyboard/schema';
import type {TimedCaption} from '../../storyboard/timeline';
import {alpha, mix} from '../../storyboard/palette';
import {Backdrop} from '../core/Backdrop';
import {Layer} from '../core/Camera';
import {useLook, useSceneTime} from '../core/context';
import {EASE, ramp} from '../core/motion';
import {AuditText, Captions} from '../core/Text';
import {asNumber} from '../core/values';
import {formatForCaption} from '../../storyboard/format';

/** Size and amount comparisons: growing bars or circles with counting labels. */
export const ScaleCompare: React.FC<{scene: SceneOf<'scaleCompare'>; captions: TimedCaption[]}> = ({scene, captions}) => {
	const v = scene.visual;
	const {palette, fonts} = useLook();
	const {t, dur, seed, transIn} = useSceneTime();
	const vals = v.items.map((it, i) => asNumber(it.value, `${scene.id}.items[${i}]`));
	const max = Math.max(...vals.map((x) => Math.abs(x)), 1e-12);
	const min = Math.max(1e-12, Math.min(...vals.filter((x) => x > 0)));
	const norm = (x: number) => (v.logScale ? (Math.log10(Math.max(x, min / 10)) - Math.log10(min / 10)) / (Math.log10(max) - Math.log10(min / 10)) : x / max);
	const n = v.items.length;
	const s0 = transIn * 0.5 + 0.3;
	const exit = ramp(t, dur - 0.5, dur, EASE.in);
	const titleP = ramp(t, s0 - 0.2, s0 + 0.5, EASE.out);
	const areaW = 1500;
	const slot = areaW / n;
	// Title on top pushes captions to the bottom, so the bars sit a little higher
	const capsBottom = Boolean(v.title) && captions.length > 0;
	const baseY = capsBottom ? 750 : 820;
	const maxH = baseY - (v.title ? 330 : 230) - (captions.length && !v.title ? 90 : 0);

	return (
		<AbsoluteFill>
			<Backdrop kind="dust" intensity={0.3} seed={seed} />
			{v.title ? (
				<AuditText kind="compare-title" color={palette.text} style={{position: 'absolute', top: 130, left: 240, right: 240, textAlign: 'center', textWrap: 'balance', fontFamily: fonts.display, fontWeight: fonts.displayWeight, fontSize: 68, lineHeight: 1.05, color: palette.text, textTransform: 'uppercase', letterSpacing: '0.02em', opacity: titleP * (1 - exit), textShadow: '0 2px 14px rgba(0,0,0,0.7)'}}>
					{v.title}
				</AuditText>
			) : null}
			<Layer depth={0.6}>
				<svg width={1920} height={1080} style={{position: 'absolute', opacity: 1 - exit}}>
					<line x1={150} x2={1770} y1={baseY} y2={baseY} stroke={alpha(palette.text, 0.35)} strokeWidth={2} />
					{v.items.map((it, i) => {
						const g = ramp(t, s0 + i * 0.35, s0 + i * 0.35 + 1.4, EASE.out);
						const k = Math.max(0.004, norm(Math.abs(vals[i])));
						const cx = 210 + slot * i + slot / 2;
						const lit = v.highlight === i;
						const col = lit ? palette.accent : mix(palette.primary, palette.text, 0.15);
						if (v.shape === 'circles') {
							const r = Math.max(3, Math.sqrt(k) * Math.min(slot * 0.46, 260) * g);
							return (
								<g key={i}>
									<circle cx={cx} cy={baseY - r} r={r} fill={alpha(col, 0.85)} stroke={lit ? '#ffffff' : 'none'} strokeWidth={3} />
									{lit ? <circle cx={cx} cy={baseY - r} r={r + 12 + 4 * Math.sin(t * 3)} fill="none" stroke={alpha(palette.accent, 0.5)} strokeWidth={2} /> : null}
								</g>
							);
						}
						const h = Math.max(4, k * maxH * g);
						const w = Math.min(160, slot * 0.55);
						return (
							<g key={i}>
								<rect x={cx - w / 2} y={baseY - h} width={w} height={h} rx={6} fill={alpha(col, 0.9)} />
								<rect x={cx - w / 2} y={baseY - h} width={w} height={Math.min(h, 10)} rx={4} fill="#ffffff" opacity={0.35} />
								{lit ? <rect x={cx - w / 2 - 8} y={baseY - h - 8} width={w + 16} height={h + 8} rx={10} fill="none" stroke={alpha(palette.accent, 0.6 + 0.3 * Math.sin(t * 3))} strokeWidth={2} /> : null}
							</g>
						);
					})}
				</svg>
				{v.items.map((it, i) => {
					const g = ramp(t, s0 + i * 0.35, s0 + i * 0.35 + 1.4, EASE.out);
					const cx = 210 + slot * i + slot / 2;
					const k = Math.max(0.004, norm(Math.abs(vals[i])));
					const top = v.shape === 'circles' ? baseY - 2 * Math.max(3, Math.sqrt(k) * Math.min(slot * 0.46, 260) * g) : baseY - Math.max(4, k * maxH * g);
					return (
						<React.Fragment key={i}>
							<AuditText kind="compare-value" color={v.highlight === i ? palette.accent : palette.text} style={{position: 'absolute', left: cx - slot / 2, width: slot, top: top - 62, textAlign: 'center', fontFamily: fonts.display, fontWeight: fonts.displayWeight, fontSize: 48, color: v.highlight === i ? palette.accent : palette.text, opacity: g * (1 - exit), whiteSpace: 'nowrap'}}>
								{formatForCaption(vals[i] * g)}
								{it.unit ? <span style={{fontSize: 30, marginLeft: 6}}>{it.unit}</span> : null}
							</AuditText>
							<AuditText kind="compare-label" color={palette.textDim} style={{position: 'absolute', left: cx - slot / 2 + 6, width: slot - 12, top: baseY + 18, textAlign: 'center', fontFamily: fonts.body, fontWeight: 700, fontSize: 30, lineHeight: 1.15, color: palette.textDim, opacity: ramp(t, s0 + i * 0.35, s0 + i * 0.35 + 0.6, EASE.out) * (1 - exit)}}>
								{it.label}
							</AuditText>
						</React.Fragment>
					);
				})}
			</Layer>
			{v.logScale ? (
				<AuditText kind="compare-note" color={palette.textDim} style={{position: 'absolute', right: 150, top: baseY + 100, fontFamily: fonts.body, fontWeight: 500, fontSize: 22, color: palette.textDim, opacity: 0.7 * titleP}}>
					log scale
				</AuditText>
			) : null}
			<Captions captions={captions} zone={v.title ? 'bottom' : 'top'} />
		</AbsoluteFill>
	);
};
