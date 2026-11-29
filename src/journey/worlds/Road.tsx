/**
 * Road worlds seen first-person: street, highway, countryside, desert,
 * coast. A real perspective projection of a ground plane, with low-poly
 * flat-shaded objects placed procedurally along the road. The camera moves
 * at your actual speed (capped so it stays readable); at high speed the
 * world streaks and the camera can lift off.
 */
import React from 'react';
import {mix} from '../../storyboard/palette';
import {rand, smoothNoise} from '../../engine/core/motion';

const W = 1920;
const H = 1080;

type Variant = 'street' | 'highway' | 'countryside' | 'desert' | 'coast';

type Look = {
	skyTop: string;
	skyHorizon: string;
	sun: string;
	ground: string;
	groundFar: string;
	road: string;
	roadW: number;
	lanes: number;
	sidewalk: string | null;
	hills: string;
};

const LOOKS: Record<Variant, Look> = {
	street: {skyTop: '#3d4f86', skyHorizon: '#f2b27c', sun: '#ffe2b0', ground: '#6f9a5a', groundFar: '#b8b38a', road: '#3b3d45', roadW: 8, lanes: 2, sidewalk: '#b9b4ab', hills: '#7a7f92'},
	highway: {skyTop: '#3e6fb2', skyHorizon: '#d6e3ee', sun: '#fff6dc', ground: '#86a35c', groundFar: '#c6cfb4', road: '#43454c', roadW: 20, lanes: 4, sidewalk: null, hills: '#8a99ae'},
	countryside: {skyTop: '#4a3f7e', skyHorizon: '#f6a36f', sun: '#ffd9a0', ground: '#8a9a4c', groundFar: '#d3a982', road: '#45434a', roadW: 7, lanes: 2, sidewalk: null, hills: '#8b6f88'},
	desert: {skyTop: '#3a78c4', skyHorizon: '#f1dcb8', sun: '#fffbe8', ground: '#d8b77e', groundFar: '#ecd8b0', road: '#4a4440', roadW: 7, lanes: 2, sidewalk: null, hills: '#c99a6a'},
	coast: {skyTop: '#4f86c6', skyHorizon: '#f4d6be', sun: '#fff2d6', ground: '#c7b48a', groundFar: '#e8dcc4', road: '#45474e', roadW: 8, lanes: 2, sidewalk: '#cfc6b4', hills: '#7f9ab8'},
};

type P3 = [number, number, number];

