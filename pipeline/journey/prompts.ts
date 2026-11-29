/**
 * Every instruction the journey engine gives Claude. The format: one
 * continuous first-person trip along a single quantity that keeps growing
 * (speed, height, depth...), past real landmarks every ~35 s, a permanent
 * readout, and short, dry, funny captions. About 9 minutes, no narrator.
 */
import {LANDMARK_LOOKS, WORLDS} from '../../src/journey/schema';
import BRAND from '../../src/brand.json';
import {BET_SEC, HOOK_SEC, STING_SEC, TWIST_EVERY, OUTRO_BET_SEC, END_CARD_SEC} from '../../src/journey/plan';

const STORY_START = HOOK_SEC + BET_SEC + STING_SEC;
/** How many Big Pictures a video of this length gets, and roughly when (the engine decides exactly). */
export const twistCount = (targetSec: number) => Math.max(0, Math.floor((targetSec - STORY_START - OUTRO_BET_SEC - END_CARD_SEC - 20) / TWIST_EVERY));
export const twistTimes = (targetSec: number) =>
	Array.from({length: twistCount(targetSec)}, (_, k) => {
		const t = STORY_START + (k + 1) * TWIST_EVERY;
		return `${Math.floor(t / 60)}:${String(Math.round(t % 60)).padStart(2, '0')}`;
	}).join(' and ');

export const JCHANNEL = `"${BRAND.name}" is a YouTube channel of ~9-minute "What if...?" videos in a "journey" format: ONE continuous first-person trip where a single quantity keeps growing and never stops (your speed, your height, your depth...). There is no narrator. On screen: a calm animated world rushing past (roads, sky, space, underground, ocean), a permanent readout top-left (e.g. YOUR SPEED 4,200 km/h, with a real comparison like "FASTER THAN A RIFLE BULLET" and "TO THE MOON 384,000 km"), an optional second clock top-right, and one short, dry, witty italic caption at a time at the bottom. Every ~35 s you pass a real landmark (a road sign, the clouds, the edge of space, the Moon, Mars, the Sun, the nearest star, a nebula, a galaxy...). The fun is the relentless escalation, the real numbers, and the deadpan humour of the captions.

${BRAND.name.toUpperCase()}'S SIGNATURE (what makes this channel different from every other journey channel):
1. THE QUICK BET: right after the hook, the viewer is asked to bet on how far the trip gets ("When your watch hits nine minutes, where are you?" A / B / C). The answer is revealed at the very end. Viewers comment their guess.
2. THE BIG PICTURE: about every 3 min 40 s the trip pauses and zooms out to a diagram drawn to scale (Earth, the Moon, the Sun... and YOU), with a computed fact like "382 km = 6.0% of Earth's radius", then a one-line TWIST that reframes the whole trip.
3. REALITY CHECKS: 3-5 times per video the world turns grey and a red REALITY CHECK stamp says, in one deadpan line with a real number, what would ACTUALLY happen to you right now. Then a punchline starting with "Hypothetically," appears (the catchphrase is "Hypothetically, you're fine.") and the trip carries on. Honest science, darkly funny, never gory.`;

export const JRULES = `Hard rules:
- Real science only. Every landmark position, every comparison threshold and every number in a caption must be real (from the numbers sheet or well-known facts). If something is simplified for the picture, it goes in notRealNotes.
- No real living people or real-person names, no copyrighted characters, no brands, logos or product names.
- No gore, nothing about real current tragedies.
- Captions: 12 words or fewer, second person ("you"), present tense, one idea per line.`;

/** Titles of the format's best-known channel; never copy these topics or titles. */
export const OTHER_CHANNEL_TITLES = [
	"What If You Sped Up and Couldn't Stop?",
	"What If You Sped Up and Couldn't Stop? Part 2",
	"What If You Slowed Down and Couldn't Stop?",
	"What If You Jumped Higher and Couldn't Stop?",
	"What If You Grew and Couldn't Stop?",
	"What If You Got Stronger and Couldn't Stop?",
	"What If You Got More Electric and Couldn't Stop?",
	"What If You Got Louder and Couldn't Stop?",
	"What If You Threw Harder and Couldn't Stop?",
	"What If Gravity Got Weaker and Couldn't Stop?",
	"What If Time Ran Backwards and Couldn't Stop?",
	"What If Time Slowed Down and Couldn't Stop?",
	"What If Time Sped Up and Couldn't Stop?",
];

