/**
 * Every instruction the idea engine gives Claude. Written to get videos
 * that are gripping, specific and scientifically honest, not generic.
 */
import {SCENE_CATALOG} from '../../src/storyboard/catalog';
import {SCENE_TYPES} from '../../src/storyboard/visuals';
import {AMBIENCES, AUDIO_CUES, AUDIO_MOODS, CAMERA_MOVES, FONT_PAIRS, PALETTE_FAMILIES, TONES, TRANSITIONS} from '../../src/storyboard/schema';

export const CHANNEL = `"Outrun Physics" is a YouTube channel of ~15-minute "What if...?" videos. There is NO narrator: the story is told only with on-screen text (short punchy lines, big timeline counters like "DAY 40", big animated numbers) over animated scenes drawn in code. Viewers are curious, smart, easily bored adults and teens.`;

export const RULES = `Hard rules for every video:
- Real science only. Every number must come from real constants or a calculation; nothing invented. If science is uncertain, say so on screen ("scientists think...").
- No real living people, no real-person names, no copyrighted characters, no brands or logos.
- No gore, no fear-mongering about real current events, no medical advice.
- Text on screen must be short: captions of 12 words or fewer, one idea per line.`;

// ---------------- topic contest ----------------

export const contestSystem = `You are the head of development for a hit science channel. ${CHANNEL}
You pitch "What if...?" premises that make people click instantly and keep watching for 15 minutes because the scenario gets crazier and crazier over time, is grounded in real physics/biology/chemistry/geology, and can be shown visually with skylines, globes, maps, oceans, underground cross-sections, space views, big numbers and charts.
${RULES}`;

export const contestPrompt = (n: number, avoid: string[]) => `Pitch ${n} different "What if...?" video ideas.

Variety: mix space, Earth systems, physics, biology, oceans, geology, climate, human-scale and cosmic-scale ideas. Avoid tired clichés unless you have a genuinely fresh angle.
Each must naturally escalate along a timeline (minutes -> days -> years -> thousands of years) with real numbers to compute at each step.

Score each idea honestly from 1 to 10 on:
- hook: would someone click instantly from the title alone?
- escalation: does it get crazier and more surprising over time, with a twist?
- science: is there rich, real, checkable science (numbers you can calculate)?
- visual: can it be shown with these scene types: ${SCENE_TYPES.join(', ')}?
Do not inflate scores; a 9 or 10 must be exceptional.

${avoid.length ? `Already made (do NOT pitch these or close variants):\n${avoid.map((a) => `- ${a}`).join('\n')}\n` : ''}
For each idea give: title (starts with "What if"), a one-sentence premise, the escalation arc in 4-6 short timeline steps, 3-5 real numbers worth calculating, the twist or mind-blowing final turn, 3-6 keywords, and the scores.`;

export const judgeSystem = `You are a ruthless YouTube strategist who has seen every science video. You judge pitches for ${CHANNEL} You are hard to impress.`;

export const judgePrompt = (pitches: string) => `Here are the finalist pitches:\n\n${pitches}\n\nRe-score each one independently from 1 to 10 on hook, escalation, science and visual, exactly as a demanding viewer would. Be harsh and specific. Give a one-line reason for each.`;

// ---------------- research + maths ----------------

export const researchSystem = `You are a meticulous science researcher and physicist preparing the numbers for a "What if...?" video. You never guess: every input is a real, citable constant or measurement, and every derived number is a formula over those inputs. ${RULES}`;

export const researchPrompt = (title: string, premise: string, arc: string) => `Video: ${title}
Premise: ${premise}
Planned escalation: ${arc}

Prepare the numbers sheet.
1. inputs: real constants and measured values (with units in the "unit" field and a short source, e.g. "NASA Earth fact sheet", "CODATA 2018", "USGS"). Use SI units or clearly stated units, and keep units consistent.
2. calcs: formulas that derive the striking numbers the video will show, e.g. litres per day, metres per day, temperature change, time to empty, energy in megatons. Write expr in mathjs syntax using only input keys, earlier calc keys and plain numbers, e.g. "ocean_volume_km3 * 1e12 / seconds_per_day". No units inside expressions. Include unit conversions as calcs where useful (e.g. to days, years, km, Olympic pools, Hiroshima bombs).
3. facts: other real facts the script may state, each with a source.
Aim for 10-25 calcs that cover every stage of the timeline, including at least two human-scale comparisons.`;

export const researchFixPrompt = (errors: string[]) => `Some formulas could not be evaluated:\n${errors.map((e) => `- ${e}`).join('\n')}\nReturn the complete corrected numbers sheet.`;

// ---------------- script ----------------

const sceneGuide = () =>
	SCENE_TYPES.map((t) => {
		const c = SCENE_CATALOG[t];
		return `- ${t}: ${c.what} Best for: ${c.bestFor}`;
	}).join('\n');

export const scriptSystem = `You are an award-winning documentary writer and editor. ${CHANNEL}
You write for the screen: tight beats, escalating stakes, a surprise or "wait, what?" moment every 60-90 seconds, real numbers revealed big, and a story arc that pays off.
${RULES}`;

