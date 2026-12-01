# Outrun Physics — automatic "What if…?" videos

This tool makes a finished "What if…?" video for the **Outrun Physics** YouTube channel with one command, and gives you a ready-to-upload folder.

**The big video alternates every day between two series** (setting `format: "rotation"`, the default; `"rotation": ["race", "life"]`). Today's series comes from the date (2026-12-01 was the first life day, 2026-12-02 a race day), so the cloud and the Mac always agree. The other series below can be put back in the list.

**Music** (since 2026-11-30): no music in the races (`"audio": {"music": false}`; sound effects and ambience stay). The LIFE series has its own light music (`"life": {"music": true, "musicLevel": 0.6}`, see below).

0. **LIFE** (since 2026-12-01): "What if you woke up with 1000 IQ?" — a narrated day in the life of a stickman (the viewer, "you") at school, from waking up to bedtime, about 8.5 minutes (8+ allows mid-roll ads). Claude picks the premise in a small contest, writes the day from a fixed catalog (15 places, 17 poses, 12 faces, props, teachers, parents, a bully, a dog, a crowd), a critic scores it (one rewrite at most), and the free **Kokoro** voice (the one picked for the Vectors video) reads it on this machine. The code draws every frame as a flat cartoon: places whose sky follows the clock, jointed stick figures with faces and props, speech and thought bubbles, writing on the board, comic pop-ups, captions of the narration, then the comment question and the channel's end card (`src/life/`, `pipeline/life/`).
   - **Voice with expression** (2026-12-01): a fenrir-led Kokoro mix (`"life": {"voice": "am_fenrir*0.7+am_liam*0.3"}`), measured at 12 semitones of pitch range against 9 for the old mix; each line has a delivery (excited, fast, dramatic, slow, deadpan, question) that sets its speed and the pause after it; Claude writes for the ear (short sentences, "!", "...").
   - **Synthwave that follows the story** (`pipeline/life/music.ts`, since 2026-12-01 evening; the first marimba version was too giddy): generated in code, with detuned saw pads through a slowly opening filter, a pulsing bass, an arpeggio with a dotted-eighth echo, and soft gated drums only in high-energy scenes. Each scene's mood (cheerful, curious, sneaky, tense, sad, triumphant, calm, epic, silly, night) shifts the chords, the filter's brightness, the arpeggio's speed and the drums. Scenes crossfade, every mood is levelled, and the music sits about 27 dB under the voice (`life.musicLevel` 0.18).
   - **Bigger stories:** the first school day, then time jumps (a red "3 MONTHS LATER" card), the hero's age on the title card, a university lecture hall. `--notes "..."` tells the writer what to include, and `--extend old/life.json` builds a longer version of an earlier script.
   - Run one with `npm run make-video -- --format life --topic "What if you could hear everyone's thoughts?"`.
1. **RACE**: 2–3 impossible premises race to the same real finish line ("A 1 g rocket vs something that doubles every minute: who reaches the Moon first?"). Every racer follows a real physics law with a real number; the code simulates the race exactly (lead changes, the winner, a real race clock), and Claude writes the commentary against that timeline. One lane per racer, a race ladder, LEAD CHANGE banners, a photo finish, and viewers vote the next match-up (`src/race/`, `pipeline/race/`).
2. **CHARACTER**: a journey starring **Newt**, the channel's recurring test pilot (oversized gold helmet, logbook, running gags; `config/character.json`). He rides in the foreground and reacts: calm, amazed, terrified.
3. **VIEWER QUESTIONS**: a journey answering the most-voted question from `community/questions.json`, credited on screen ("TODAY'S QUESTION · ASKED BY @name") and in the description. Add questions with `npm run questions -- add "What if ...?" --by @name --votes 12` (from YouTube comments). With no open question that day, the rotation moves on to the next series.

Run one directly with `--format race|life|character|viewer|journey|documentary`. The channel name lives in `src/brand.json` (one place for the logo text, end card, prompts and descriptions).

