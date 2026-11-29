/** Print the journey physics at a few moments. npx tsx scripts/journey-math.ts <journey.json> */
import fs from 'node:fs';
import {journeyStoryboardSchema} from '../src/journey/schema';
import {buildJourneyPlan, checkJourney} from '../src/journey/plan';
import {formatDistance, formatDuration, formatSpeed} from '../src/journey/format';
const sb = journeyStoryboardSchema.parse(JSON.parse(fs.readFileSync(process.argv[2], 'utf8')));
console.log('problems:', checkJourney(sb.journey));
const p = buildJourneyPlan(sb.journey);
console.log(`total ${p.totalSec.toFixed(1)}s, spacing ${p.spacing.toFixed(1)}s, passes`, p.passTimes.map((x) => x.toFixed(0)).join(' '));
for (const t of [3, 9, 15, 30, 60, 100, 160, 220, 280, 340, 400, 460, 500, 530]) {
	const s = p.state(t);
	const sp = formatSpeed(s.v, s.w);
	const d = formatDistance(s.distToNext);
	console.log(`${String(t).padStart(3)}s ${s.phase.padEnd(6)} ${s.world.padEnd(13)} speed ${sp.value} ${sp.unit}${sp.note ? ' (' + sp.note + ')' : ''} | to ${s.next !== null ? sb.journey.landmarks[s.next].name : '-'} ${d.value} ${d.unit} | home ahead ${formatDuration(s.homeAhead)} | ${s.comparison ?? ''}`);
}
console.log('captions:', p.captions.slice(0, 6).map((c) => `${c.start.toFixed(1)}-${c.end.toFixed(1)} ${c.text}`).join(' / '));
