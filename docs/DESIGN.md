# Game Design

The shipped game uses a locked-angle three.js world, keyboard and touch, timed
duels at selected story beats, and button-based magic. See the root README for
controls and the current build.

## Recommendation

Build a **3D low-poly, locked-angle third-person action-adventure** in three.js.
Characters and worlds are real 3D, but the camera follows from a fixed
three-quarter angle with a narrow field of view, so it reads as a 2.5D diorama
(Octopath, Zelda: Link's Awakening remake, Ghost of Yotei's duel framing).

Why not pure 2D or sprite-based "HD-2D":

- Free 2D art does not cover this cast or these locations in one style. There
  are verified CC0 sprites for a knight, a wizard and skeletons, but nothing
  free for ghosts, demons, villagers, guards or a villain, and nothing free that
  looks like Hollow Knight. Fixing that would mean commissioning or drawing art.
- Free 3D kits cover the whole cast and every location with **one shared
  skeleton and 150+ shared animations**, so adding a character costs almost
  nothing.
- The games Abdullaah loves (Ghost of Tsushima, Spider-Man, Zelda TOTK) are 3D.
  A 2D build would lose what makes them feel good.
- An AI agent building the game can produce levels, camera and effects from code
  and JSON. It cannot paint hundreds of hand-drawn frames.

Hollow Knight is kept as a **mood and structure influence**, not an art style:
dark palette, fog and rim light, tomb and cave levels, a death screen, and
optional side-scroll sections done by locking the camera to a lane.

## Pillars

| Pillar | Inspired by | How it shows up |
| --- | --- | --- |
| Duels with weight | Ghost of Tsushima / Yotei | Light combo, dodge, a timed parry, and standoff scenes where one clean strike decides it (Scenes 3, 8, 16, 30, 44, 46). Few enemies, each readable and telegraphed. |
| Words are abilities | Zelda: Tears of the Kingdom | Spoken words are the player's tools. "Ripples" grabs and moves objects, "Combustion" burns doors and enemies, summoning is a risky circle. Used on puzzles and in combat. |
| Wander and interact | Zelda | Explore small locations, talk to people, pick up keys and journals, open doors, read the map. |
| Choices and consequences | Abdullaah's script | Every scene ends in a choice. Rash or cruel choices usually kill you, with a Sun Tzu quote on the death screen. |
| Memory is the mystery | Abdullaah's script | You start with amnesia. Journal pages, faces and objects return memory fragments. The ending reveals the loop. |
| Traversal flavor | Spider-Man | Light and optional: a grapple-free version is a fast sprint, a vault over low walls, and a ladder climb. Skip anything that needs wall-running. |

## The core loop

```mermaid
flowchart LR
    A[Enter location] --> B[Explore and talk]
    B --> C{Story beat}
    C -->|dialogue choice| D[Choose]
    C -->|fight| E[Combat]
    C -->|puzzle| F[Use a word]
    D --> G[Next scene]
    E --> G
    F --> G
    G --> H{Dead or ending?}
    H -->|no| A
    H -->|yes| I[Quote and retry or loop]
```

## Scene to location map

The script has 48 scenes. Building 48 levels is the main scope risk, so most
scenes are **events inside a small number of locations**. A scene is either a
playable beat in a location or a dialogue-only cutscene.

| Location | Scenes | Notes |
| --- | --- | --- |
| L1 Cell and cell corridor | 1, 2, 3, 4, 5, 6, 13, 14 | Opening. Keys, Imral, first choice. |
| L2 Forked corridors, dead end | 5, 12, 25 | Skeleton and journal at the dead end. |
| L3 Library | 11, 23, 24 | Footsteps and a wheeled thing getting closer. |
| L4 Training yard and temple trail | 7, 8, 15, 16, 29, 30 | Siege crossbow, weapon rack, temple fight. |
| L5 Magic school and dorm | 9, 19, 20, 33, 34 | Classroom, "Combustion!" and "Ripples!". |
| L6 Castle: gate, hall, tower, arena | 10, 17, 22, 31, 32 | Guards, public trial, the tower with the Guild. |
| L7 Corpse room and wilds | 21, 35, 36, 48 | Map, desert road, the traveler. |
| L8 Village | 26, 37 | Smith, well, pastry shop, the mother and the boy. |
| L9 Battlefields | 39, 40, 41 | Fort of Goron, field of the dead and the tombs, desert. |
| L10 The Warden's keep | 42, 43, 46, 47 | Throne room, vat of souls, summoning circle. |
| L11 Enemy castle | 44, 45 | Traveling-play infiltration. |
| Cutscenes (no level) | 18, 27, 28, 38 | Short, dialogue-driven, can reuse a nearby level as backdrop. |

That is **11 small locations** plus cutscenes, not 48 levels.

## Characters

| Character | Role | Build from |
| --- | --- | --- |
| Player | Silent protagonist, no name | Base character with a plain tunic, later clothes (Scene 9), armor, a fez (Scene 26) |
| Imral | One-eyed scarred wizard, captor, teacher, and the old you | Robed mage, eye patch and scar via texture |
| Guards and soldiers | Enemies and allies | Knight and barbarian bodies, helmet swaps |
| The Warden | Final villain | Large armored or necromancer body |
| General Shadwark | Rebel leader | Reused body with different colors |
| Villagers, mother, boy | Village scene | Base characters in teen and regular proportions |
| Executioner | Scene 27 | Hooded body with an axe |
| Skeletons, ghosts, demon | Enemies, tomb scenes | Skeleton kit, a translucent shader for ghosts |

## Combat and magic, kept small

- **Melee:** three-hit light combo, a dodge roll, a parry window of about 0.25
  seconds, and a heavy strike after a successful parry. Enemies telegraph with a
  glow before they swing. The temple challenger, general, and Warlord mix in
  heavy swings. The red cue calls for a dodge and leaves the opponent open to
  a counterattack.
- **Words:** the player learns words through the story (Scene 9). Each word is a
  button or a typed command, has a cooldown, and has a world effect:
  - "Combustion": fire in a cone. Burns wooden doors, barrels, cloth.
  - "Ripples": telekinesis. Pull a key to the player, push a guard back, lift a
    crate onto a switch.
  - Summoning (Scene 43): a drawn circle that is a trap in the story. It is a
    cutscene, not a player ability.
- **Health:** a small number of hearts. No inventory management.
- **Death:** a black screen with the Sun Tzu quote from the script, then "retry
  from the last choice". Quotes are part of the fun, so keep them.

## Look

Toon shading with 3 to 4 light steps, an ink outline on characters, a dark
palette, exponential fog, a vignette and a little bloom on torches and magic.
Chunky KayKit and Kenney meshes read as storybook, and the lighting and fog carry
the dark mood. Tilt-shift and heavier effects are optional quality tiers.

## Using the script

- Keep Abdullaah’s source material available. Story mode follows the generated
  script from `notes/completed-story.md`.
- Build the 3D adventure around enjoyable mechanics and readable choices. Use
  Imral, the cell, the fork, the words of magic, and other selected elements as
  recognizable parts of the adventure.
- Adapt scenes, routes, and interactions to fit the game. The source notes and
  the completed script record the story behind those choices.
