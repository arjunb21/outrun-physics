/**
 * Narration for the Riemann hypothesis Short. Every claim is from
 * research/riemann-hypothesis-2026.md (or standard maths). Each line has a
 * "panel": what the screen shows while it is read.
 */
export type Panel = 'line' | 'primes' | 'formula' | 'spiral' | 'hypothesis' | 'music' | 'even' | 'checked' | 'lean' | 'why' | 'end';
export type ScriptLine = {id: string; panel: Panel; text: string; speed: number};

export const SCRIPT: ScriptLine[] = [
	{id: 'l01', panel: 'line', speed: 1.08, text: 'Every glowing dot on this line hides a secret about prime numbers.'},
	{id: 'l02', panel: 'primes', speed: 1.12, text: 'Primes look random. Two, three, five, seven, eleven... no simple pattern.'},
	{id: 'l03', panel: 'formula', speed: 1.05, text: 'In 1859, Bernhard Riemann studied a function, zeta, that secretly encodes them.'},
	{id: 'l04', panel: 'spiral', speed: 1.02, text: 'Feed it numbers on one special line, and it spirals around... hitting zero, again and again.'},
	{id: 'l05', panel: 'hypothesis', speed: 0.98, text: 'Riemann guessed that every non-trivial zero sits exactly on that line, with real part one half. That is the Riemann hypothesis.'},
	{id: 'l06', panel: 'music', speed: 1.05, text: 'Why care? Add the zeros together like musical notes... and the staircase of the primes appears.'},
	{id: 'l07', panel: 'even', speed: 1.05, text: 'If the hypothesis is true, the primes are spread as evenly as they possibly can be.'},
	{id: 'l08', panel: 'checked', speed: 1.1, text: 'Computers have checked over ten trillion zeros. Every single one is on the line.'},
	{id: 'l09', panel: 'lean', speed: 1.05, text: 'In November 2026, a proof found with the help of Claude was checked by computer: about seventeen million lines of code.'},
	{id: 'l10', panel: 'why', speed: 0.98, text: 'Now humans have to understand why it is true.'},
	{id: 'l11', panel: 'end', speed: 1.1, text: 'Follow for more impossible maths.'},
];