Older formats, still available:
- **journey** (default, ~9 min): one continuous first-person trip where one quantity never stops growing (your speed, your height, your depth…). Every ~35 s you pass a real landmark (a road sign, the clouds, the edge of space, the Moon, Mars, the Sun, the nearest star, a nebula, Andromeda…). A permanent readout shows the real value ("YOUR SPEED 99.99999 % of light speed", "FASTER THAN A RIFLE BULLET", "TO THE MOON 151,733 km") and, when it fits, a second clock ("AT HOME, IT IS THE YEAR 28,451", computed with real special relativity). Short, dry, funny italic captions carry the story.
  - **Outrun Physics's signature** (what makes the channel its own, not a copy):
    - **The Quick Bet:** right after the hook the viewer bets on where the trip ends ("When your watch hits nine minutes, where are you?" A / B / C). The answer is revealed at the very end. It gives people a reason to stay to the end and to comment their guess. The question is also at the top of the description.
    - **The Big Picture:** a to-scale zoom-out and a twist about every 3 min 40 s (see "How it works").
    - **Reality Checks:** 3–5 times per video the world turns grey and a red **REALITY CHECK** stamp says, with a real number, what would *actually* happen to you right now. Then the catchphrase **"Hypothetically, you're fine."** appears and the trip carries on. Honest science, darkly funny; the fact-checker checks every one. The red stamp is also on every thumbnail.
- **documentary** (~15 min): chapters of animated scenes (skylines, globes, cut-aways, charts) on an escalating timeline.
**It never uploads or posts anything.** You publish yourself.

```bash
npm run make-video
```

```bash
npm run make-video -- --topic "What if the Moon disappeared?"
```

When it finishes you get a macOS notification ("Your video is ready: …") and the folder opens:

```text
output/2026-11-28-what-if-the-moon-disappeared/
  video.mp4          1920x1080, 60 fps, H.264 + AAC, ~9 min (journey) or ~15 min, -14 LUFS
  thumbnail.png      1280x720
  upload-info.md     3 title options, description, YouTube chapters, tags, disclosure note
  storyboard.json    the exact storyboard that was rendered
  summary.md         the idea, critic scores, fact-check corrections, QA results
```

---

## First-time setup (once)

1. **Sign the command-line Claude in.** The idea engine runs Claude Code in headless mode (`claude -p`) on your existing Claude plan. In Terminal:

   ```bash
   claude auth login
   ```

   For the unattended daily run a long-lived token is more reliable. Create one and save it where the tool looks for it (outside iCloud, private to you):

   ```bash
   mkdir -p ~/.config/outrun_physics && claude setup-token
   ```

   Paste the token it prints into `~/.config/outrun_physics/claude-token` (one line), then `chmod 600 ~/.config/outrun_physics/claude-token`. The tool passes it to `claude -p` and never prints it.

2. **The narration voice** (LIFE series), once: a small Python environment with Kokoro, plus its model files (~350 MB) in `~/.cache/kokoro-onnx` (`kokoro-v1.0.onnx`, `voices-v1.0.bin` from the kokoro-onnx GitHub release; already there on this Mac).

   ```bash
   python3.12 -m venv .venv.nosync && .venv.nosync/bin/pip install -r scripts/requirements-tts.txt
   ```

3. That's it. Node packages are installed; Remotion downloads its own browser and ffmpeg.

## Options

| Command | What it does |
|---|---|
| `npm run make-video` | Full run: topic contest → video |
| `npm run make-video -- --topic "What if …?"` | Use your topic instead of the contest |
| `npm run make-video -- --format race` | Make a specific series today (race, character, viewer, journey, documentary) |
| `npm run questions -- add "What if ...?" --by @name` | Add a viewer question for viewer episodes (`npm run questions` lists them) |
| `npm run make-video -- --storyboard file.json` | Skip the idea engine, render a storyboard (journey or documentary JSON) |
| `npm run make-video -- --quick` | Fast low-res preview (960x540, 30 fps) for testing |
| `npm run make-video -- --resume` | Continue the last unfinished run (re-uses finished chunks) |
| `npm run make-video -- --no-review` | Skip Claude's visual design review |
| `npm run daily-shorts` | Run the Shorts agent now: today's race Short + Shorts for any race video without them |
| `npm run make-shorts -- output/<folder>` | Make the two Shorts for one finished race |
| `npm run studio` | Open Remotion Studio to look at scenes |
| `npm run branding` | Re-render the channel logo and banner into `branding/` |
| `npm run selftest` | Offline check of the idea-engine plumbing |

