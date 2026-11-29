/**
 * Telling you: a macOS notification, opening the folder in Finder, and
 * (optional) a phone push via ntfy when notify.ntfyTopic is set.
 */
import {execFile} from 'node:child_process';
import path from 'node:path';
import {ROOT} from '../util/paths';
import {loadConfig} from '../util/config';
import {log} from '../util/log';
import BRAND from '../../src/brand.json';

const esc = (s: string) => s.replace(/\\/g, '\\\\').replace(/"/g, '\\"');

export const macNotify = (title: string, message: string) =>
	new Promise<void>((resolve) => {
		execFile('/usr/bin/osascript', ['-e', `display notification "${esc(message)}" with title "${esc(title)}" sound name "Glass"`], () => resolve());
	});

export const openFolder = (folder: string) =>
	new Promise<void>((resolve) => {
		execFile('/usr/bin/open', [folder], () => resolve());
	});

export const ntfy = async (title: string, message: string, tags = 'clapper') => {
	const cfg = loadConfig();
	if (!cfg.notify.ntfyTopic) return false;
	try {
		const res = await fetch(`${cfg.notify.ntfyServer.replace(/\/$/, '')}/${encodeURIComponent(cfg.notify.ntfyTopic)}`, {
			method: 'POST',
			body: message,
			headers: {Title: title, Tags: tags},
		});
		return res.ok;
	} catch (e) {
		log.warn(`ntfy failed: ${(e as Error).message}`);
		return false;
	}
};

export const announce = async (o: {ok: boolean; title: string; folder?: string; detail?: string; kind?: 'video' | 'shorts'}) => {
	const cfg = loadConfig();
	if (process.env.HYPO_NO_NOTIFY) return;
	const what = o.kind === 'shorts' ? 'Shorts' : 'video';
	const head = o.ok ? (o.kind === 'shorts' ? `Your Shorts are ready: ${o.title}. Watch them, then tell Claude whether to upload them.` : `Your video is ready: ${o.title}. Watch it, then tell Claude whether to upload it.`) : `${what === 'video' ? 'Video' : 'Shorts'} failed: ${o.title}`;
	const mac = process.platform === 'darwin';
	if (cfg.notify.macos && mac) await macNotify(BRAND.name, head);
	// The phone only hears about finished videos (my choice, 2026-11-29). Failures go
	// to the log and the Mac; if a cloud run fails, the Mac's backup agent makes it.
	if (o.ok) await ntfy(BRAND.name, o.detail ? `${head}\n${o.detail}` : head, 'white_check_mark,clapper');
	if (o.ok && o.folder && cfg.notify.openFolder && mac) await openFolder(path.resolve(ROOT, o.folder));
};