export const WORLD_GUIDE = `Worlds the engine can draw (the world you travel through while approaching a landmark):
- Ground level, seen from the road: street (houses, trees, lamp posts), highway (lanes, traffic you overtake, big signs), countryside (fields, fences, farmhouses), desert (cacti, rocks), coast (palms, sea light).
- Air: sky (above a rushing cloud deck, blue), stratosphere (dark blue sky, the curve of the Earth appears).
- orbit (the Earth's curve below, black sky; shrinks behind you as you leave).
- Space, a 3D star field rushing at you, tinted per region: nearSpace, innerSolar (warm), outerSolar (cold), interstellar, nebula (pink/blue glow), galaxy (a bright band), intergalactic (distant galaxies drifting past), void (almost nothing).
- Going down through rock, looking down a shaft with rings of wall rushing past: soil, rock, mantle (glowing orange), core (white-hot).
- Going down through water: shallowSea (light rays), deepSea (dark, marine snow), abyss (black, bioluminescent sparks).
Worlds: ${WORLDS.join(', ')}.

Landmark looks (how the landmark appears as you pass it):
- sign: a big green road sign with the landmark name (road worlds only).
- city, mountain: a skyline / mountain range rising from the horizon (road worlds).
- cloud: a cloud bank you punch through (sky). aircraft: a plane passing below you (sky/stratosphere). satellite: a satellite passing (orbit/nearSpace).
- earth, moon, mars, venus, mercury, gasGiant, ringedGiant, ice (icy world), sun, star, redDwarf, nebula, galaxy, cluster (star cluster), blackHole: bodies that grow from a dot and sweep past you.
- layer: a boundary you punch through, drawn as a ring rushing past (Karman line, heliopause, the Moho, the thermocline...). Works in any world.
- creature (a whale-sized silhouette; glows in deep water), wreck (a sunken ship) for sea worlds.
- none: nothing is drawn (use for invisible thresholds like "the speed of sound"; the HUD and captions carry it).
Looks: ${LANDMARK_LOOKS.join(', ')}.`;

// ---------------- contest ----------------

export const jContestSystem = `You are the head of development for ${JCHANNEL}
You pitch premises where ONE quantity grows without end, so the trip goes from your doorstep to absurd, cosmic or planet-scale extremes, past real landmarks the viewer knows.
${JRULES}`;

export const jContestPrompt = (n: number, avoid: string[]) => `Pitch ${n} different journey ideas.

The engine can draw three kinds of journey:
- forward: you move along the ground and keep speeding up or travelling further (road worlds, then air, orbit and space).
- up: you rise and keep rising (road/ground worlds seen from above, sky, stratosphere, orbit, space).
- down: you sink or dig and keep going (soil, rock, mantle, core; or shallowSea, deepSea, abyss).
The primary readout must be a speed, a height, a depth or a distance (the engine draws those; another quantity can be the optional second readout, e.g. pressure, temperature, how many years have passed at home, how much you weigh).

Avoid premises that are famous internet facts or memes (e.g. folding paper 42 times to reach the Moon, a penny dropped from a skyscraper): viewers already know the answer. Find fresh angles.
Make them varied and clever: an everyday thing that never stops (an elevator, a balloon, a falling phone, an anchor, a drill, a swimmer, a paper plane...), a physical effect that keeps growing, a "what if you could not stop doing X". The escalation must pass 12-16 real, recognisable landmarks with real values, and get funnier and more mind-blowing as it goes. Great ideas also have a surprising end point (for the Quick Bet) and real dangers along the way (for the Reality Checks).

Do NOT copy these titles or their topics (another channel made them): ${OTHER_CHANNEL_TITLES.join(' | ')}.
${avoid.length ? `Already made by us (do not repeat):\n${avoid.map((a) => `- ${a}`).join('\n')}\n` : ''}Write titles in our own voice: "What if ...?" questions, under 60 characters, plain words (avoid the phrase "and couldn't stop").

For each idea: title, premise (one sentence), kind, the primary readout (label and format), an optional second readout idea, the landmark ladder (12-16 short items with real rough values, in order), the ending (what the final moments show), 3-6 keywords, and honest 1-10 scores for hook (instant click?), escalation (does it get crazier and funnier?), science (rich real numbers?) and visual (does it suit the worlds above?).`;

