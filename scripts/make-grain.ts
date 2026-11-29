/** Writes public/grain.png: a tileable monochrome noise texture for film grain. */
import {PNG} from 'pngjs';
import fs from 'node:fs';
import path from 'node:path';

const size = 256;
const png = new PNG({width: size, height: size});
let s = 1234567;
const rnd = () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
for (let i = 0; i < size * size; i++) {
	// Approximate gaussian noise around mid grey
	const g = (rnd() + rnd() + rnd() + rnd() - 2) * 0.5;
	const v = Math.max(0, Math.min(255, Math.round(128 + g * 160)));
	png.data[i * 4] = v;
	png.data[i * 4 + 1] = v;
	png.data[i * 4 + 2] = v;
	png.data[i * 4 + 3] = 255;
}
const out = path.join(process.cwd(), 'public', 'grain.png');
fs.writeFileSync(out, PNG.sync.write(png));
console.log('wrote', out);
