/**
 * HOOK (not built yet): read-only YouTube Analytics to improve topic choice.
 *
 * When enabled (config hooks.youtubeAnalytics.enabled), this is the place to
 * read your channel's per-video stats (views, average view duration, CTR)
 * with the YouTube Analytics API using a READ-ONLY OAuth scope
 * (yt-analytics.readonly), and reorder candidate topics, e.g. boosting
 * themes similar to your best performers. It must never upload or change
 * anything on YouTube.
 *
 * Today it returns the topics unchanged.
 */
import {loadConfig} from '../util/config';

export const rankTopics = async <T extends {title: string; keywords: string[]}>(topics: T[]): Promise<T[]> => {
	if (!loadConfig().hooks.youtubeAnalytics.enabled) return topics;
	// Future: fetch read-only stats and re-rank. Until then, keep the order.
	return topics;
};
