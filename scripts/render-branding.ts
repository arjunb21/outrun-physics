/** Renders the channel logo (800x800) and banner (2560x1440) into branding/. npm run branding */
import fs from 'node:fs';
import path from 'node:path';
import {stills} from '../pipeline/render/remotion';
import {BRANDING_DIR} from '../pipeline/util/paths';

fs.mkdirSync(BRANDING_DIR, {recursive: true});
for (const [id, name] of [
	['ChannelLogo', 'logo.png'],
	['ChannelBanner', 'banner.png'],
	['ChannelBannerSafeGuide', 'banner-safe-area-guide.png'],
] as const) {
	const r = await stills({compositionId: id, inputProps: {}, frames: [0], outDir: BRANDING_DIR, prefix: `tmp-${id}`});
	fs.renameSync(r.files[0], path.join(BRANDING_DIR, name));
	console.log(path.join(BRANDING_DIR, name));
}