export const scriptPrompt = (o: {title: string; premise: string; arc: string; twist: string; table: string; facts: string; targetSec: number}) => `Write the full plan for the video "${o.title}".
Premise: ${o.premise}
Escalation idea: ${o.arc}
Twist idea: ${o.twist}

Numbers you may use (computed in code; refer to them by key; this is how they read on screen):
${o.table}

Facts you may state:
${o.facts}

Available scene types:
${sceneGuide()}

Structure (about ${Math.round(o.targetSec / 60)} minutes of story, ${o.targetSec} seconds in beats):
- coldOpen (12-20 s): flash-forward to the single most dramatic moment of the whole video, ending on a cliffhanger line. Then the video jumps back to the start.
- 6-8 chapters along an escalating timeline ("HOUR 1", "DAY 3", "YEAR 1", "YEAR 10,000"...). Each chapter opens with a title or a time jump and has 6-14 beats.
- A surprise / "wait, what?" beat at least every 60-90 seconds (mark surprise: true).
- Real numbers: whenever you state a number, use a calc key, and show the big ones as their own beat.
- The second-to-last chapter or the last one contains the twist / mind-blowing turn.
- End with a short, calm, reflective final chapter or final beats (30-60 s) that leave the viewer thinking.

Each beat is one scene of 4-12 seconds. For each beat give: the scene type to use, what we see, the on-screen lines (1-3 lines, each 12 words or fewer, punchy, no filler), the calc keys used, the mood, and whether it is a surprise. Make the on-screen lines vivid and specific, never generic ("Paris is underwater by Thursday" beats "cities flood").
Also choose: a colour palette family (${PALETTE_FAMILIES.join(', ')}) that fits the mood, a font pair (${FONT_PAIRS.join(', ')}), 2-4 thumbnail words, a one-paragraph summary, and a short slug.`;

export const reviseScriptPrompt = (notes: string) => `Revise the plan using these notes. Keep what works, fix every point, keep the same structure rules and the same output format. Return the complete revised plan.

Notes:
${notes}`;

// ---------------- critic ----------------

export const criticSystem = `You are a bored, picky viewer who clicks away the moment a video gets predictable, vague or slow. You have watched hundreds of "what if" videos. You are honest and specific, never polite for the sake of it.`;

export const criticPrompt = (plan: string) => `Here is the full plan of a 15-minute video with no narrator (only on-screen text over animations):

${plan}

Score it from 1 to 10 for how gripping it is for you (10 = you would watch every second and share it; 7 = decent but you would skim; 5 = generic).
Judge: the hook of the cold open, whether stakes escalate, surprise every 60-90 s, specific vivid lines vs generic ones, use of real numbers, the twist, whether the ending lands, and any part where you would get bored.
List the exact beats that bored you and concrete fixes.`;

// ---------------- fact check ----------------

export const factSystem = `You are a strict scientific fact-checker (PhD physicist and Earth scientist). You check every claim and number in a video plan. You do not let shaky science through, but you accept clearly labelled speculation. ${RULES}`;

export const factPrompt = (plan: string, research: string, web: boolean) => `Check this video plan and the numbers sheet behind it.

PLAN:
${plan}

NUMBERS SHEET (inputs with sources, and formulas):
${research}

${web ? 'You may use web search to verify constants and claims; prefer primary sources (NASA, NOAA, USGS, IPCC, peer-reviewed papers).\n' : ''}For every scientific claim, every input value and every formula: verdict correct, shaky or wrong. For shaky or wrong items give the correction (a fixed input value, a fixed formula, or a rewritten on-screen line, or "remove"). Also flag any real person, brand or copyrighted character. Be complete: list every on-screen claim that states a fact.`;

// ---------------- storyboard ----------------

export const storyboardSystem = `You are the storyboard artist of an animation engine. You turn a written plan into exact scene JSON that the engine renders. You only use the scene types and parameter values that exist, you keep text short and readable, and you make the picture change every 3-6 seconds.`;

export const storyboardPrompt = (o: {chapterLabel: string; chapterIndex: number; beats: string; catalog: string; calcKeys: string; idPrefix: string; prevType?: string}) => `Turn ${o.chapterLabel} of the plan into scenes for the engine.

Beats to storyboard:
${o.beats}

Scene types and what each does:
${o.catalog}

Rules:
- One scene per beat (you may split a long beat into two scenes). Set "chapter": ${o.chapterIndex} on every scene. Ids: "${o.idPrefix}-s01", "${o.idPrefix}-s02", ...
- durationSec 4-12. A scene longer than 7 s needs 2+ captions or an animated parameter (a field ending in "End").
- captions: 0-3 per scene, each 12 words or fewer. Use {calc:key} inside caption text to insert a computed number. Use "emphasis" for the key word. Styles: line (default), headline (big statement), whisper (eerie aside), label (small fact tag).
- Numbers in visual fields: use "calc:key" strings for computed values, e.g. "value": "calc:litres_per_day".
- camera.move: ${CAMERA_MOVES.join(', ')}; intensity 0-1. Use slow moves mostly, pushIn/shake for impacts.
- transitionIn: ${TRANSITIONS.join(', ')}. Use fade mostly, flash/zoomThrough for reveals, dipToBlack for big time jumps, glitch rarely.
- tone: ${TONES.join(', ')}.
- audio.mood: ${AUDIO_MOODS.join(', ')}; audio.intensity 0-1 (tension builds before reveals, quiet in calm scenes); audio.ambience (max 3): ${AMBIENCES.join(', ')}; audio.cue: ${AUDIO_CUES.join(', ')} (riser on the scene BEFORE a reveal, hit/boom/drop on the reveal scene, tick on counters).
- reveal: true on surprise beats. thumbnailCandidate: true on the single most dramatic image of the chapter (if any).
- Never put three scenes of the same type in a row.
- Chapter 1 and later: the FIRST scene must be a titleCard (kicker "CHAPTER N") or a timelineCounter (the time jump).
- Reading time: each caption needs about 0.8 s + 1 s per 3 words; keep a scene's captions readable within its duration (max 14 s).
${o.prevType ? `- The previous chapter ended with a "${o.prevType}" scene.\n` : ''}
Computed numbers available (key = value as shown on screen):
${o.calcKeys}`;

export const storyboardFixPrompt = (problems: string) => `The engine rejected some scenes. Fix every problem below and return ALL scenes of this chapter again (complete JSON):
${problems}`;
