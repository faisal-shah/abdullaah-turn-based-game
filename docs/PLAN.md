# Build Plan

This was the original staged plan. The repository now contains the integrated
static game. See the root README for setup and `CHANGELOG.md` for shipped work.

For the agent who builds the game. Read `DESIGN.md`, `ASSETS.md` and `TECH.md`
first. Everything must be free. Each phase ends with something runnable and
verified by screenshots. Commit and push at the end of every phase.

```mermaid
flowchart LR
    P0[0 Asset audit] --> P1[1 Story pipeline]
    P1 --> P2[2 Vertical slice]
    P2 --> P3[3 Level kit]
    P3 --> P4[4 All scenes]
    P4 --> P5[5 Polish]
    P5 --> P6[6 Ship]
```

## Phase 0: Asset audit (about half a day)

Goal: know what we really have before designing around it.

- Download the free tiers listed under "3D: core kit" in `ASSETS.md`, into a
  scratch folder, not the repo. itch.io packs are "name your own price": use
  "No thanks, just take me to the downloads". Do not pay, and do not create an
  account. See "Downloading without an account" in `ASSETS.md`.
- Open each pack's GLB or glTF files in three.js (or a viewer) and list what is
  actually inside: character names, animation clip names, dungeon pieces.
- Check the **[?]** items in `ASSETS.md` and update the file.
- Write `assets/LICENSES.json` and `CREDITS.md` with a row per pack. Copy each
  license page text to `licenses/`.
- Prototype one in-house prop (suggest the cauldron or siege crossbow) next to a
  KayKit dungeon piece, screenshot both, and confirm the styles match.
- **Done when:** `docs/ASSET-AUDIT.md` lists, per story character and location, the
  exact mesh or kit piece to use, and every gap has a free workaround.

If KayKit's free tiers turn out too thin, fall back to Quaternius free downloads
and say so in the audit. If a fallback needs money, stop and ask the user.

## Phase 1: Story pipeline, no 3D (about 1 day)

- Scaffold Vite + TypeScript, pinned versions from `TECH.md`. Vitest set up.
- `scripts/build-story.ts` converts `notes/completed-story.md` to
  `src/data/story.json`. Include scene id, title, text paragraphs, choices with
  targets, a quote if present, and an `ending` flag for scenes marked "The End".
- Graph tests from `TECH.md`.
- A text-only runner in the browser: show the scene text, buttons for choices,
  death screens with quotes, and "retry" and "restart" (Scene 38 loops to 1).
- **Done when:** a person can play the whole story as text, tests are green, and a
  scripted test walks to every ending.

This phase also gives Abdullaah a playable version of his own script very early.

## Phase 2: Vertical slice (about 3 to 5 days)

One location, **L1 (cell and corridor)**, through Scenes 1 to 6.

- Player capsule with a follow camera (narrow field of view, 35 to 50 degrees of
  pitch, damped follow). Keyboard, then gamepad and touch.
- KayKit player with idle, walk, run and an interact animation.
- Toon materials, outline, fog, torches with flicker, vignette.
- Imral as an NPC with proximity prompt, dialogue box, and the Scene 1 choices
  driving the story runner. The keys pickup in Scene 2.
- One enemy and the melee combo, dodge and parry. One word ("Ripples") pulls the
  keys.
- Death screen with the quote.
- Playwright screenshot of the level.
- **Done when:** a person can start the game, wake in the cell, talk to Imral, make
  the Scene 1 choice, and get at least one death and one continue. Screenshots
  reviewed by the agent and described honestly in the commit message.

Stop here and show Abdullaah. His reaction decides what changes before Phase 3.

## Phase 3: Level kit (about 3 days)

- Generate the in-house props (see "Built in-house" in `ASSETS.md`), scripts in `tools/`.
- Modular kit loader from the shared GLB files. Grid JSON format, ASCII map
  compiler, collider generation, camera zones, triggers, exits.
- Build L2 (corridors), L3 (library) and L4 (training yard) as proof.
- Level validation tests.
- **Done when:** a new level can be made by editing a text file and reloading.

## Phase 4: All scenes (about 2 weeks)

- Build the remaining locations from the table in `DESIGN.md`. Reuse and re-dress
  kit pieces instead of new models.
- Cutscene scenes are dialogue only, over a still or reused level.
- Add the words "Combustion" and "Ripples" as world interactions (burn a door, move
  a crate), the summoning cinematic, the memory fragments, and the Scene 38 loop.
- Save and load. Debug jump to any scene.
- **Done when:** every one of the 48 scenes is reachable by playing, and every
  ending works.

## Phase 5: Polish (about 1 week)

- Music, SFX, positional torch sound, UI sounds.
- Credits screen. Quality tiers. Tilt-shift and bloom as options. Touch controls.
- Performance pass on a real low-end device. Budget: under 100 draw calls, under
  100k triangles on screen, under 15 MB for the first level.

## Phase 6: Ship

- Optimize assets with glTF Transform. Deploy to GitHub Pages (free). Optional PWA.
- Final license check against `CREDITS.md`.

## Open decisions for the user

- Does Abdullaah want hand-written text-input spells, a button per word, or both?
- Who plays: keyboard only, or touch and controller too?
- Is the repo going public? KayKit and Kenney CC0 assets are fine to publish, but
  keep raw downloaded zip files out of it.
- Edits to the five scenes Claude added (44 to 48), and any rewrites, belong to
  Abdullaah.

## Things only the user can do

- Nothing. No accounts, no payments and no email addresses are needed anywhere in
  the plan.
- Play the vertical slice with Abdullaah and decide what to change.
