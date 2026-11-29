/** Dev helper: print the engine's problems and the critic's text view of a journey. */
import fs from 'node:fs';
import {journeyStoryboardSchema} from '../src/journey/schema';
import {journeyProblems, journeyText} from '../pipeline/journey/engine';

const sb = journeyStoryboardSchema.parse(JSON.parse(fs.readFileSync(process.argv[2], 'utf8')));
console.log(journeyText(sb));
console.log('\nPROBLEMS:');
journeyProblems(sb).forEach((p) => console.log('- ' + p));
