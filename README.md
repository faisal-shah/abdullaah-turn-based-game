# Abdullaah's Turn-Based Game

A choose-your-path adventure set in Morvane. Explore the low-poly 3D world,
spar, and cast words of magic, then decide what happens next through Abdullaah’s
48-scene story. Explore 18 layouts, from the opening cell to the Black Keep.
Progress, endings and settings save in the current browser.

**[Play on GitHub Pages](https://faisal-shah.github.io/abdullaah-turn-based-game/)**

## Controls

| Action | Keyboard | Touch |
| --- | --- | --- |
| Move | WASD, arrow keys, or click the ground | Tap the ground, drag in the world, or use the on-screen arrows |
| Sprint | Hold Shift while moving | Drag farther on the movement stick |
| Approach or interact | E or click the marker | Tap the marker or its action button |
| Strike, parry, dodge | J, K, L | Tap the duel buttons |
| Choose a story option or cast a word | 1, 2, 3 | Tap its button |

The 3D world fills the browser window. Select **Enter fullscreen** in Settings
on supported browsers to use the whole display. Open **Read story** for the
current scene’s full text. In a short landscape window, tap **Choices** to open the
scene’s options. **Story mode** in Settings plays the script through choices
alone and remains available when WebGL 2 is unavailable. The journal keeps
discovered endings when you retry or restart.
Use the marked passages, lever, journal and map in the 3D world to make story
choices as you explore.
Collect the cell key, reach the marked gate, and use it to unlock the way out.
Walk through the open gate to reach the fork.
At the fork, take the open passage or use Ripples to float a runestone onto
the plate that opens the library gate. If you remember Combustion, you can
also melt the seal on the gate.
In harder duels, dodge when the red warning appears, then strike while the
opponent recovers.

## Run locally

With Node.js 24 installed, run `npm ci` and `npm run dev`. Run `npm test` to
validate the story, combat, levels and asset licenses. To test the production
build at a project subpath, run `npm run build`, `npx playwright install
chromium`, then `npm run test:browser`. Add `?scene=17` (or another scene
number) to preview a scene without changing your saved journey.

The Pages workflow builds and deploys `dist/` on pushes to `main`. The site uses
relative paths so it can also be served by a static host under any subpath.

## Contents

| Path | Description |
| --- | --- |
| `notes/original-notes.md` | The 31 handwritten pages, transcribed, cleaned up, and formatted in page order. |
| `notes/completed-story.md` | The full script with every gap filled and the unwritten branches (Scenes 44 to 48) written, in his voice. Decisions are listed at the top. |
| `docs/` | Game design, free-asset catalog, tech stack and build plan for turning the story into a three.js game. Start with `docs/DESIGN.md`. |
| `src/` | TypeScript story and combat rules, the game interface, and three.js locations. |
| `CREDITS.md` | Asset creators, licenses and sources. |
| `CLAUDE.md` | Brief for the agent that builds the game. |
| `notes/raw/` | The raw transcription, one file per page (`01.txt` to `31.txt`), unedited. |

## Story structure

The player wakes in a cell with no memory. Scene 1 branches into three openings,
and almost every scene offers two or three choices. Many branches end in death,
each with a quote attributed to Sun Tzu. The map below is the completed story.
The handwriting's scene numbers were hard to read, so some links in the
original notes are inferred; see `notes/original-notes.md`.

```mermaid
flowchart TD
    S1 --> S2 & S3 & S4
    S2 --> S5 & S6
    S3 --> S7 & S8
    S4 --> S9 & S10
    S5 --> S11 & S12
    S6 --> S13 & S14
    S7 --> S15 & S16
    S8 --> S17 & S18
    S9 --> S19 & S20
    S10 --> S21 & S22
    S11 --> S23 & S24
    S12 --> S25 & S11
    S13 --> S10 & S26
    S14 --> S27 & S28
    S16 --> S29 & S30
    S17 --> S44 & S45
    S19 --> S31 & S32
    S20 --> S33 & S34
    S21 --> S35 & S36
    S25 --> S37 & S38
    S26 --> S39 & S40 & S41
    S29 --> S43 & S42
    S33 --> S46 & S47
    S35 --> S37 & S48
    S44 --> S37
    S48 --> S42
    S38 -.->|loop| S1
```

Scenes 44 to 48 and the edges into them exist only in `completed-story.md`.
The dashed edge is the time loop that ends Scene 38.
