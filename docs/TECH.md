# Tech Stack

The implementation uses the pinned three.js, Vite, TypeScript, Vitest and
Playwright releases below. It uses the lightweight grid collision option and
Web Audio synthesis. Level layouts live in `src/data/levels.json`. Rendering and
effects are built in three.js and CSS.

All free and open source. Versions were read from npm on 2026-12-11. Pin exact
versions in `package.json`.

| Concern | Choice | Version | Why |
| --- | --- | --- | --- |
| Rendering | three.js, `WebGLRenderer` | 0.187.0 (exact pin) | Largest example base, no editor lock-in. WebGL2 runs on school Chromebooks and phones. |
| Language, build | TypeScript, Vite | TypeScript 7.0.2, Vite 8.4.2 | Both are new majors. Confirm `@types/three` works with TypeScript 7 before pinning. Vite 8 needs Node 20.19+ or 22.12+. |
| Physics | Rapier `KinematicCharacterController` | `@dimforge/rapier3d-compat` 0.21.0 | Slopes, steps, wall sliding. Optional at first (see below). |
| Post-processing | pmndrs postprocessing | 6.39.6 | Peer range is three `>=0.168 <0.188`, so three 0.187 is the last compatible minor. |
| Story | Custom JSON generated from the markdown script | n/a | The script is already a graph. One source of truth, no second authoring language. |
| UI | HTML and CSS overlay | n/a | Text rendering, accessibility and scaling for free. |
| Audio | Howler | 2.2.4 | Music, SFX, unlock on first input. |
| Asset optimization | glTF Transform CLI | 4.5.1 | Meshopt compression, texture resize, KTX2. |
| Tests | Vitest, Playwright | 5.1.2, 1.66.0 | Graph checks in Node. Screenshots in software WebGL. |
| Hosting | GitHub Pages | free | 1 GB site, 100 GB per month soft bandwidth. Cloudflare Pages (free) if custom headers are needed. |

Rejected: WebGPU renderer (still unstable, and postprocessing is WebGL only),
react-three-fiber and Threlte (a game loop with 48 scenes of state does not fit a
reconciler), Ink and Yarn (a second authoring language, and no official Yarn JS
runtime), Godot web export (heavy, GUI-driven, hard for an agent), Babylon and
PlayCanvas (credible, but the user asked for three.js and an agent writes it
reliably). If Babylon is ever reconsidered, it is the only real contender.

## Architecture

```mermaid
flowchart TD
    MD["notes/completed-story.md"] -->|scripts/build-story.ts| JSON["src/data/story.json"]
    JSON --> RUN["Story runner (pure TS)"]
    LVL["levels/*.json (grid + props)"] --> LOAD["Level loader"]
    LOAD --> WORLD["three.js world + colliders"]
    RUN --> WORLD
    INPUT["Input layer: keyboard, gamepad, touch"] --> PLAYER["Player controller + combat"]
    PLAYER --> WORLD
    WORLD --> HUD["HTML overlay: dialogue, choices, HUD, death quotes"]
    RUN --> HUD
    RUN --> SAVE[(localStorage: flags, scene)]
```

Rules:

- **Game rules never import three.** Story state, dialogue, combat math and flags
  are pure TypeScript so Vitest can run them in Node.
- **Story data is generated, never hand-edited.** `scripts/build-story.ts` parses
  `## Scene N` headings, the prose, and the `**Choices**` lists with `→ Scene M`
  targets. Fail the build on a parse error.
- **Levels are data.** A level is JSON: a grid of kit pieces `{piece, x, z, rot}`,
  spawn point, NPCs, triggers, camera zones, and exits to scenes. A small ASCII map
  can compile into that JSON, which is something Abdullaah can edit by hand.
- **Colliders come from the grid.** Cuboids for walls and one floor. For flat
  levels, a hand-written circle-vs-box test on the XZ plane is enough, and Rapier
  can replace it later behind the same interface.
- **Camera zones** are JSON volumes that override offset, field of view, or lock
  the camera to a lane (the Hollow Knight-style side-scroll sections).
- **Quality tiers:** the cheap effects first (outlines, fog), then bloom, shadows,
  tilt-shift. Cap the pixel ratio at 1.5. Show an FPS overlay behind a flag.
- **Save:** one versioned JSON object in `localStorage`. On a version mismatch,
  delete the save. There is no migration.

## Verification an agent can run

- Story graph test: every scene reachable from Scene 1; every choice target
  exists; the only dead ends are scenes marked as endings; scene count in
  `story.json` equals the headings in the markdown.
- Asset test: every file in `public/` appears in `assets/LICENSES.json`.
- Level test: every level has a spawn, a reachable exit, and only known pieces.
- Playwright: launch Chromium with software WebGL, wait for `window.__ready`,
  screenshot each level, then **look at the screenshots**. A `?scene=17` URL
  parameter jumps to any scene. Fail on any console error.
- Run the game on the real target device early (school Chromebook, a phone).

## Reference projects

- The Lost Storm, an open-source isometric action RPG in three.js and TypeScript
  with no engine, MIT: https://github.com/marginsystems/the-lost-storm. Closest
  match. It uses shared rigs and a headless simulation.
- pmndrs/ecctrl, Rapier character controller (React, MIT):
  https://github.com/pmndrs/ecctrl. Read for ground detection and animation state.
- Knight's Waltz (three.js, Rapier, sword duels) is GPL-3.0. Study it. Do not
  copy code.
- Not opened in research: Hallowmere, Bruno Simon's folio-2025, World Labs
  third-person controller. Treat as leads.
