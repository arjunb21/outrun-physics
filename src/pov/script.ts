/**
 * "POV: your friend is a quant trader at Jane Street": an original POV Short
 * in the low-poly 3D vignette format (narration, big captions with yellow key
 * words, phone screens, a wholesome turn). The jokes are our own, about quant
 * culture in general (estimating, making markets, betting, puzzles); the firm
 * is only named, never shown, and nothing is claimed about it.
 *
 * shot: what Blender renders (blender/pov_shots.py), or "phone" for a phone
 * screen drawn in code. gold: words shown in yellow in the captions.
 */
export type PovShot =
	| 'couch'
	| 'kitchen-ask'
	| 'beans'
	| 'pizza'
	| 'coin'
	| 'phone-gym'
	| 'cards'
	| 'desk'
	| 'phone-dinner'
	| 'night-window'
	| 'kitchen-morning'
	| 'note'
	| 'smile'
	| 'end';

export type PovLine = {id: string; shot: PovShot; text: string; gold: string[]; speed: number};

export const POV_SCRIPT: PovLine[] = [
	{id: 'p01', shot: 'couch', speed: 1.0, gold: ['quant', 'trader'], text: 'POV: your friend is a quant trader at Jane Street.'},
	{id: 'p02', shot: 'kitchen-ask', speed: 1.02, gold: ['estimate'], text: 'You ask if he wants coffee. He asks you to estimate how many beans are in the bag first.'},
	{id: 'p03', shot: 'beans', speed: 1.02, gold: ['market'], text: 'You guess four hundred. He says you are off by a factor of three... and makes you a market on it.'},
	{id: 'p04', shot: 'pizza', speed: 1.02, gold: ['coin', 'flip'], text: 'Splitting the pizza? He offers double or nothing, on a coin flip.'},
	{id: 'p05', shot: 'coin', speed: 1.0, gold: ['even'], text: 'You lose. He says the expected value was zero, so technically, you are even.'},
	{id: 'p06', shot: 'phone-gym', speed: 1.02, gold: ['odds'], text: 'At six twelve in the morning, he texts you the odds that you go to the gym today.'},
	{id: 'p07', shot: 'cards', speed: 1.02, gold: ['every', 'card'], text: 'Game night ends early. He was tracking every card.'},
	{id: 'p08', shot: 'desk', speed: 1.02, gold: ['clock'], text: 'His desk has four screens. One of them is just a clock.'},
	{id: 'p09', shot: 'phone-dinner', speed: 1.02, gold: ['puzzle'], text: 'You invite him to dinner. He can not come. He is in the middle of a puzzle.'},
	{id: 'p10', shot: 'night-window', speed: 0.98, gold: ['1', 'AM'], text: 'At 1 AM, his light is still on.'},
	{id: 'p11', shot: 'kitchen-morning', speed: 0.98, gold: ['coffee'], text: 'But in the morning, there is coffee waiting for you.'},
	{id: 'p12', shot: 'note', speed: 0.98, gold: ['7:38'], text: 'The note says: estimated you would wake at 7:40. Made it at 7:38.'},
	{id: 'p13', shot: 'smile', speed: 0.98, gold: ['friend'], text: 'He prices everything. Except being your friend.'},
	{id: 'p14', shot: 'end', speed: 1.05, gold: ['Follow'], text: 'Follow for part two.'},
];
