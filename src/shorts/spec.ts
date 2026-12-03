/**
 * The two kinds of Short the agent team makes, as data. The writer agent
 * (pipeline/team/) fills these in; the producer renders them without any
 * hand-written code per video:
 *
 *   PovSpec    "POV: ..." story in low-poly 3D. Every scene shot is built in
 *              Blender from the catalogs below (blender/pov_catalog.py), phone
 *              screens and text cards are drawn in code (src/shorts/PovSpecShort.tsx).
 *   PlaneSpec  "... Explained on One Plane": the minimal one-plane design of the
 *              Riemann and P vs NP Shorts (src/shorts/PlaneShort.tsx). Every curve,
 *              point and number is a math expression evaluated in code (mathjs),
 *              never a number typed by hand.
 *
 * Both: one line of narration per entry, in order; `say` is what the voice reads
 * when it differs from the caption (numbers, letters); `gold` are caption words
 * shown in yellow.
 */
import {z} from 'zod';

// ---------- POV catalog (what blender/pov_catalog.py can build) ----------
export const POV_SETS = [
	'living-room', // couch, rug, coffee table, window
	'kitchen', // counter, island, stools; `time: morning` gives sunlight
	'desk', // home desk with four monitors (one is a clock)
	'bank-office', // late-night office, slide deck on a big screen
	'cafe', // small café counter, menu board, tables
	'card-table', // game night table with cards and chips
	'night-window', // apartment window over a night city, lit windows
	'boardroom', // long table, chairs, screen with a chart
	'trading-floor', // rows of desks with many screens, ticker strip
	'lecture-hall', // chalkboard wall, desks, lectern
	'lab', // whiteboard office with equations, bookshelf
	'bedroom', // bed, nightstand, alarm clock, window
	'street', // pavement, shop fronts, streetlight
] as const;
export const POV_OUTFITS = ['fleece-vest', 'shirt-tie', 'blazer', 'suit', 'hoodie', 'lab-coat', 'tshirt', 'pyjamas'] as const;
export const POV_POSES = ['stand', 'sit', 'point', 'shrug', 'facepalm', 'celebrate', 'type', 'think', 'phone', 'sleep', 'walk', 'present'] as const;
export const POV_FACES = ['neutral', 'smile', 'grin', 'shocked', 'tired', 'smug', 'sad', 'focused'] as const;
export const POV_SPOTS = ['center', 'left', 'right', 'back', 'desk', 'couch', 'door'] as const;
export const POV_PROPS = [
	'mug', 'coffee-bag', 'pizza', 'coin', 'cards', 'chips', 'laptop', 'phone', 'papers', 'money-stack',
	'chart-screen', 'note', 'wall-clock', 'whiteboard-text', 'chalkboard-text', 'trophy', 'briefcase', 'calculator', 'books', 'pen',
] as const;
export const POV_CAMERAS = ['push-in', 'pull-out', 'orbit-left', 'orbit-right', 'pan-left', 'pan-right', 'close-up', 'wide', 'over-shoulder', 'top-down'] as const;
export const POV_WHO = ['you', 'friend', 'extra1', 'extra2'] as const;

const povCharacter = z.object({
	who: z.enum(POV_WHO),
	outfit: z.enum(POV_OUTFITS),
	pose: z.enum(POV_POSES),
	face: z.enum(POV_FACES),
	at: z.enum(POV_SPOTS),
	extras: z.array(z.enum(['tie', 'sunglasses', 'glasses', 'headset', 'tired-eyes'])).max(2).optional(),
});

export const povSceneShot = z.object({
	type: z.literal('scene'),
	set: z.enum(POV_SETS),
	time: z.enum(['day', 'morning', 'evening', 'night']),
	characters: z.array(povCharacter).max(3),
	props: z.array(z.enum(POV_PROPS)).max(5),
	/** Short text drawn on a board/screen/note prop (whiteboard-text, chalkboard-text, chart-screen, note), at most 24 chars */
	propText: z.string().max(24).optional(),
	camera: z.enum(POV_CAMERAS),
});
export const povPhoneShot = z.object({
	type: z.literal('phone'),
	app: z.enum(['messages', 'notification', 'chart', 'bank']),
	/** Contact name, app title or stock name at the top */
	title: z.string().max(28),
	/** Messages pop in one by one through the line */
	messages: z.array(z.object({from: z.enum(['them', 'you']), text: z.string().max(90)})).min(1).max(5),
});
export const povCardShot = z.object({
	type: z.literal('card'),
	big: z.string().max(40),
	small: z.string().max(60).optional(),
});
export const povShot = z.discriminatedUnion('type', [povSceneShot, povPhoneShot, povCardShot]);

