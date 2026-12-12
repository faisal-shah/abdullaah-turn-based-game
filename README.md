# Abdullaah's Turn-Based Game

A choose-your-path, turn-based game. The story and branching structure were
written by hand by Abdullaah. This repository is the basis for turning that
script into a playable game.

## Contents

| Path | Description |
| --- | --- |
| `notes/original-notes.md` | The 31 handwritten pages, transcribed, cleaned up, and formatted in page order. |
| `notes/completed-story.md` | The full script with every gap filled and the unwritten branches (Scenes 44 to 48) written, in his voice. Decisions are listed at the top. |
| `docs/` | Game design, free-asset catalog, tech stack and build plan for turning the story into a three.js game. Start with `docs/DESIGN.md`. |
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
