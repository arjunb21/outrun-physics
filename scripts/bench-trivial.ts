import {video} from '../pipeline/render/remotion';
const conc = Number(process.argv[2] ?? 8);
const t0 = Date.now();
await video({compositionId: 'Bench', inputProps: {}, output: process.argv[3], concurrency: conc, isProduction: false});
console.log(`trivial conc ${conc}: ${(720 / ((Date.now() - t0) / 1000)).toFixed(1)} fps`);
