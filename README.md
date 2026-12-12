# Abdullaah's Turn-Based Game

A choose-your-path, turn-based game. The story and branching structure were
written by hand by Abdullaah. This repository is the basis for turning that
script into a playable game.

## Contents

| Path | Description |
| --- | --- |
| `notes/original-notes.md` | The 31 handwritten pages, transcribed, cleaned up, and formatted in page order. |
| `notes/raw/` | The raw transcription, one file per page (`01.txt` to `31.txt`), unedited. |

## Story structure

The player wakes in a cell with no memory. Scene 1 branches into three openings,
and almost every scene offers two or three choices. Many branches end in death,
each with a quote attributed to Sun Tzu. Edges marked inferred come from the
content of the scene that follows, because the scene numbers in the handwriting
are hard to read. See the open questions in `notes/original-notes.md`.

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
    S9 -.-> S19 & S20
    S10 --> S21 & S22
    S11 --> S23 & S24
    S12 --> S25 & S11
    S13 --> S10 & S26
    S14 -.-> S27 & S28
    S16 -.-> S29 & S30
    S17 --> X17["general / commander<br/>(not written)"]
    S19 -.-> S31 & S32
    S20 -.-> S33 & S34
    S21 -.-> S35 & S36
    S25 --> S37 & S38
    S26 -.-> S39 & S40 & S41
    S29 -.-> S42 & S43
    S33 --> X33["dark magic / infiltrate<br/>(not written)"]
    S35 --> X35["village / ally<br/>(not written)"]
```

Solid edges are numbered in the notes. Dashed edges are inferred.