## Shorts (vertical): the Shorts agent

A separate **Shorts agent** (`pipeline/make-shorts.ts`, `npm run daily-shorts`) makes **one Short a day** (the plan: one Short and one big video every day). It runs every day at 10:00 alongside the video agent, with its own lock, log (`logs/shorts-agent.log`), history (`shorts-history.json`) and phone alert. Every Short is 1080x1920 at 60 fps, under a minute, mastered to -14 LUFS, and comes with a `shorts-info.md` holding its title and description. Each day it makes:

1. **The daily race Short**, in `output/<date>-short-<slug>/short-1-solo.mp4`. It's a fresh race made only as a Short, with its own topic contest, real numbers, exact simulation, commentary and fact-check. Its end card says "A new impossible race every day". So there's a new Short every day, even when the video agent makes a Newt or viewer-question episode.
2. **Cut-downs of race videos (off by default; turn on with `"shorts": {"enabled": true}`, or make them by hand).** Every race in `output/` that has no Shorts yet gets two:
   - `short-1-full.mp4` (~50 s): the whole race, then "the full race is on the channel";
   - `short-2-tease.mp4` (~38 s): it stops after the last lead change with **"WHO WINS?"**.
   
   If the video agent is still working, the Shorts agent waits for it first (up to 4 h), so the same day's race is included.

Every Short replays the exact simulation:
- the race runs on its own fast clock, where every lead change gets room and there are no dead stretches;
- the lanes are stacked down the middle, with the race clock, a progress bar, lead-change banners, checkpoint call-outs and a few commentary lines;
- everything important stays inside the Shorts safe area.

Upload them yourself. For a cut-down, set its **Related video** to the full race in YouTube Studio.

**Settings** (`shorts` in the config):
- `daily: false` stops the daily race Short;
- `enabled: true` turns the automatic cut-downs on;
- `variants: ["full"]` keeps only one kind of cut-down;
- `dailyTopics` and `dailyRewrites` set how hard it works on the daily race.

**By hand:**
- `npm run daily-shorts`;
- `npm run daily-shorts -- --topic "A vs B: who reaches X first?"`;
- `npm run make-shorts -- output/<folder>` for one finished race.

## How it works — journey format (default)

1. **Journey engine** (`pipeline/journey/`):
   - **Topic contest:** 30 journey pitches (forward, up or down; 12–16 real landmarks each), scored and re-judged. Rejects repeats of our past videos and anything too close to the format's best-known channel's titles (we use the format, never their topics or titles).
   - **Numbers sheet:** real landmark positions, comparison thresholds and second-readout values with sources; the maths is done in code.
   - **Writing:** Claude writes the journey JSON (`src/journey/schema.ts`): landmarks, worlds, looks, comparisons, captions with offsets, hook line, ending, honest "real / not real" notes. The engine checks it (values rising, looks that fit the world, captions that collide or leave dead stretches over 26 s, a comparison line that stays the same for over a minute) and sends every problem back to Claude.
   - **Critic** (≥8/10, max 3 rewrites from the best version, else the next topic) and **fact-check** (web search) as below.
