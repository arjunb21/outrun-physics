/**
 * Automatic layout audit, active only when the composition gets audit=true.
 * After each frame is laid out it measures every visible text node and
 * prints one "HYPO_AUDIT" JSON line to the browser console, which the QA
 * step collects through Remotion's onBrowserLog.
 */
import {useEffect} from 'react';
import {continueRender, delayRender, useCurrentFrame} from 'remotion';

const effectiveOpacity = (el: Element | null) => {
	let o = 1;
	let cur: Element | null = el;
	while (cur && cur instanceof HTMLElement) {
		const cs = getComputedStyle(cur);
		o *= parseFloat(cs.opacity || '1');
		if (cs.visibility === 'hidden' || cs.display === 'none') return 0;
		cur = cur.parentElement;
	}
	return o;
};

export const TextAudit: React.FC = () => {
	const frame = useCurrentFrame();
	useEffect(() => {
		const handle = delayRender(`text audit ${frame}`);
		let done = false;
		let raf2 = 0;
		const raf1 = requestAnimationFrame(() => {
			raf2 = requestAnimationFrame(() => {
				const nodes = Array.from(document.querySelectorAll('[data-audit="text"]')) as HTMLElement[];
				const texts = nodes
					.map((el) => {
						const r = el.getBoundingClientRect();
						const cs = getComputedStyle(el);
						return {
							kind: el.dataset.auditKind ?? 'text',
							color: el.dataset.auditColor ?? cs.color,
							text: (el.textContent ?? '').slice(0, 80),
							x: r.x,
							y: r.y,
							w: r.width,
							h: r.height,
							fontSize: parseFloat(cs.fontSize),
							opacity: effectiveOpacity(el),
							overflowX: el.scrollWidth > el.clientWidth + 2,
							overflowY: el.scrollHeight > el.clientHeight + 2 && cs.overflow !== 'visible',
						};
					})
					.filter((x) => x.w > 0 && x.h > 0 && x.text.trim().length > 0);
				console.log('HYPO_AUDIT ' + JSON.stringify({frame, w: window.innerWidth, h: window.innerHeight, texts}));
				done = true;
				continueRender(handle);
			});
		});
		return () => {
			cancelAnimationFrame(raf1);
			cancelAnimationFrame(raf2);
			if (!done) continueRender(handle);
		};
	}, [frame]);
	return null;
};
