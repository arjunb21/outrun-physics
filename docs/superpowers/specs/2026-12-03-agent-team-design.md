# Outrun Physics agent team: design (2026-12-03)

## Why
The channel is Shorts only from 2026-12-03, one a day, alternating a POV story Short and a one-plane explainer. The owner wants a team of AI agents that makes each Short by itself, to a high bar ("a flowing, gripping story, not 1 sentence, 2 sentence, 3 sentence"), and asks for their OK only once the video is finished. A Dock app shows the team at work as a snakes-and-ladders game on a motherboard.

## Hard rules (unchanged)
- Nothing is ever uploaded or posted by the tool. The owner publishes.
- Free only: Claude runs through `claude -p` on the owner's plan (`pipeline/llm`), Kokoro voice, Blender, Remotion. No paid APIs, never the Freesound API.
- No real people drawn, no copyrighted characters, no brand logos. Real names may be said (explainers), never shown. Stories are our own.

## The team
| Agent | Job | Output |
|---|---|---|
| Researcher | Picks today's idea for the kind due today (POV or explainer). Topics: finance, content creation, what's trending in Shorts, quant, maths, physics, proofs, Millennium Problems. Web search; never repeats `topics-history.json`. | `research.json`: 3 ranked ideas with sources, hook, story arc / plane plan |
| Writer | Turns the top idea into a full spec (`src/shorts/spec.ts`: PovSpec or PlaneSpec) | `spec-vN.json` |
| Story editor | Rewrites for flow and grip: one story, hook in line 1, an open question, escalation, a twist, a loop ending; no list of one-liners | `spec-vN.json` (edited) |
| Judge | Independent (never sees the writer's notes). Scores 1-10 on hook, story, flow, payoff, accuracy, rules. **Pass = 9 or 10.** Under 9: notes back to the editor, at most 3 rounds; then the researcher's next idea | `judge-vN.json` |
| Producer | Voice, Blender (POV) or plane render, music, final check of frames, upload info for YouTube/TikTok/Instagram | `output/<date>-short-<slug>/` |

Shared checklist: `config/team-checklist.md`, the owner's feedback as rules. Writer, editor and judge all read it; each change request the owner sends is appended.

## Flow
research -> write -> edit -> judge (ladder up on 9+, snake back under 9; drop after 3) -> voice -> blender (POV only) -> render -> check -> your-ok -> done.
Changes from the owner go back to the writer/editor (story) or producer (picture), then the owner is asked again.

## Where it runs
- **Cloud (GitHub Actions, overnight):** research, write, edit, judge. The approved spec is committed/bundled as today's spec. Works while the Mac sleeps.
- **Mac (morning):** producer. A scheduled wake (pmset, set up by the owner with their password) at 09:55, the LaunchAgent at 10:00. If the cloud spec is missing, the Mac runs the whole team itself.
- Fonts are stored locally so a render never needs the internet.

## Usage guard
Draft steps use Sonnet at medium effort, the judge Opus at high. A normal day is 6-8 calls (~10-15 min of Claude time). Usage-limit errors wait and retry. `state.json` records calls and seconds.

## Interfaces
- `src/shorts/spec.ts`: PovSpec / PlaneSpec (zod), the catalogs the writer must use.
- `src/team/state.ts`: TeamState, written to `.work.nosync/team/state.json` after every step.
- Renderers: `scripts/render-pov-short.ts <spec.json> <outDir>` and `scripts/render-plane-short.ts <spec.json> <outDir>`; both print the mp4 path on the last line.
- App requests: the Dock app writes `.work.nosync/team/<date>/requests.json` (`{changes: [{at, text}]}`) and runs `npm run team -- --revise`.

## Dock app ("Agent Board")
Native macOS app (SwiftUI + WKWebView, built with the installed Xcode tools), in `apps/agent-board/`, installed to `~/Applications`. A motherboard board in HTML/JS: circuit-track squares for the stages, one character per agent moving as `state.json` changes, ladders for passes, snakes for rewrites, usage meter, Mac-awake light. When `waitingForYou`, it shows the video with "Looks good" and "Ask for changes" (text box). It never uploads; "Looks good" just marks it approved and opens the folder with the upload info.

## Approaches considered
1. **Fully scripted pipeline with fixed agent prompts (chosen):** each agent is one `askJson` call with its own system prompt and schema, run in order by code. Predictable, cheap, testable; matches the existing idea engine and LIFE engine.
2. Free-running agents that message each other (multi-agent chat): more "alive", but unpredictable usage and hard to keep to the rules.
3. One big prompt doing everything: cheapest, but no independent judge and no visible team.

## Left to the builder
Exact prompts, the visual style of each Blender set, the board's art, retry timings.