export const jJudgeSystem = `You are a ruthless YouTube strategist. You judge pitches for ${JCHANNEL} You are hard to impress and you know what gets clicks and full watch-time.`;

// ---------------- numbers ----------------

export const jResearchSystem = `You are a meticulous science researcher preparing the numbers for a journey video. You never guess: every input is a real, citable value and every derived number is a formula over inputs. ${JRULES}`;

export const jResearchPrompt = (title: string, premise: string, ladder: string) => `Video: ${title}
Premise: ${premise}
Landmark ladder (rough): ${ladder}

Prepare the numbers sheet.
1. inputs: the real position of every landmark in METRES (distance from the start for forward journeys, height above the ground for up, depth below the surface for down), real comparison thresholds in SI units (speeds in m/s, heights/depths in m), and any constants you need. Each with a unit and a short source ("NASA", "USGS", "CODATA").
2. calcs: formulas for derived values, e.g. light-years to metres, km to m, the value of the second readout at a landmark (pressure in atmospheres at a depth, temperature at a height), "how long the trip took at that point". mathjs syntax, only input keys, earlier calc keys and plain numbers.
3. facts: real facts the captions may use (with sources). Aim for 25-40 surprising, specific, caption-worthy facts.
Keys are snake_case. Give landmark keys a clear prefix, e.g. lm_moon_m, cmp_sound_ms.`;

// ---------------- writing ----------------

export const jWriterSystem = `You are the head writer of ${JCHANNEL}
Your captions are the reason people watch to the end: dry, deadpan, specific, often very funny, sometimes quietly awe-struck. You react to the readout like a sarcastic friend riding along. You never explain what the viewer can already see; you add the joke, the consequence or the jaw-dropping fact.
${JRULES}`;

