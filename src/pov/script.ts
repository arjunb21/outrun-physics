/**
 * "POV: your friend is a quant trader at Jane Street": an original POV Short
 * in the low-poly 3D vignette format (narration, big captions with yellow key
 * words, phone screens, a wholesome turn). The jokes are our own, about finance
 * jobs in general (the sleepless banker, the private equity buyer, the VC, and
 * the quant who estimates, makes markets, bets and solves puzzles). The firm
 * is only named, never shown, and nothing is claimed about it.
 *
 * Version 2 (2026-12-02): one flowing story instead of one sentence per shot.
 * Lines run on into each other ("because", "and", "but"), the other finance
 * friends set him up, and the banker comes back at 1 AM and in the last line.
 *
 * shot: what Blender renders (blender/pov_shots.py), or "phone-*" for a phone
 * screen drawn in code. gold: words shown in yellow in the captions.
 * tag: a job label shown at the top while the line plays.
 */
export type PovShot =
	| 'couch'
	| 'banker'
	| 'cafe'
	| 'phone-vc'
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

/** say: what the voice reads, when it differs from the caption (numbers, times, letters). */
export type PovLine = {id: string; shot: PovShot; text: string; gold: string[]; speed: number; tag?: string; say?: string};

export const POV_SCRIPT: PovLine[] = [
	{id: 'p01', shot: 'couch', speed: 1.04, gold: ['quant', 'trader'], text: "POV: your friend is a quant trader at Jane Street, and he's nothing like your other finance friends."},
	{id: 'p02', shot: 'banker', speed: 1.08, tag: 'INVESTMENT BANKER', gold: ['banker', 'Tuesday'], text: "Your banker friend hasn't slept since Tuesday, because a logo on slide forty is two pixels off."},
	{id: 'p03', shot: 'cafe', speed: 1.08, tag: 'PRIVATE EQUITY', gold: ['private', 'equity', 'value', 'creation.'], text: 'Your private equity friend bought your favourite café, fired half the staff, and called it value creation.'},
	{id: 'p04', shot: 'phone-vc', speed: 1.08, tag: 'VENTURE CAPITAL', gold: ['ten', 'million', 'sandwiches.'], say: 'And your V.C. friend just put ten million dollars into an app that rates sandwiches.', text: 'And your VC friend just put ten million dollars into an app that rates sandwiches.'},
	{id: 'p05', shot: 'kitchen-ask', speed: 1.06, tag: 'QUANT TRADER', gold: ['quant', 'estimate'], text: 'But your quant friend? Offer him a coffee, and he makes you estimate the beans in the bag first.'},
	{id: 'p06', shot: 'beans', speed: 1.06, gold: ['factor', 'three,', 'market'], text: "Guess four hundred, and he says you're off by a factor of three, then makes you a market on it."},
	{id: 'p07', shot: 'pizza', speed: 1.08, gold: ['double', 'nothing,', 'coin', 'flip.'], text: 'Splitting a pizza? Double or nothing, on a coin flip.'},
	{id: 'p08', shot: 'coin', speed: 1.06, gold: ['expected', 'value', 'even.'], text: "You lose. But the expected value was zero, so technically, you're even."},
	{id: 'p09', shot: 'phone-gym', speed: 1.08, gold: ['6:12', 'odds'], say: "At six twelve A.M., he texts you the odds that you'll actually make it to the gym.", text: "At 6:12 AM, he texts you the odds that you'll actually make it to the gym."},
	{id: 'p10', shot: 'cards', speed: 1.08, gold: ['every', 'card.'], text: 'Game night ends early, because he was tracking every card.'},
	{id: 'p11', shot: 'desk', speed: 1.06, gold: ['clock.'], text: 'His desk has four screens, and one of them is just a clock.'},
	{id: 'p12', shot: 'phone-dinner', speed: 1.08, gold: ['puzzle.'], text: "Dinner? He can't. He's in the middle of a puzzle."},
	{id: 'p13', shot: 'night-window', speed: 1.02, gold: ['1', 'AM,', 'logo,'], say: "At one A.M., the banker is still fixing that logo, and your friend's light is still on too.", text: "At 1 AM, the banker is still fixing that logo, and your friend's light is still on too."},
	{id: 'p14', shot: 'kitchen-morning', speed: 1.0, gold: ['coffee'], text: "But in the morning, there's coffee waiting for you, with a note."},
	{id: 'p15', shot: 'note', speed: 1.0, gold: ['7:40.', '7:38.'], say: "Estimated you'd wake at seven forty. Made it at seven thirty-eight.", text: "Estimated you'd wake at 7:40. Made it at 7:38."},
	{id: 'p16', shot: 'smile', speed: 1.0, gold: ['sell', 'buys', 'friend.'], text: 'Bankers sell companies. Private equity buys them. He prices everything, except being your friend.'},
	{id: 'p17', shot: 'end', speed: 1.06, gold: ['Follow'], text: 'Follow for part two.'},
];
