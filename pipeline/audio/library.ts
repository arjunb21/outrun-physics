/**
 * Your own sound files, matched by FILE NAME keywords.
 *
 * assets/sfx/   CC0 sounds you download from Freesound (never via its API).
 *               Name them with a keyword so the tool knows what they are,
 *               e.g. "rain-heavy-roof.wav", "thunder-01.mp3", "whoosh-fast.wav".
 * assets/music/ Tracks from the YouTube Audio Library. A mood word in the
 *               name helps: calm, tense, dark, epic, hopeful, sad, mysterious.
 */
import {loadConfig} from '../util/config';
import fs from 'node:fs';
import path from 'node:path';
import {ASSETS_DIR} from '../util/paths';
import type {Ambience, AudioCue, AudioMood} from '../../src/storyboard/schema';

const AUDIO_EXT = /\.(wav|mp3|ogg|flac|m4a|aac|aiff?)$/i;

export const SFX_KEYWORDS: Record<Ambience | Exclude<AudioCue, 'none'>, string[]> = {
	rain: ['rain', 'drizzle', 'downpour'],
	storm: ['storm', 'thunder', 'thunderstorm'],
	wind: ['wind', 'gust', 'blizzard'],
	ocean: ['ocean', 'wave', 'waves', 'sea', 'surf'],
	rumble: ['rumble', 'earthquake', 'quake', 'low-drone'],
	fire: ['fire', 'flame', 'crackle', 'lava'],
	space: ['space', 'cosmic', 'void'],
	city: ['city', 'traffic', 'urban', 'street'],
	underwater: ['underwater', 'bubbles', 'submerged'],
	heartbeat: ['heartbeat', 'heart'],
	ice: ['ice', 'glacier', 'creak', 'freeze'],
	birds: ['bird', 'birds', 'forest', 'dawn-chorus'],
	riser: ['riser', 'rise', 'build'],
	hit: ['hit', 'impact', 'braam'],
	whoosh: ['whoosh', 'swoosh', 'swish'],
	boom: ['boom', 'explosion', 'blast'],
	tick: ['tick', 'clock'],
	glitch: ['glitch', 'static', 'distortion'],
	swell: ['swell', 'pad'],
	drop: ['drop', 'sub-drop', 'downer'],
};

export const MUSIC_KEYWORDS: Record<AudioMood, string[]> = {
	calm: ['calm', 'ambient', 'peaceful', 'soft'],
	wonder: ['wonder', 'curious', 'magical', 'mysterious'],
	eerie: ['eerie', 'creepy', 'mysterious', 'dark'],
	tension: ['tense', 'tension', 'suspense', 'thriller'],
	dread: ['dread', 'dark', 'ominous', 'horror'],
	chaos: ['chaos', 'action', 'intense', 'epic'],
	awe: ['epic', 'cinematic', 'awe', 'majestic'],
	melancholy: ['sad', 'melancholy', 'melancholic', 'piano'],
	hope: ['hope', 'hopeful', 'uplifting', 'inspiring'],
	silence: ['ambient', 'calm', 'drone'],
};

const list = (dir: string) =>
	fs.existsSync(dir)
		? fs
				.readdirSync(dir, {recursive: true})
				.map((f) => path.join(dir, String(f)))
				.filter((f) => AUDIO_EXT.test(f) && fs.statSync(f).isFile())
		: [];

export const scanLibrary = () => {
	const sfx = list(path.join(ASSETS_DIR, 'sfx'));
	// Music files are only used while music is on (config audio.music)
	const music = loadConfig().audio.music ? list(path.join(ASSETS_DIR, 'music')) : [];
	const match = (files: string[], words: string[]) => files.filter((f) => words.some((w) => path.basename(f).toLowerCase().includes(w)));
	const sfxFor = Object.fromEntries(Object.entries(SFX_KEYWORDS).map(([k, w]) => [k, match(sfx, w)])) as Record<keyof typeof SFX_KEYWORDS, string[]>;
	const musicFor = Object.fromEntries(Object.entries(MUSIC_KEYWORDS).map(([k, w]) => [k, match(music, w)])) as Record<AudioMood, string[]>;
	return {sfx, music, sfxFor, musicFor};
};
