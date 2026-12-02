/**
 * Narration for "P vs NP, Explained on One Plane": a vertical Short in the same
 * minimalist design as the Riemann one-plane Short (src/riemann/MinimalShort.tsx).
 * One plane: problem size n across, steps up. Facts from research/p-vs-np-2026.md
 * and standard complexity theory. Each line names the beat the plane shows.
 * say: what the voice reads, when it differs from the caption.
 */
export type PvnpBeat = 'plane' | 'poly' | 'exp' | 'log' | 'scale' | 'p' | 'np' | 'question' | 'complete' | 'stakes' | 'ai' | 'open';
export type PvnpLine = {id: string; beat: PvnpBeat; text: string; speed: number; say?: string};

export const PVNP_SCRIPT: PvnpLine[] = [
	{id: 'n01', beat: 'plane', speed: 1.0, text: 'This plane measures work. Across is the size of a problem, n. Up is how many steps a computer needs.'},
	{id: 'n02', beat: 'poly', speed: 1.0, text: "Fast algorithms take steps that grow like a power of n: n squared, n cubed. That's polynomial time."},
	{id: 'n03', beat: 'exp', speed: 1.0, text: 'Exponential time, like two to the n, starts slow. But every extra item doubles the work, and it leaves every power behind.'},
	{id: 'n04', beat: 'log', speed: 1.0, text: 'Squash the vertical axis, so each gridline is a hundred thousand times the one below. Now two to the n is a straight line, climbing forever.'},
	{id: 'n05', beat: 'scale', speed: 1.0, text: 'At n equals one hundred, n squared is ten thousand steps. Two to the n is over ten to the thirty: forty trillion years, at a billion steps a second.'},
	{id: 'n06', beat: 'p', speed: 1.0, text: 'P is the club of yes-or-no problems a computer can solve in polynomial time.', say: 'P is the club of yes or no problems a computer can solve in polynomial time.'},
	{id: 'n07', beat: 'np', speed: 1.0, text: 'NP is the club where a proposed answer can be checked in polynomial time. Like a giant Sudoku: checking a filled grid is quick.', say: 'N P is the club where a proposed answer can be checked in polynomial time. Like a giant Sudoku: checking a filled grid is quick.'},
	{id: 'n08', beat: 'question', speed: 0.98, text: "But solving one? The best methods we know take exponential time. P versus NP asks: is every problem that's quick to check also quick to solve?", say: "But solving one? The best methods we know take exponential time. P versus N P asks: is every problem that's quick to check also quick to solve?"},
	{id: 'n09', beat: 'complete', speed: 1.0, text: 'Thousands of problems are NP-complete. Find a fast method for any one of them, and every problem in NP becomes fast.', say: 'Thousands of problems are N P complete. Find a fast method for any one of them, and every problem in N P becomes fast.'},
	{id: 'n10', beat: 'stakes', speed: 1.0, text: "It's a Millennium Prize Problem: a million dollars for a proof, either way. In a 2019 poll, 88 percent of experts bet P does not equal NP.", say: "It's a Millennium Prize Problem: a million dollars for a proof, either way. In a twenty nineteen poll, eighty-eight percent of experts bet P does not equal N P."},
	{id: 'n11', beat: 'ai', speed: 1.0, text: 'In November 2026, AI models posted computer-checked proofs of an algebraic cousin, VP is not VNP: for a simpler kind of computer, some problems really are hard.', say: 'In November twenty twenty-six, A I models posted computer-checked proofs of an algebraic cousin, V P is not V N P: for a simpler kind of computer, some problems really are hard.'},
	{id: 'n12', beat: 'open', speed: 0.96, text: "No human expert has confirmed them yet, and they don't settle P versus NP. Is finding truly harder than checking? Nobody knows.", say: "No human expert has confirmed them yet, and they don't settle P versus N P. Is finding truly harder than checking? Nobody knows."},
];