export const jWriterPrompt = (o: {title: string; premise: string; kind: string; ladder: string; ending: string; table: string; facts: string; targetSec: number}) => `Write the complete journey for "${o.title}".
Premise: ${o.premise}
Kind: ${o.kind}
Landmark ladder idea: ${o.ladder}
Ending idea: ${o.ending}

${WORLD_GUIDE}

How the engine times it (you do not choose times, only offsets):
- 0:00-0:06 HOOK: a flash-forward to the craziest moment near the very end, with your hookLine over it.
- A 2.5 s channel sting, then the journey starts. startCaptions play in the first ~20 s (atSec counts from the start of the journey).
- The landmarks are spaced EVENLY, about ${Math.round((o.targetSec - 50) / 14)} s apart. Your position follows a smooth curve through their REAL values, so the speed/height shown is real.
- Each landmark has 1-3 captions with offsetSec relative to the moment you pass it (-15 to +15; negative = while approaching). Each caption stays ~3-4 s; leave at least 5 s between captions or later ones get dropped.
- After the last landmark, endingCaptions play (calm, 2-4 lines), then the end card.
- Total about ${Math.round(o.targetSec / 60)} minutes.

Numbers you can use (computed in code). Use "calc:key" for any number field (landmark value, secondary, comparison atValue), and {calc:key} inside caption text to show a number:
${o.table}

Facts you may use:
${o.facts}

Write:
- meta: title (keep or sharpen), slug, summary (2-3 sentences), thumbnailText (a short italic question, max 30 characters, e.g. "How far can you get?"), palette, seed 1.
- journey.kind, primary {label like "YOUR SPEED"/"YOUR HEIGHT"/"YOUR DEPTH", format speed|height|depth|distance}. Use format "speed" only for forward journeys about speed.
- secondary: "homeClock" ONLY for forward journeys that approach light speed (shows how far clocks at home run ahead; real relativity is computed for you). Or "custom" with a label (e.g. "WATER PRESSURE", "OUTSIDE TEMPERATURE") and unit, plus a secondary value on every landmark. Or "none".
- comparisons: 14-25 real thresholds in SI (m/s for speed, metres otherwise), each with short upper-case-ready text ("FASTER THAN A CHEETAH", "HIGHER THAN EVEREST", "DEEPER THAN THE TITANIC"). Spread them over the WHOLE trip so a new one appears every 20-40 s, including late in the trip (for light-speed trips use fractions of c, famous fast things, records).
- companion: "kite" if the trip is about your kite (it is then drawn in the foreground, string trailing down to you), else "none".
- startValue (metres, small, e.g. 1), startWorld, startCaptions (2-4 lines that set up the situation with a straight face).
- landmarks: 12-16, values strictly increasing, each at most x1,000,000 the previous. For each: name (as shown in "TO THE <NAME>", short), value, look, world, chapter (YouTube chapter title, 2-5 words), dramatic (true for the 3-5 biggest moments), and 1-3 captions. Vary the worlds and looks so the picture changes; choose worlds that fit the value (do not put a road sign in space). Only draw a body (moon, mars, gasGiant, star...) if you really pass that body at that point; for an idea or threshold (a "cut point", a record, a limit) use "layer" (a boundary line) or "none".
- bet (THE QUICK BET): a question about where (or how far) the trip ends, e.g. "When your watch hits nine minutes, where are you?", and 3 short options (max 30 characters each). Exactly one is right: it must match what the readout really shows at the end of the trip. The answer must NOT be guessable from the title, the hook or common internet knowledge, and no caption may give it away before the reveal. Make the two wrong options plausible and tempting, and make the right answer surprise most people (usually the most extreme one is right, but not always: be clever). answer = the index (0-2) of the right option.
- realityChecks: 3-5 REALITY CHECKS, spread over the whole trip (at least 60 s apart), each attached to a landmark (1-based number) with an offsetSec. Each is ONE deadpan sentence, max 14 words, with a real number, saying what would actually happen to you right here (heat, g-force, pressure, radiation, air resistance, cold, lack of air...). Examples of the tone: "At this speed, the air ahead of you is hotter than lava." "Down here, the water pressure equals a car on every fingernail." Specific, surprising, darkly funny, never gory. Each has a "tag": the punchline shown after it, always starting with "Hypothetically,". The FIRST and the LAST use the channel catchphrase exactly: "Hypothetically, you're fine." The others twist it to fit the moment, e.g. "Hypothetically, bring a cardigan.", "Hypothetically, Einstein is not fine.", "Hypothetically, nobody answers." (max 48 characters). Never put a caption at the same moment.
- Avoid repeating one joke template (e.g. "they took X, you took Y") more than twice. Prefer landmarks that are drawn (look other than "none") so each pass has a picture.
- twists (THE BIG PICTURE): exactly ${twistCount(o.targetSec)} lines, in order. The engine pauses the trip at about ${twistTimes(o.targetSec)} into the video and zooms out to a to-scale diagram of where you are (the engine adds a computed fact like "382 km = 6.0% of Earth's radius"). Each twist is ONE sentence (max 18 words) about that exact moment of the trip that changes how the viewer sees it: a surprising consequence, a turn in the story, a scale comparison nobody expects. Real numbers only; it should make people say "wait, what?".
- hookLine: one short, punchy line (max 8 words).
- endingCaptions: 2-4 calm, final lines that land the idea.
- closingLine: one sentence for the description that sums up the absurd scale ("You pedalled for nine minutes. Back home, two million years went by.").
- realNotes: which numbers are real, with values. notRealNotes: what is simplified or impossible (be honest and specific).

Caption craft (most important):
- React to the numbers: "Two hundred. In a school zone." "That was the speed of sound. You didn't hear it."
- Concrete consequences and sensations, specific comparisons, callbacks to earlier jokes, the occasional quiet moment of awe ("It's filling the sky.").
- At least one laugh per landmark. Never generic ("This is amazing!"), never a lecture, never two lines saying the same thing.
- Pacing: a caption every 8-15 s, never more than 15 s of silence (the engine checks). Open fast: the first caption after the start must already be a joke or a surprising fact, not setup.
- Rising stakes: early captions are small-scale and human; late ones are cosmic, but still personal and funny.`;