export const Road: React.FC<{
	variant: Variant;
	ground: number;
	speed: number;
	t: number;
	lift: number;
	seed: string;
	tint: string;
	/** Camera height in metres (up journeys); overrides the take-off lift */
	height?: number;
}> = ({variant, ground, speed, t, lift, seed, tint, height}) => {
	const L = LOOKS[variant];
	const skyTop = mix(L.skyTop, tint, 0.12);
	const skyHorizon = mix(L.skyHorizon, tint, 0.08);
	// Camera: rises with lift (take-off), widens slightly with speed
	const camH = height !== undefined ? Math.max(1.5, height) : 1.5 + lift * lift * 900;
	const liftEq = height !== undefined ? Math.min(1, Math.sqrt(Math.max(0, camH - 1.5) / 900)) : lift;
	const shake = Math.min(1, speed / 200);
	const horizonY = 545 + smoothNoise(seed + 'hy', t, 1.6) * 3 * shake + liftEq * 120;
	const f = 1150 - Math.min(250, speed * 0.9);
	const camX = smoothNoise(seed + 'cx', t, 0.3) * 0.3 + smoothNoise(seed + 'sx', t, 5) * 0.04 * shake;
	const zNear = 1.2;
	const zFar = 700 + liftEq * 4000;
	const proj = ([x, y, z]: P3): [number, number] => [W / 2 + (f * (x - camX)) / z, horizonY + (f * (camH - y)) / z];
	const fog = (z: number) => Math.min(0.85, Math.pow(z / zFar, 0.8));
	const shade = (c: string, z: number) => mix(c, skyHorizon, fog(z));
	const poly = (pts: P3[], fill: string, key: string | number, opacity = 1) => {
		const s = pts.map((p) => proj(p).map((v) => v.toFixed(1)).join(',')).join(' ');
		return <polygon key={key} points={s} fill={fill} opacity={opacity} />;
	};

	const items: {z: number; el: React.ReactNode}[] = [];
	const push = (z: number, el: React.ReactNode) => items.push({z, el});

	// ---- procedural roadside objects, one "slot" every few metres ----
	const slot = variant === 'highway' ? 22 : variant === 'street' ? 9 : 14;
	const first = Math.floor(ground / slot);
	const last = Math.floor((ground + zFar) / slot);
	for (let s = first; s <= last; s++) {
		const z = s * slot - ground;
		if (z < zNear || z > zFar) continue;
		for (const side of [-1, 1]) {
			const k = `${seed}${variant}${s}${side}`;
			const r = rand(k);
			const edge = L.roadW / 2;
			if (variant === 'street') {
				if (r < 0.62) push(z, tree(proj, [side * (edge + 3 + rand(k + 'x') * 2), 0, z], 5 + rand(k + 'h') * 3, shade, k));
				if (s % 3 === 0) push(z + 6, house(proj, side * (edge + 9 + rand(k + 'hx') * 3), z + 2, 9 + rand(k + 'w') * 4, 4.5 + rand(k + 'hh') * 2.5, side, shade, k, poly));
				if (s % 4 === 1) push(z, pole(proj, side * (edge + 1.2), z, shade, k));
				if (r > 0.93) push(z, car(proj, side * (edge - 1.3), z, shade, k, poly));
			} else if (variant === 'highway') {
				push(z, pole(proj, side * (edge + 2), z, shade, k, 10));
				if (r < 0.3) push(z, tree(proj, [side * (edge + 14 + rand(k + 'x') * 30), 0, z], 7 + rand(k + 'h') * 4, shade, k));
				if (s % 18 === 0 && side === 1) push(z, highwaySign(proj, edge + 3, z, shade, k));
			} else if (variant === 'countryside') {
				if (r < 0.35) push(z, tree(proj, [side * (edge + 6 + rand(k + 'x') * 40), 0, z], 6 + rand(k + 'h') * 5, shade, k));
				if (r > 0.9) push(z + 10, house(proj, side * (edge + 25 + rand(k + 'hx') * 30), z, 10, 6, side, shade, k, poly));
				push(z, fencePost(proj, side * (edge + 2.5), z, shade));
			} else if (variant === 'desert') {
				if (r < 0.22) push(z, cactus(proj, side * (edge + 4 + rand(k + 'x') * 25), z, 2.5 + rand(k + 'h') * 3, shade, k));
				if (r > 0.86) push(z, rock(proj, side * (edge + 3 + rand(k + 'x') * 20), z, 1 + rand(k + 'r') * 2, shade, k, poly));
			} else {
				if (side === 1 && r < 0.55) push(z, palm(proj, edge + 4 + rand(k + 'x') * 5, z, 7 + rand(k + 'h') * 3, shade, k));
				if (s % 3 === 0) push(z, pole(proj, side * (edge + 1.2), z, shade, k));
			}
		}
	}
	// Traffic you overtake (moves forward slower than you)
	if (variant === 'highway' || variant === 'street') {
		const n = variant === 'highway' ? 7 : 2;
		for (let c = 0; c < n; c++) {
			const k = `${seed}car${c}`;
			const carSpeed = (variant === 'highway' ? 25 : 9) + rand(k + 'v') * 8;
			const loop = 900;
			const z = ((rand(k + 'z') * loop + carSpeed * t - ground) % loop + loop) % loop;
			if (z > zNear + 2 && z < zFar) {
				const lane = Math.floor(rand(k + 'l') * L.lanes);
				const x = -L.roadW / 2 + (L.roadW / L.lanes) * (lane + 0.5);
				push(z, car(proj, x, z, shade, k, poly));
			}
		}
	}
	items.sort((a, b) => b.z - a.z);

	// Lane dashes
	const dashes: React.ReactNode[] = [];
	for (let d = Math.floor(ground / 10); d < (ground + Math.min(zFar, 400)) / 10; d++) {
		const z0 = d * 10 - ground;
		if (z0 < zNear) continue;
		for (let ln = 1; ln < L.lanes; ln++) {
			const x = -L.roadW / 2 + (L.roadW / L.lanes) * ln;
			dashes.push(poly([[x - 0.08, 0, z0], [x + 0.08, 0, z0], [x + 0.08, 0, z0 + 3], [x - 0.08, 0, z0 + 3]], ln === L.lanes / 2 && variant !== 'highway' ? '#e8c44a' : '#e9e6dc', `d${d}-${ln}`, 1 - fog(z0)));
		}
	}

	// Distant hills (static: you drive straight towards them)
	const hills: string[] = [];
	for (let x = -100; x <= W + 100; x += 30) {
		const y = horizonY - 12 - (smoothNoise(seed + variant + 'hill', x * 0.003) * 0.5 + 0.5) * (variant === 'desert' ? 50 : 90);
		hills.push(`${x},${y.toFixed(1)}`);
	}
	const sunX = W / 2 + 120;
	const roadFar = 2000;
	const streak = Math.min(1, Math.max(0, (speed - 70) / 150));

	return (
		<svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{position: 'absolute', inset: 0}}>
			<defs>
				<linearGradient id={`${seed}sky`} x1="0" y1="0" x2="0" y2="1">
					<stop offset="0" stopColor={skyTop} />
					<stop offset={String(Math.min(0.95, horizonY / H))} stopColor={skyHorizon} />
					<stop offset="1" stopColor={skyHorizon} />
				</linearGradient>
				<linearGradient id={`${seed}gnd`} x1="0" y1="0" x2="0" y2="1">
					<stop offset="0" stopColor={mix(L.groundFar, skyHorizon, 0.35)} />
					<stop offset="0.25" stopColor={L.groundFar} />
					<stop offset="1" stopColor={L.ground} />
				</linearGradient>
				<radialGradient id={`${seed}sun`}>
					<stop offset="0" stopColor="#ffffff" stopOpacity={1} />
					<stop offset="0.2" stopColor={L.sun} stopOpacity={0.95} />
					<stop offset="1" stopColor={L.sun} stopOpacity={0} />
				</radialGradient>
			</defs>
			<rect width={W} height={H} fill={`url(#${seed}sky)`} />
			<circle cx={sunX} cy={horizonY - 30} r={260} fill={`url(#${seed}sun)`} />
			{/* soft low-poly clouds drifting */}
			{Array.from({length: 7}, (_, i) => {
				const cx = ((rand(seed + 'cl' + i) * 2400 + t * (4 + i)) % 2400) - 240;
				const cy = 120 + rand(seed + 'cy' + i) * (horizonY - 260);
				const s = 0.6 + rand(seed + 'cs' + i) * 0.8;
				return <path key={'c' + i} d={`M${cx},${cy} l${70 * s},-${28 * s} l${90 * s},${6 * s} l${60 * s},-${18 * s} l${80 * s},${30 * s} Z`} fill={mix('#ffffff', skyHorizon, 0.35)} opacity={0.55} />;
			})}
			<polygon points={`-100,${horizonY + 5} ${hills.join(' ')} ${W + 100},${horizonY + 5}`} fill={mix(L.hills, skyHorizon, 0.45)} />
			<rect x={0} y={horizonY} width={W} height={H - horizonY} fill={`url(#${seed}gnd)`} />
			{variant === 'coast' ? poly([[-3000, 0, 4], [-L.roadW / 2 - 8, 0, 4], [-L.roadW / 2 - 8, 0, roadFar], [-3000, 0, roadFar]], '#3f7fb0', 'sea') : null}
			{L.sidewalk
				? [-1, 1].map((side) => poly([[side * (L.roadW / 2), 0.02, zNear], [side * (L.roadW / 2 + 2.2), 0.02, zNear], [side * (L.roadW / 2 + 2.2), 0.02, roadFar], [side * (L.roadW / 2), 0.02, roadFar]], L.sidewalk!, 'sw' + side))
				: null}
			{poly([[-L.roadW / 2, 0.03, zNear], [L.roadW / 2, 0.03, zNear], [L.roadW / 2, 0.03, roadFar], [-L.roadW / 2, 0.03, roadFar]], L.road, 'road')}
			{dashes}
			{items.map((it, i) => (
				<g key={i}>{it.el}</g>
			))}
			{/* speed streaks from the vanishing point */}
			{streak > 0.01
				? Array.from({length: 46}, (_, i) => {
						const a = rand(seed + 'st' + i) * Math.PI * 2;
						const phase = (t * (2 + rand(seed + 'sp' + i) * 3) + rand(seed + 'so' + i)) % 1;
						const r0 = 120 + phase * 1100;
						const len = 80 + streak * 380;
						const x0 = W / 2 + Math.cos(a) * r0;
						const y0 = horizonY + Math.sin(a) * r0 * 0.7;
						return <line key={'s' + i} x1={x0} y1={y0} x2={x0 + Math.cos(a) * len} y2={y0 + Math.sin(a) * len * 0.7} stroke="#ffffff" strokeWidth={1.5} opacity={streak * 0.35 * (1 - phase)} />;
					})
				: null}
		</svg>
	);
};

