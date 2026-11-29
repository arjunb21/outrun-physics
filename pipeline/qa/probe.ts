/** Media checks with the bundled ffprobe/ffmpeg: format, fps, size, audio, loudness. */
import {ffmpegStderr, ffprobeJson} from '../util/ffmpeg';

/** Integrated loudness and true peak, measured independently by ffmpeg's loudnorm filter. */
export const measureLoudness = (file: string) => {
	const err = ffmpegStderr(['-nostats', '-i', file, '-vn', '-af', 'loudnorm=I=-14:TP=-1:LRA=11:print_format=json', '-f', 'null', '-']);
	const m = err.match(/\{[\s\S]*?"input_i"[\s\S]*?\}/);
	if (!m) return null;
	const j = JSON.parse(m[0]);
	return {lufs: Number(j.input_i), truePeakDb: Number(j.input_tp), lra: Number(j.input_lra)};
};

export type ProbeResult = {
	width: number;
	height: number;
	fps: number;
	frames: number;
	durationSec: number;
	videoCodec: string;
	pixFmt: string;
	audioCodec: string | null;
	audioChannels: number;
	audioRate: number;
};

export const probeVideo = (file: string): ProbeResult => {
	const j = ffprobeJson(['-count_packets', '-show_entries', 'stream=codec_type,codec_name,width,height,r_frame_rate,avg_frame_rate,nb_read_packets,pix_fmt,channels,sample_rate:format=duration', file]);
	const v = j.streams.find((s: {codec_type: string}) => s.codec_type === 'video');
	const a = j.streams.find((s: {codec_type: string}) => s.codec_type === 'audio');
	const [n, d] = String(v.avg_frame_rate || v.r_frame_rate).split('/').map(Number);
	return {
		width: v.width,
		height: v.height,
		fps: d ? n / d : n,
		frames: Number(v.nb_read_packets),
		durationSec: Number(j.format.duration),
		videoCodec: v.codec_name,
		pixFmt: v.pix_fmt,
		audioCodec: a?.codec_name ?? null,
		audioChannels: Number(a?.channels ?? 0),
		audioRate: Number(a?.sample_rate ?? 0),
	};
};
