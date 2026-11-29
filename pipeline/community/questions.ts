/**
 * The viewer-questions inbox (community/questions.json). Viewer episodes
 * answer the best unused question and credit whoever asked it.
 * Add questions with:  npm run questions -- add "What if ...?" --by @name
 * (or paste them from YouTube comments). Nothing is fetched or posted
 * automatically.
 */
import fs from 'node:fs';
import path from 'node:path';
import {ROOT} from '../util/paths';

export type Question = {id: string; question: string; by: string; votes: number; added: string; usedOn?: string};

const FILE = path.join(ROOT, 'community', 'questions.json');

export const loadQuestions = (): Question[] => (fs.existsSync(FILE) ? JSON.parse(fs.readFileSync(FILE, 'utf8')) : []);
const saveQuestions = (q: Question[]) => {
	fs.mkdirSync(path.dirname(FILE), {recursive: true});
	fs.writeFileSync(FILE, JSON.stringify(q, null, 2) + '\n');
};

export const addQuestion = (question: string, by: string, votes = 0) => {
	const q = loadQuestions();
	const item: Question = {id: `q${Date.now().toString(36)}`, question: question.trim(), by: by.startsWith('@') ? by : `@${by}`, votes, added: new Date().toISOString().slice(0, 10)};
	q.push(item);
	saveQuestions(q);
	return item;
};

/** The most-voted unused question (oldest first on ties). */
export const nextQuestion = (): Question | null => {
	const open = loadQuestions().filter((q) => !q.usedOn);
	open.sort((a, b) => b.votes - a.votes || a.added.localeCompare(b.added));
	return open[0] ?? null;
};

export const markUsed = (id: string, date: string) => {
	const q = loadQuestions().map((x) => (x.id === id ? {...x, usedOn: date} : x));
	saveQuestions(q);
};
