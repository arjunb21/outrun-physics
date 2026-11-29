/**
 * Viewer questions for the viewer episodes.
 *   npm run questions -- list
 *   npm run questions -- add "What if the ocean was fizzy?" --by @someone [--votes 12]
 */
import {addQuestion, loadQuestions} from '../pipeline/community/questions';

const [cmd, ...rest] = process.argv.slice(2);
if (cmd === 'add') {
	const text = rest.find((r) => !r.startsWith('--') && !/^@/.test(r)) ?? '';
	const byIdx = rest.indexOf('--by');
	const votesIdx = rest.indexOf('--votes');
	if (!text) throw new Error('Usage: npm run questions -- add "What if ...?" --by @name');
	const q = addQuestion(text, byIdx >= 0 ? rest[byIdx + 1] : '@viewer', votesIdx >= 0 ? Number(rest[votesIdx + 1]) : 0);
	console.log(`Added ${q.id}: ${q.question} (${q.by})`);
} else {
	const q = loadQuestions();
	if (!q.length) console.log('No questions yet. Add one: npm run questions -- add "What if ...?" --by @name');
	q.forEach((x) => console.log(`${x.usedOn ? `used ${x.usedOn}` : 'open      '}  ${String(x.votes).padStart(3)} votes  ${x.by}: ${x.question}`));
}
