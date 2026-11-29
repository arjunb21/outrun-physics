/**
 * HOOK (not built yet): painted backgrounds from a free local image model.
 *
 * When ComfyUI runs on this Mac (http://127.0.0.1:8188) and
 * hooks.comfyui.enabled is true, scenes could ask for a painted background
 * plate (e.g. "ruined city at dusk, matte painting"). The plan:
 *   1. POST a workflow to ComfyUI's /prompt endpoint with the scene prompt.
 *   2. Poll /history/<id>, download the PNG into public/generated/<run>/.
 *   3. Put the file name in the scene's visual.backgroundImage, which a
 *      scene component draws behind its code-drawn layers.
 * Local only: it never calls a paid or remote service.
 *
 * Today it returns null, and scenes use their code-drawn backgrounds.
 */
import {loadConfig} from '../util/config';

export const paintBackground = async (_prompt: string, _seed: number): Promise<string | null> => {
	if (!loadConfig().hooks.comfyui.enabled) return null;
	return null;
};
