/**
 * Small pure-JS image helpers (PNG via pngjs): read, downscale, tile into
 * contact sheets, and per-pixel statistics for the automatic QA checks.
 */
import fs from 'node:fs';
import {PNG} from 'pngjs';

export type Img = {width: number; height: number; data: Buffer};

export const readPng = (file: string): Img => {
	const p = PNG.sync.read(fs.readFileSync(file));
	return {width: p.width, height: p.height, data: p.data};
};

export const writePng = (file: string, img: Img) => {
	const p = new PNG({width: img.width, height: img.height});
	img.data.copy(p.data);
	fs.writeFileSync(file, PNG.sync.write(p));
};

/** Box-filter downscale by an integer factor. */
export const downscale = (img: Img, factor: number): Img => {
	const w = Math.floor(img.width / factor);
	const h = Math.floor(img.height / factor);
	const out = Buffer.alloc(w * h * 4);
	for (let y = 0; y < h; y++) {
		for (let x = 0; x < w; x++) {
			let r = 0, g = 0, b = 0;
			for (let dy = 0; dy < factor; dy++) {
				for (let dx = 0; dx < factor; dx++) {
					const i = ((y * factor + dy) * img.width + x * factor + dx) * 4;
					r += img.data[i];
					g += img.data[i + 1];
					b += img.data[i + 2];
				}
			}
			const n = factor * factor;
			const o = (y * w + x) * 4;
			out[o] = r / n;
			out[o + 1] = g / n;
			out[o + 2] = b / n;
			out[o + 3] = 255;
		}
	}
	return {width: w, height: h, data: out};
};

/** Tile equally sized images into a grid. */
export const tile = (imgs: Img[], cols: number, pad = 6): Img => {
	const w = imgs[0].width;
	const h = imgs[0].height;
	const rows = Math.ceil(imgs.length / cols);
	const W = cols * w + (cols + 1) * pad;
	const H = rows * h + (rows + 1) * pad;
	const data = Buffer.alloc(W * H * 4, 0);
	for (let i = 3; i < data.length; i += 4) data[i] = 255;
	imgs.forEach((im, k) => {
		const ox = pad + (k % cols) * (w + pad);
		const oy = pad + Math.floor(k / cols) * (h + pad);
		for (let y = 0; y < h; y++) {
			im.data.copy(data, ((oy + y) * W + ox) * 4, y * w * 4, (y + 1) * w * 4);
		}
	});
	return {width: W, height: H, data};
};

export const contactSheet = (files: string[], out: string, cols = 3, factor = 3) => {
	const imgs = files.map((f) => downscale(readPng(f), factor));
	writePng(out, tile(imgs, cols));
	return out;
};

/** sRGB 0..255 -> WCAG relative luminance */
export const relLum = (r: number, g: number, b: number) => {
	const f = (c: number) => {
		const v = c / 255;
		return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
	};
	return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
};

/** Luminance statistics over a rectangle (clamped to the image). */
export const regionStats = (img: Img, x0: number, y0: number, w: number, h: number) => {
	const xs = Math.max(0, Math.floor(x0));
	const ys = Math.max(0, Math.floor(y0));
	const xe = Math.min(img.width, Math.ceil(x0 + w));
	const ye = Math.min(img.height, Math.ceil(y0 + h));
	const lums: number[] = [];
	const step = Math.max(1, Math.floor(Math.sqrt(((xe - xs) * (ye - ys)) / 4000)));
	for (let y = ys; y < ye; y += step) {
		for (let x = xs; x < xe; x += step) {
			const i = (y * img.width + x) * 4;
			lums.push(relLum(img.data[i], img.data[i + 1], img.data[i + 2]));
		}
	}
	lums.sort((a, b) => a - b);
	const pick = (q: number) => lums[Math.min(lums.length - 1, Math.floor(q * lums.length))] ?? 0;
	const mean = lums.reduce((a, b) => a + b, 0) / Math.max(1, lums.length);
	const sd = Math.sqrt(lums.reduce((a, b) => a + (b - mean) ** 2, 0) / Math.max(1, lums.length));
	return {mean, sd, p10: pick(0.1), p50: pick(0.5), p90: pick(0.9), n: lums.length};
};