2. **Timing and physics** (`src/journey/plan.ts`): landmarks are spaced evenly; your position is a smooth monotone curve through their real values, so the speed shown is exactly the speed that gets you there. Forward trips use real special relativity (video time = your time; home clocks run γ times faster). Every frame is a pure function of time, so frames render in parallel.
3. **Worlds** (`src/journey/worlds/`): first-person roads (street, highway, countryside, desert, coast) with a real perspective projection, sky above a cloud deck, the curve of the Earth, orbit, a 3D star field tinted per region (solar system, nebula, galaxy, intergalactic, void), a shaft through soil, rock, mantle and core, and the ocean down to the abyss. On "up" trips the real Earth hangs below you at its true apparent size, and boundaries are glowing bands you rise through. `journey.companion: "kite"` keeps your kite on screen with its string running down to you. Landmarks (`src/journey/Landmarks.tsx`) grow from the vanishing point and sweep past: road signs, skylines, clouds, planes, satellites, planets, the Sun, stars, nebulae, galaxies, black holes, boundaries you punch through, whales and wrecks.
4. **The instrument-panel layout** (`src/journey/Panel.tsx`), not full-screen first person:
   - **Observation window:** the world plays in a framed window on the left.
   - **Readouts:** your value, the real comparison, the next landmark and the second clock on the right.
   - **Route ladder:** every landmark as a stop on a line, with a gold YOU marker climbing it.
   - **Field log:** a panel under the window shows the captions as log entries ("T+04:12").
   - **THE BIG PICTURE** (`src/journey/BigPicture.tsx`): about every 3 min 40 s the trip pauses and zooms out to a diagram drawn to scale by the code (Earth, the Moon, the Sun, the stars, YOU). It shows a computed fact, then a one-line twist written by Claude.
