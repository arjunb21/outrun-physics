/**
 * Thin wrapper around Remotion's Node APIs: bundle the project once, then
 * render stills, frame ranges (chunks) or whole videos from it.
 */
import path from 'node:path';
import fs from 'node:fs';
import {bundle} from '@remotion/bundler';
import {openBrowser, renderMedia, renderStill, selectComposition, type BrowserLog} from '@remotion/renderer';
import {ROOT} from '../util/paths';
import {log} from '../util/log';

let bundlePromise: Promise<string> | null = null;

export const getBundle = () => {
	if (!bundlePromise) {
		log.step('Bundling the Remotion project');
		bundlePromise = bundle({
			entryPoint: path.join(ROOT, 'src', 'index.ts'),
			publicDir: path.join(ROOT, 'public'),
			onProgress: () => undefined,
		});
	}
	return bundlePromise;
};

export type RenderOpts = {
	compositionId: string;
	inputProps: Record<string, unknown>;
	scale?: number;
	onBrowserLog?: (l: BrowserLog) => void;
};

/**
 * Remotion's default "headless-shell" browser hangs on this Mac (macOS 26.6),
 * so we use Remotion's other managed browser, Chrome for Testing.
 */
export const CHROME_MODE = 'chrome-for-testing' as const;

/** OpenGL backend for Chrome; override with HYPO_GL=swangle|angle|egl|swiftshader to compare. */
export const GL = (process.env.HYPO_GL || 'angle') as 'angle' | 'swangle' | 'egl' | 'swiftshader';

/** Extra Chrome flags, e.g. HYPO_CHROME_FLAGS="disable-frame-rate-limit,disable-gpu-vsync" */
export const chromeFlags = (): Record<string, boolean> =>
	Object.fromEntries((process.env.HYPO_CHROME_FLAGS ?? '').split(',').filter(Boolean).map((f) => [f.trim(), true]));

const chromium = () => ({gl: GL, flags: chromeFlags()});

const licenseOpts = () => {
	const key = process.env.REMOTION_LICENSE_KEY;
	return key ? {licenseKey: key} : {};
};

export const pickComposition = async (o: RenderOpts) => {
	const serveUrl = await getBundle();
	const composition = await selectComposition({serveUrl, id: o.compositionId, inputProps: o.inputProps, logLevel: 'error', chromeMode: CHROME_MODE, chromiumOptions: chromium()});
	return {serveUrl, composition};
};

export const stills = async (o: RenderOpts & {frames: number[]; outDir: string; prefix?: string; imageFormat?: 'png' | 'jpeg'}) => {
	const {serveUrl, composition} = await pickComposition(o);
	fs.mkdirSync(o.outDir, {recursive: true});
	const files: string[] = [];
	// One browser for all stills (launching Chrome per still is slow)
	const browser = await openBrowser('chrome', {chromeMode: CHROME_MODE, chromiumOptions: chromium(), logLevel: 'error'});
	try {
	for (const frame of o.frames) {
		const f = Math.min(composition.durationInFrames - 1, Math.max(0, Math.round(frame)));
		const output = path.join(o.outDir, `${o.prefix ?? 'frame'}-${String(f).padStart(6, '0')}.${o.imageFormat ?? 'png'}`);
		await renderStill({
			serveUrl,
			composition,
			frame: f,
			output,
			inputProps: o.inputProps,
			scale: o.scale ?? 1,
			imageFormat: o.imageFormat ?? 'png',
			onBrowserLog: o.onBrowserLog,
			logLevel: 'error',
			overwrite: true,
			chromeMode: CHROME_MODE,
			chromiumOptions: chromium(),
			puppeteerInstance: browser,
			...licenseOpts(),
		});
		files.push(output);
	}
	} finally {
		await browser.close({silent: true});
	}
	return {files, composition};
};

export const video = async (
	o: RenderOpts & {
		output: string;
		frameRange?: [number, number];
		muted?: boolean;
		crf?: number;
		concurrency?: number;
		isProduction?: boolean;
		onProgress?: (p: number) => void;
	},
) => {
	const {serveUrl, composition} = await pickComposition(o);
	fs.mkdirSync(path.dirname(o.output), {recursive: true});
	await renderMedia({
		serveUrl,
		composition,
		codec: 'h264',
		outputLocation: o.output,
		inputProps: o.inputProps,
		frameRange: o.frameRange ?? null,
		muted: o.muted ?? true,
		crf: o.crf ?? 18,
		pixelFormat: 'yuv420p',
		colorSpace: 'bt709',
		scale: o.scale ?? 1,
		concurrency: o.concurrency ?? null,
		imageFormat: 'jpeg',
		jpegQuality: 92,
		onBrowserLog: o.onBrowserLog,
		onProgress: ({progress}) => o.onProgress?.(progress),
		logLevel: 'error',
		overwrite: true,
		isProduction: o.isProduction ?? true,
		chromeMode: CHROME_MODE,
		chromiumOptions: chromium(),
		...licenseOpts(),
	});
	return {composition};
};