type Proj = (p: P3) => [number, number];
type Shade = (c: string, z: number) => string;

const tree = (proj: Proj, [x, , z]: P3, h: number, shade: Shade, k: string) => {
	const [bx, by] = proj([x, 0, z]);
	const [, ty] = proj([x, h, z]);
	const scale = (by - ty) / h;
	const crownR = h * 0.32 * scale;
	const trunkW = Math.max(1, 0.35 * scale);
	const cy = ty + crownR * 0.9;
	const tone = rand(k + 'tone');
	const light = shade(tone > 0.5 ? '#5c8c46' : '#6e9a3e', z);
	const dark = shade(tone > 0.5 ? '#3f6a33' : '#4d7430', z);
	const pts = Array.from({length: 7}, (_, i) => {
		const a = (i / 7) * Math.PI * 2 - Math.PI / 2;
		const rr = crownR * (0.85 + rand(k + 'p' + i) * 0.25);
		return [bx + Math.cos(a) * rr, cy + Math.sin(a) * rr * 1.1];
	});
	const half = pts.filter((p) => p[0] >= bx - 0.5);
	return (
		<>
			<rect x={bx - trunkW / 2} y={cy} width={trunkW} height={by - cy} fill={shade('#6b4e35', z)} />
			<polygon points={pts.map((p) => p.join(',')).join(' ')} fill={light} />
			<polygon points={[[bx, cy - crownR * 1.1], ...half, [bx, cy + crownR * 1.1]].map((p) => p.join(',')).join(' ')} fill={dark} opacity={0.7} />
		</>
	);
};

