/**
 * Narration for the minimalist Riemann hypothesis Short: one coordinate plane,
 * the whole hypothesis. Facts from research/riemann-hypothesis-2026.md and
 * standard maths. Each line names the "beat" the plane shows while it is read.
 */
export type Beat = 'plane' | 'formula' | 'extend' | 'trivial' | 'strip' | 'walk' | 'zeros' | 'hypothesis' | 'primes' | 'staircase' | 'checked' | 'proof';
export type MinimalLine = {id: string; beat: Beat; text: string; speed: number};

export const MINIMAL_SCRIPT: MinimalLine[] = [
	{id: 'm01', beat: 'plane', speed: 1.0, text: 'This is the complex plane. Every point is a number, s, with a real part and an imaginary part.'},
	{id: 'm02', beat: 'formula', speed: 1.0, text: 'The zeta function takes a number s, and returns one plus one over two to the s, plus one over three to the s, and so on, forever.'},
	{id: 'm03', beat: 'extend', speed: 1.0, text: 'That sum only makes sense when the real part of s is bigger than one. But Riemann extended zeta to the whole plane... everywhere except s equals one.'},
	{id: 'm04', beat: 'trivial', speed: 1.0, text: 'Some inputs give exactly zero. Minus two, minus four, minus six, and so on. These are the trivial zeros.'},
	{id: 'm05', beat: 'strip', speed: 1.0, text: 'Every other zero lies inside this strip, where the real part is between zero and one.'},
	{id: 'm06', beat: 'walk', speed: 0.98, text: 'Now walk s up the middle of the strip, where the real part is one half, and watch where zeta of s goes.'},
	{id: 'm07', beat: 'zeros', speed: 1.0, text: 'Each time it passes through zero, we have found a zero. Fourteen point one three. Twenty-one point zero two. Twenty-five point zero one.'},
	{id: 'm08', beat: 'hypothesis', speed: 0.95, text: 'The Riemann hypothesis says that every one of these non-trivial zeros lies exactly on this line: real part one half.'},
	{id: 'm09', beat: 'primes', speed: 1.0, text: 'Why does it matter? Because zeta is secretly built from the prime numbers.'},
	{id: 'm10', beat: 'staircase', speed: 1.0, text: 'Add up waves from its zeros, and the staircase of the primes appears. If the hypothesis is true, the primes are spread as evenly as possible.'},
	{id: 'm11', beat: 'checked', speed: 1.0, text: 'Computers have checked more than ten trillion zeros. Every one is on the line.'},
	{id: 'm12', beat: 'proof', speed: 0.98, text: 'In November 2026, a proof made with the help of Claude was checked by computer. Now mathematicians are working to understand it.'},
];