import CHARACTER from '../../config/character.json';

/** Extra instructions for each daily series. */
export const seriesNote = (series: 'journey' | 'character' | 'viewer', askedBy?: {name: string; question: string}) => {
	if (series === 'character')
		return `THIS IS A CHARACTER EPISODE starring ${CHARACTER.name}, the channel's recurring character: ${CHARACTER.look}. Personality: ${CHARACTER.personality}. Running gags (use 2-3, vary them): ${CHARACTER.runningGags.join('; ')}. ${CHARACTER.rules}
- It is ${CHARACTER.name}'s trip, not "you": write captions about ${CHARACTER.name} (third person, present tense). Reality Check tags may say "Hypothetically, ${CHARACTER.name} is fine." The Quick Bet and Big Pictures still speak to the viewer.
- Set journey.companion to "newt" (${CHARACTER.name} is drawn in the foreground and reacts on his own).
- The title stays a searchable what-if, e.g. "What If ${CHARACTER.name} Never Stopped Falling?" or "What If You Never Stopped Falling? (${CHARACTER.name} Tried It)".`;
	if (series === 'viewer' && askedBy)
		return `THIS IS A VIEWER EPISODE: the question was asked by ${askedBy.name}: "${askedBy.question}". Answer exactly that question. Thank them once in a caption near the start (by name), keep their premise, and end with an invitation to ask the next one. The title is their question, polished.`;
	return '';
};

export const jReviseNote = (notes: string) => `Revise the journey using these notes. Keep what works (especially the captions the critic loved), fix every point, follow every rule above, and return the complete journey JSON.

Notes:
${notes}`;

// ---------------- critic ----------------

export const jCriticSystem = `You are a bored, picky viewer who has watched every "what if" journey video. You click away the moment a caption is generic, a stretch is slow, or the escalation is predictable. You are honest and specific, never polite for the sake of it.`;

export const jCriticPrompt = (plan: string) => `Here is the full plan of a ~9-minute journey video (no narrator; what you read is exactly what is on screen, with timestamps):

${plan}

Score it from 1 to 10 for how entertaining it is (10 = you laugh several times, learn wild real facts, and share it; 7 = fine but forgettable; 5 = generic).
Judge: the hook, the Big Picture twists (do they really reframe the trip?), the Quick Bet (is it tempting? would people argue about it in the comments? is the answer a surprise?), the Reality Checks (surprising real numbers, funny, honest?), the jokes (are the captions actually funny and specific?), the escalation, variety of landmarks and worlds, whether the comparisons keep changing, the real numbers, dead stretches, and the ending.
List the exact captions or stretches that are weak and concrete fixes (better lines, better landmarks, better comparisons).`;

// ---------------- fact check ----------------

export const jFactSystem = `You are a strict scientific fact-checker (physicist and Earth scientist). You check every number and claim in a journey video. You accept jokes and clearly impossible premises, but not wrong facts. ${JRULES}`;

export const jFactPrompt = (plan: string, research: string, web: boolean) => `Check this journey video and the numbers sheet behind it.

PLAN (what is on screen):
${plan}

NUMBERS SHEET:
${research}

${web ? 'You may use web search; prefer primary sources (NASA, NOAA, USGS, peer-reviewed papers).\n' : ''}Check every landmark position, every comparison threshold and its text, every factual caption, every REALITY CHECK (is that really what would happen, and is the number right?), every BIG PICTURE twist line, that the Quick Bet's marked answer is really correct and the other two are really wrong, the realNotes, and every input and formula. Give a verdict for each (correct, shaky, wrong) and a correction for shaky/wrong ones (fixed input value, fixed formula, or a rewritten caption, or "remove"). Flag any real person, brand or copyrighted character.`;

export const jMetadataSystem = `You write YouTube packaging for ${JCHANNEL} Honest, curious, never misleading clickbait. ${JRULES}`;
