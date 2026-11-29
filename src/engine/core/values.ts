/**
 * By the time a storyboard reaches the engine every "calc:key" reference has
 * been replaced with a real number by the pipeline. If one slips through,
 * fail loudly instead of showing a wrong number on screen.
 */
export const asNumber = (v: number | string, where: string): number => {
	if (typeof v === 'number' && Number.isFinite(v)) return v;
	throw new Error(`Unresolved number at ${where}: ${String(v)}. Run the storyboard through resolveStoryboard() first.`);
};
