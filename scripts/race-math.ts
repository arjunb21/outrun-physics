/** Dev helper: npx tsx scripts/race-math.ts <race.json> — prints the simulated race. */
import fs from 'node:fs';
import {raceStoryboardSchema} from '../src/race/schema';
import {planRace} from '../src/race/plan';
import {formatDistance, formatDuration} from '../src/journey/format';

const sb = raceStoryboardSchema.parse(JSON.parse(fs.readFileSync(process.argv[2], 'utf8')));
const p = planRace(sb);
const mmss = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
console.log(`winner ${sb.race.racers[p.winner].name} at real ${formatDuration(p.Tf)}; alpha ${p.alpha}; total ${p.totalSec.toFixed(0)} s`);
sb.race.racers.forEach((r, i) => console.log(`  ${r.name}: finishes at real ${formatDuration(p.finishTimes[i])}`));
p.events.forEach((e) => console.log(`${e.id.padEnd(5)} ${mmss(e.t)}  ${e.text}`));
for (const t of [20, 60, 120, 200, 300, 400, 480, 500]) {
	const s = p.state(t);
	console.log(mmss(t), formatDuration(s.T), s.racers.map((r, i) => `${sb.race.racers[i].name}=${formatDistance(r.x).value}${formatDistance(r.x).unit}#${r.rank}`).join('  '));
}
console.log('twists', p.twists.map((w) => mmss(w.start)).join(' '));