const house = (proj: Proj, x: number, z: number, len: number, h: number, side: number, shade: Shade, k: string, poly: (p: P3[], f: string, key: string | number, o?: number) => React.ReactNode) => {
	const colors = ['#e7d7c1', '#d9c3a5', '#c9d5dd', '#e8c7b8', '#d6dcc5', '#f0e4cf'];
	const c = colors[Math.floor(rand(k + 'col') * colors.length)];
	const roof = ['#8a5a4a', '#5b6170', '#7a4b3a', '#6b5a50'][Math.floor(rand(k + 'roof') * 4)];
	const d = 7;
	const wallX = x;
	const backX = x + side * d;
	const els: React.ReactNode[] = [];
	// wall facing the road
	els.push(poly([[wallX, 0, z], [wallX, 0, z + len], [wallX, h, z + len], [wallX, h, z]], shade(c, z), 'w'));
	// front gable end (facing you)
	els.push(poly([[wallX, 0, z], [backX, 0, z], [backX, h, z], [(wallX + backX) / 2, h + 3, z], [wallX, h, z]], shade(mix(c, '#000000', 0.12), z), 'f'));
	// roof slope facing the road
	els.push(poly([[wallX - side * 0.4, h, z - 0.3], [wallX - side * 0.4, h, z + len + 0.3], [(wallX + backX) / 2, h + 3, z + len + 0.3], [(wallX + backX) / 2, h + 3, z - 0.3]], shade(roof, z), 'r'));
	// windows
	for (let i = 0; i < 3; i++) {
		const wz = z + 1.5 + i * (len - 3) / 2.2;
		if (wz + 1.2 > z + len) break;
		const lit = rand(k + 'win' + i) > 0.6;
		els.push(poly([[wallX - side * 0.02, 1.4, wz], [wallX - side * 0.02, 1.4, wz + 1.2], [wallX - side * 0.02, 2.6, wz + 1.2], [wallX - side * 0.02, 2.6, wz]], shade(lit ? '#ffd99a' : '#4b5866', z), 'win' + i));
	}
	return <>{els}</>;
};

const pole = (proj: Proj, x: number, z: number, shade: Shade, k: string, h = 8) => {
	const [bx, by] = proj([x, 0, z]);
	const [, ty] = proj([x, h, z]);
	const w = Math.max(1, (by - ty) / h * 0.18);
	const [lx] = proj([x - Math.sign(x) * 2.5, h, z]);
	return (
		<g key={k}>
			<rect x={bx - w / 2} y={ty} width={w} height={by - ty} fill={shade('#5a5f66', z)} />
			<line x1={bx} y1={ty} x2={lx} y2={ty} stroke={shade('#5a5f66', z)} strokeWidth={w} />
			<circle cx={lx} cy={ty + w} r={w * 1.2} fill={shade('#fff1c4', z)} />
		</g>
	);
};