5. **Outrun Physics's own look** (`src/journey/Hud.tsx`, `src/journey/Identity.tsx`), so one frame says "this is Outrun Physics":
   - **Viewfinder:** gold corner brackets on every frame.
   - **Instrument readouts:** labels in Cinzel (the logo's font), numbers in JetBrains Mono Light, with gold hairlines.
   - **Field-log captions:** lower left, stamped "LOG mm:ss" with your watch time.
   - **Orbit gauge:** the logo bottom right, its moon travelling round the orbit as the trip progresses, with "07 / 16" landmarks passed.
   - **Landmark cards** ("№ 07 · MOON · 384,400 km") and a teal and gold grade.
   - **Readability:** a darker backing behind text over bright worlds, and a ▲/▼ trend arrow on the second readout.
6. **Sound** (`pipeline/journey/audio.ts`): drones per world that swell with the escalation, wind that grows with speed, the hum of space, rumbling rock, water, a whoosh at every landmark, riser and boom on the big ones; -14 LUFS.
7. **QA, render, pack:** the same frame QA, design review, chunked render, final checks and upload pack as below. The description follows the format: an opening paragraph, "The numbers are real: …", "Some of it is not real: …", a closing line, chapters (one per landmark) and hashtags. The thumbnail shows the biggest moment with its readout and the italic question.

## How it works — documentary format

1. **Idea engine** (`pipeline/idea/`) — all Claude calls go through one module, `pipeline/llm/`.
   - **Topic contest:** 30 pitches scored on hook, escalation, real science and visuals; a separate, harsher "judge" re-scores the top 8. Topics too close to past videos (`topics-history.json`) are rejected.
   - **Numbers sheet:** Claude lists real constants (with sources) and formulas; **the maths is done in code** (mathjs). Only computed numbers reach the screen, through `calc:key` references.
   - **Script:** cold open (flash-forward, ≤20 s), 6–8 chapters on an escalating timeline, a surprise every 60–90 s, real numbers, a twist, a calm ending.
   - **Critic:** a bored, picky viewer scores the script; rewrites until ≥8/10 (max 3 rewrites, then the next topic).
   - **Fact-check:** every claim, input and formula is checked (with web search, part of your Claude plan); fixes are applied and numbers recomputed.
   - **Storyboard:** written chapter by chapter as JSON, validated by the zod schema (`src/storyboard/schema.ts`) and by pacing/readability rules (`src/storyboard/validate.ts`). Any error is sent back to Claude to fix automatically.
2. **Video engine** (`src/engine/`, Remotion + React + TypeScript): 14 parameterised scene types drawn entirely in code — title card, timeline counter, big number, city skyline (weather, floods, damage), globe (real coastlines), world map, ocean cross-section, underground/planet cut-away, space, landscape, statement, size comparison, chart, calm ending — plus the Outrun Physics intro sting and end card. Eased camera moves with parallax layers, particles (rain, snow, dust, embers, ash, stars, bubbles), glows, film grain, 9 transitions. Each video gets its own palette (10 families) and font pair.
3. **Sound** (`pipeline/audio/`): mood drones, ambience beds, risers into reveals, hits, whooshes, counter ticks — generated in code and blended with your own files. Normalised to **-14 LUFS**, true peak ≤ -1 dBTP.
4. **Quality checks** (`pipeline/qa/`):
   - ~12 frames are rendered with a DOM text audit: text cut off, overflowing, overlapping, contrast against the real background, too-small captions, empty or broken frames.
   - Claude then reviews the frames like a designer and can replace weak scenes.
   - The finished MP4 is checked: 1920x1080, exactly 60 fps, H.264/AAC, frame count, loudness, and frames pulled from the file compared with the approved stills. Broken chunks are re-rendered.
5. **Render** in ~20-second chunks by several Chrome processes at once (see decisions), joined losslessly.

## Settings — `config/outrun_physics.config.json`

Only list what you change; everything else uses the defaults in `pipeline/util/config.ts`.

| Setting | Default | Meaning |
|---|---|---|
| `llm.provider` | `claude-cli` | `claude-cli` (your plan) or `anthropic-api` (needs `ANTHROPIC_API_KEY`, billed per token) |
| `llm.model` | `opus` | Model for every Claude step (`llm.stepModels` can set one per step) |
| `llm.effort` | `high` | Thinking effort for `claude -p`; bulk-writing steps use `medium` (`llm.stepEffort`). Claude Code's own default effort made one step take 20+ minutes |
| `llm.webFactCheck` | `true` | Fact-checker may use web search |
| `format` | `journey` | `journey` (~9 min continuous trip) or `documentary` (~15 min chapters) |
| `journey.targetSeconds` | `540` | Journey length (landmarks are spaced to fit) |
| `journey.startYear` | `2026` | Year the home clock starts from |
| `idea.criticThreshold` | `8` | Score the script must reach |
| `idea.targetMinutes` | `15` | Documentary length |
| `render.workers` | `8` | Parallel browser processes (8 × 1 tab measured fastest: ~45 fps at 1080p60) |
| `audio.targetLufs` | `-14` | Loudness target |
| `notify.ntfyTopic` | `""` | Set a private topic name for phone notifications (see below) |
| `schedule.hour` / `minute` | `3` / `0` | Daily run time (re-run `npm run schedule:install` after changing) |

**Switching to the Anthropic API later:** set `"llm": {"provider": "anthropic-api"}` and export `ANTHROPIC_API_KEY`. Nothing else changes (`pipeline/llm/anthropic-api.ts`).

**Phone notifications (ntfy, optional):** install the free ntfy app, subscribe to a long random topic name only you know (e.g. `outrunphysics-7f3k9q2x`), and put that name in `notify.ntfyTopic`. Off until you do.

## Daily schedule in the cloud (GitHub Actions)

The two daily agents can run on GitHub's machines instead of this Mac, so the laptop can stay off. The workflow is `.github/workflows/daily.yml`:

- **Every day at 10:05 Amsterdam time** (summer and winter), two jobs start side by side: the video agent and the Shorts agent. They run the same code as on the Mac (`--scheduled`), with 4 render workers.
- **Nothing is posted anywhere.** What each job makes is locked with a password (`scripts/vault.mjs`, AES-256) and kept as a run artifact for 14 days. The repository is public, so the job log shows only that it ran; the real log is inside the locked bundle.
- **Phone push** through ntfy when each agent finishes, as before.
- After each run, `topics-history.json` and `shorts-history.json` are committed back, so the next day avoids today's topics and the Daily Race number keeps counting.
- **Bring the videos to the Mac** when you want to watch or publish them:

```bash
npm run fetch-videos
```

  It downloads every new bundle, unlocks it with `~/.config/outrun_physics/output-password`, and puts the folders in `output/` and the logs in `logs/`.
- **Start a run by hand:** GitHub → Actions → Daily videos → Run workflow (choose video, shorts or both; tick "force" to make one even if today's is done).
- **Secrets** (repository Settings → Secrets and variables → Actions): `CLAUDE_CODE_OAUTH_TOKEN` (from `claude setup-token`), `OUTPUT_PASSWORD` (the contents of the password file above), `NTFY_TOPIC`.
- **Private settings stay off GitHub:** the ntfy topic lives in `config/outrun_physics.config.local.json`, which git ignores. In the cloud it comes from the `NTFY_TOPIC` secret, and `OUTRUN_CONFIG` (JSON) layers cloud settings over the config.
- **The Mac is the backup** (next section): its agents only make a video when today's cloud run failed or never started, so the two never both make one.

## Daily schedule on the Mac (backup for the cloud)

```bash
npm run schedule:install
```

```bash
npm run schedule:test
```

```bash
npm run schedule:status
```

```bash
npm run schedule:uninstall
```

- **Backup only.** Each agent checks GitHub at 10:00 and then every hour while the Mac is awake (once on waking, if it slept through):
  - today's cloud run **made it, or is still making it**: the Mac does nothing;
  - it **failed**, or **never started by 12:00** (or GitHub can't be reached by then): the Mac makes it itself.
  
  If the Mac's own run fails (most often the Claude plan's usage limit, which resets after a few hours), the next hourly check tries again, up to 4 times a day. When the Mac makes one, it first pulls the topic history from GitHub (so it doesn't repeat the cloud's topics), and pushes its own history back afterwards. Its state is in `~/Library/Application Support/Outrun_Physics/state-*.json`.
- **Two agents**, each its own macOS LaunchAgent and process:
  - the **video agent** `com.outrun_physics.make-video` runs `make-video --scheduled` and makes the big video in the rotation;
  - the **Shorts agent** `com.outrun_physics.make-shorts` runs `make-shorts --scheduled` and makes the daily race Short plus the Shorts cut from race videos (see "Shorts" above).
  
  Each has its own lock, so one never blocks the other. They share the Mac, so a render can take a little longer when both render at once.
- **Only while the Mac is awake:** launchd never wakes the Mac. If it was asleep at 10:00, each agent checks once when the Mac next wakes. While running, `caffeinate` stops idle sleep (a closed lid still sleeps).
- **Change the time:** `npm run schedule:install -- 21 30` (21:30), or edit `schedule` in the config and re-install.
- Logs: `logs/video-agent.log` and `logs/shorts-agent.log`, plus one `logs/make-video-*.log` or `logs/make-shorts-*.log` per run.
- The launchers (`launcher-video-agent.mjs`, `launcher-shorts-agent.mjs`) live in `~/Library/Application Support/Outrun_Physics/` (outside the protected Documents folder) and runs with Node. `npm run schedule:test` checks through launchd that macOS lets it reach this folder and that it can ask GitHub (with `gh`) about today's cloud run, and shows what it would decide (it passed when installed). If macOS ever blocks it you get a notification; the fix is to allow Node access to Documents in System Settings → Privacy & Security → Files and Folders, or to move the project out of Documents.

## Better sound: your own files

Procedural sound is used when these folders are empty. Drop files in and they are picked automatically **by keywords in the file name**:

- `assets/sfx/` — CC0 sounds you download yourself from freesound.org (the tool never calls the Freesound API). Keywords: `rain`, `storm`/`thunder`, `wind`, `ocean`/`waves`, `rumble`/`earthquake`, `fire`, `space`, `city`/`traffic`, `underwater`/`bubbles`, `heartbeat`, `ice`/`creak`, `birds`, `riser`, `hit`/`impact`, `whoosh`, `boom`/`explosion`, `tick`/`clock`, `glitch`, `swell`, `drop`. Example: `thunder-rolling-01.wav`.
- `assets/music/` — tracks from the YouTube Audio Library. Put a mood word in the name: `calm`, `ambient`, `tense`, `dark`, `ominous`, `epic`, `cinematic`, `hopeful`, `sad`, `mysterious`. Example: `dark-ominous-pulse.mp3`. One track per chapter is chosen by the chapter's mood and crossfaded.

## Channel art — `branding/`

- `logo.png` 800x800 (mark only, centred for the circular crop)
- `banner.png` 2560x1440 (everything important inside the 1546x423 safe area)
- `banner-safe-area-guide.png` shows the safe areas (red: all devices; orange: desktop)

## Decisions made along the way

- **Remotion browser:** the default "headless-shell" browser hangs on this Mac (macOS 26.6), so rendering uses Remotion's other managed browser, *Chrome for Testing* (`chromeMode` in `pipeline/render/remotion.ts` and `remotion.config.ts`).
- **Parallel chunked rendering:** each Chrome instance captures only ~10 frames/s here, but separate processes scale, so the video is rendered in 20 s chunks by 8 workers (measured: 5×2 tabs 26 fps, 8×1 tab 45 fps) and joined without re-encoding. This also allows resuming and re-rendering only broken parts.
- **iCloud:** this project sits in Documents (iCloud Drive). Large or machine-only folders end in `.nosync` so they never upload: `node_modules` → `node_modules.nosync`, `output` → `output.nosync`, scratch work in `.work.nosync`. The plain names are links, so paths stay the same.
- **Audio** is mixed in Node (not inside Remotion) and muxed after rendering, so sound can be rebuilt without re-rendering video. Loudness is measured with a BS.1770-4 meter in code and double-checked with ffmpeg's `loudnorm` analysis.
- **Fonts:** brand wordmark in Cinzel (same on every video); per-video display/body pairs: Bebas Neue/Inter, Anton/Inter, Oswald/Barlow, Big Shoulders/Barlow, Archivo Black/Archivo (Google Fonts via `@remotion/google-fonts`).
- **Maps:** Natural Earth coastlines (public domain) via `world-atlas`, projected with `d3-geo`.
- **YouTube disclosure:** the videos are clearly animated and non-photorealistic, so YouTube's "altered or synthetic content" label is not needed; the description says it is an animated hypothetical written with AI assistance.
- **Licence:** Remotion is free for individuals; no licence key is passed, so no render telemetry is sent. Set `REMOTION_LICENSE_KEY` if that ever changes.
- **Duplicate topics:** a topic is rejected if its keyword overlap with a past video is ≥ 0.34 (Jaccard), and Claude is shown the list of past titles.

- **Journey format (added after the first video):** you asked for videos "exactly like" a channel in the continuous-journey style. We copy the *format* (one escalating trip, a permanent readout, dry captions, a real/not-real description), not their titles, topics, art or branding: their titles are on a block list, the look is drawn in code in Outrun Physics's own style, and the channel mark, sting and end card stay ours.

## Later upgrades (hooks ready, not built)

- `pipeline/hooks/comfyui.ts` — painted backgrounds from a free local image model (ComfyUI on this Mac).
- `pipeline/hooks/analytics.ts` — read-only YouTube Analytics to re-rank topics by what performs.

Both are switched off in `hooks` in the config.

## Disk space

- Each finished video is about 1–2 GB in `output/`. Uploading to YouTube does not delete it; delete a video's folder yourself once it is published.
- Temporary render chunks are deleted automatically after a successful run. Small leftovers (storyboards, Claude transcripts, QA frames) stay in `.work.nosync/runs/` and can be deleted any time.

## Troubleshooting

- **"Claude needs you to sign in again"** → `claude auth login` (or refresh the token file).
- **A run was interrupted** → `npm run make-video -- --resume`.
- **See what Claude was asked and answered** → `.work.nosync/runs/<run>/claude/`.
- **Look at the QA frames** → `.work.nosync/runs/<run>/qa-1/contact-sheet.png`.
