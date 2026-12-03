// Downloads the free Google fonts the team's Shorts use into public/fonts/, so
// renders work without internet (src/shorts/localFonts.ts loads them).
// Files are kept out of git (public/fonts/ is ignored); run once per Mac:
//   node scripts/fetch-fonts.mjs
// All four are variable fonts under the SIL Open Font License, served by Google Fonts.
import fs from 'node:fs';
import path from 'node:path';
import {fileURLToPath} from 'node:url';

const DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', 'public', 'fonts');
export const FONTS = {
	'CrimsonPro.woff2': 'https://fonts.gstatic.com/s/crimsonpro/v28/q5uDsoa5M_tv7IihmnkabARboYE.woff2',
	'CrimsonPro-Italic.woff2': 'https://fonts.gstatic.com/s/crimsonpro/v28/q5uBsoa5M_tv7IihmnkabARekYNwDQ.woff2',
	'Inter.woff2': 'https://fonts.gstatic.com/s/inter/v20/UcC73FwrK3iLTeHuS_nVMrMxCp50SjIa1ZL7.woff2',
	'Montserrat.woff2': 'https://fonts.gstatic.com/s/montserrat/v31/JTUSjIg1_i6t8kCHKm459Wlhyw.woff2',
};

fs.mkdirSync(DIR, {recursive: true});
for (const [file, url] of Object.entries(FONTS)) {
	const out = path.join(DIR, file);
	if (fs.existsSync(out) && fs.statSync(out).size > 0) continue;
	const res = await fetch(url);
	if (!res.ok) throw new Error(`${file}: HTTP ${res.status}`);
	const buf = Buffer.from(await res.arrayBuffer());
	// a woff2 file starts with "wOF2"
	if (buf.subarray(0, 4).toString() !== 'wOF2') throw new Error(`${file}: not a woff2 file`);
	fs.writeFileSync(out, buf);
	console.log(`${file}: ${(buf.length / 1024).toFixed(0)} KB`);
}
console.log(`Fonts ready in ${DIR}`);