export const povLine = z.object({
	id: z.string().regex(/^l\d{2}$/),
	text: z.string().min(3).max(220),
	say: z.string().max(240).optional(),
	gold: z.array(z.string().max(24)).max(5),
	/** Voice speed, 0.9-1.12 (about 1.05 keeps it flowing) */
	speed: z.number().min(0.9).max(1.12),
	/** Label at the top while the line plays, e.g. "PRIVATE EQUITY" */
	tag: z.string().max(28).optional(),
	shot: povShot,
	/** Short sound under the cut into this line */
	sfx: z.enum(['whoosh', 'tick', 'none']).optional(),
	mood: z.enum(['calm', 'curious', 'sneaky', 'tense', 'night']).optional(),
});

export const povSpecSchema = z.object({
	kind: z.literal('pov'),
	title: z.string().min(8).max(90),
	slug: z.string().regex(/^[a-z0-9-]+$/).max(60),
	lines: z.array(povLine).min(8).max(24),
});
export type PovSpec = z.infer<typeof povSpecSchema>;
export type PovSpecLine = z.infer<typeof povLine>;

// ---------- Plane explainer (the one-plane design) ----------
export const PLANE_COLORS = ['blue', 'yellow', 'red', 'ink', 'grid'] as const;
/** A mathjs expression in x for curves, or a plain expression for numbers, e.g. "x^3", "2^x", "log(x)/x", "2^100" */
const expr = z.string().min(1).max(80);

const planeElement = z.discriminatedUnion('type', [
	z.object({id: z.string(), type: z.literal('curve'), expr, color: z.enum(PLANE_COLORS), label: z.string().max(24).optional(), labelAt: expr.optional(), from: expr.optional(), to: expr.optional(), dashed: z.boolean().optional()}),
	z.object({id: z.string(), type: z.literal('point'), x: expr, y: expr, color: z.enum(PLANE_COLORS), label: z.string().max(40).optional(), sublabel: z.string().max(40).optional()}),
	z.object({id: z.string(), type: z.literal('region'), under: z.string(), from: expr, to: expr, color: z.enum(PLANE_COLORS), label: z.string().max(12).optional()}),
	z.object({id: z.string(), type: z.literal('vline'), at: expr, color: z.enum(PLANE_COLORS), label: z.string().max(24).optional(), dashed: z.boolean().optional()}),
	z.object({id: z.string(), type: z.literal('hline'), at: expr, color: z.enum(PLANE_COLORS), label: z.string().max(24).optional(), dashed: z.boolean().optional()}),
	z.object({id: z.string(), type: z.literal('note'), x: expr, y: expr, text: z.string().max(40), color: z.enum(PLANE_COLORS)}),
	/** A small inset box with up to 4 lines (formulas allowed as plain text, e.g. "det = ad − bc") */
	z.object({id: z.string(), type: z.literal('card'), title: z.string().max(40), lines: z.array(z.string().max(40)).max(4), position: z.enum(['top', 'middle', 'bottom'])}),
]);

const view = z.object({xMin: expr, xMax: expr, yMin: expr, yMax: expr, yScale: z.enum(['linear', 'log'])});

export const planeLine = z.object({
	id: z.string().regex(/^l\d{2}$/),
	text: z.string().min(3).max(220),
	say: z.string().max(240).optional(),
	gold: z.array(z.string().max(24)).max(4).optional(),
	speed: z.number().min(0.9).max(1.1),
	/** The serif line at the top of the screen for this beat (plain text with Unicode math, e.g. "2ⁿ  vs  n³") */
	formula: z.string().max(48),
	formulaColor: z.enum(PLANE_COLORS).optional(),
	/** Element ids visible during this line (new ones are written in) */
	show: z.array(z.string()).max(16),
	/** Element ids that pulse during this line */
	highlight: z.array(z.string()).max(4).optional(),
	/** The plane's camera for this line; omitted = keep the previous view */
	view: view.optional(),
	mood: z.enum(['calm', 'curious', 'tense', 'night']).optional(),
});

export const planeSpecSchema = z.object({
	kind: z.literal('explainer'),
	title: z.string().min(8).max(90),
	slug: z.string().regex(/^[a-z0-9-]+$/).max(60),
	axes: z.object({x: z.string().max(20), y: z.string().max(20)}),
	view,
	elements: z.array(planeElement).min(1).max(24),
	lines: z.array(planeLine).min(8).max(16),
});
export type PlaneSpec = z.infer<typeof planeSpecSchema>;
export type PlaneElement = z.infer<typeof planeElement>;
export type PlaneLine = z.infer<typeof planeLine>;

export const shortSpecSchema = z.discriminatedUnion('kind', [povSpecSchema, planeSpecSchema]);
export type ShortSpec = z.infer<typeof shortSpecSchema>;