const car = (proj: Proj, x: number, z: number, shade: Shade, k: string, poly: (p: P3[], f: string, key: string | number, o?: number) => React.ReactNode) => {
	const col = ['#c0392b', '#2c5d8f', '#e8e3d9', '#2f3338', '#d4a12a', '#4f7a4a'][Math.floor(rand(k + 'cc') * 6)];
	const w = 1.8;
	return (
		<>
			{poly([[x - w / 2, 0.2, z], [x + w / 2, 0.2, z], [x + w / 2, 1.1, z], [x - w / 2, 1.1, z]], shade(col, z), 'b')}
			{poly([[x - w / 2 + 0.25, 1.1, z + 0.6], [x + w / 2 - 0.25, 1.1, z + 0.6], [x + w / 2 - 0.35, 1.6, z + 1.4], [x - w / 2 + 0.35, 1.6, z + 1.4]], shade(mix(col, '#000000', 0.35), z), 'c')}
			{poly([[x - w / 2 + 0.15, 0.55, z - 0.01], [x - w / 2 + 0.5, 0.55, z - 0.01], [x - w / 2 + 0.5, 0.75, z - 0.01], [x - w / 2 + 0.15, 0.75, z - 0.01]], '#ff4a3a', 'l1')}
			{poly([[x + w / 2 - 0.5, 0.55, z - 0.01], [x + w / 2 - 0.15, 0.55, z - 0.01], [x + w / 2 - 0.15, 0.75, z - 0.01], [x + w / 2 - 0.5, 0.75, z - 0.01]], '#ff4a3a', 'l2')}
		</>
	);
};

const highwaySign = (proj: Proj, x: number, z: number, shade: Shade, k: string) => {
	const [x0, y0] = proj([x, 6.5, z]);
	const [x1, y1] = proj([x + 6, 4.2, z]);
	const [px, py] = proj([x + 0.3, 0, z]);
	return (
		<g key={k}>
			<line x1={px} y1={py} x2={px} y2={y1} stroke={shade('#6b7077', z)} strokeWidth={Math.max(1, (py - y0) / 40)} />
			<rect x={x0} y={y0} width={Math.max(2, x1 - x0)} height={Math.max(1, y1 - y0)} fill={shade('#1f6b3a', z)} stroke={shade('#ffffff', z)} strokeWidth={Math.max(0.5, (y1 - y0) / 20)} />
		</g>
	);
};

const fencePost = (proj: Proj, x: number, z: number, shade: Shade) => {
	const [bx, by] = proj([x, 0, z]);
	const [, ty] = proj([x, 1.2, z]);
	return <rect x={bx - Math.max(0.6, (by - ty) * 0.06)} y={ty} width={Math.max(1.2, (by - ty) * 0.12)} height={by - ty} fill={shade('#7a6248', z)} />;
};

const cactus = (proj: Proj, x: number, z: number, h: number, shade: Shade, k: string) => {
	const [bx, by] = proj([x, 0, z]);
	const [, ty] = proj([x, h, z]);
	const w = Math.max(1.5, (by - ty) * 0.16);
	const arm = (by - ty) * 0.35;
	const c = shade('#4f7d45', z);
	return (
		<g key={k}>
			<rect x={bx - w / 2} y={ty} width={w} height={by - ty} rx={w / 2} fill={c} />
			<rect x={bx - w / 2 - arm * 0.6} y={ty + arm} width={w * 0.8} height={arm * 0.9} rx={w / 3} fill={c} />
			<rect x={bx + w / 2 - w * 0.2} y={ty + arm * 0.6} width={w * 0.8} height={arm} rx={w / 3} fill={c} />
		</g>
	);
};

const rock = (proj: Proj, x: number, z: number, s: number, shade: Shade, k: string, poly: (p: P3[], f: string, key: string | number, o?: number) => React.ReactNode) => (
	<g key={k}>{poly([[x - s, 0, z], [x + s, 0, z], [x + s * 0.6, s * 0.9, z], [x - s * 0.3, s * 1.1, z]], shade('#a07850', z), 'rk')}</g>
);

const palm = (proj: Proj, x: number, z: number, h: number, shade: Shade, k: string) => {
	const [bx, by] = proj([x, 0, z]);
	const [tx, ty] = proj([x + 0.8, h, z]);
	const s = (by - ty) / h;
	const fronds = Array.from({length: 6}, (_, i) => {
		const a = -Math.PI / 2 + (i - 2.5) * 0.55;
		return <line key={i} x1={tx} y1={ty} x2={tx + Math.cos(a) * 3 * s} y2={ty + Math.sin(a) * 1.4 * s + 1.2 * s} stroke={shade('#3f7a3c', z)} strokeWidth={Math.max(1, 0.35 * s)} strokeLinecap="round" />;
	});
	return (
		<g key={k}>
			<line x1={bx} y1={by} x2={tx} y2={ty} stroke={shade('#8a6a48', z)} strokeWidth={Math.max(1, 0.3 * s)} />
			{fronds}
		</g>
	);
};

