# Asset Catalog

**Budget rule: $0, and no accounts.** Nothing may require creating an account,
logging in, or giving an email address to download. That rules out Freesound
(login to download), Sketchfab, Mixamo (Adobe account), and Sonniss (email).
**Budget rule: $0.** Every asset, tool, font, service and hosting option in this
project must be free. itch.io "name your own price" packs are fine at $0.
Anything with a paid minimum, a paid "Extra" or "Pro" tier, or a Patreon gate is
out unless the free tier alone is enough. The prices noted below were read from
the pages during research and can change, so confirm the page still offers a $0
download before relying on it.

Research was done on 2026-12-11 by opening each page. Items marked **[V]** were
opened and read. Items marked **[?]** were not confirmed and must be checked in
a browser first (several sites blocked the research fetcher). Check the license
on the pack page at download time and save a copy, because creators change
terms.

## Decision: one 3D style

Use **KayKit as the spine** (verified CC0, free tiers contain everything
needed), **Kenney** for village, castle and graveyard kits (CC0), and
**Quaternius** only as an optional extra after its free downloads are inspected.
Do not mix in 2D sprites. See `DESIGN.md` for why.

Quaternius has the better modular village and a larger monster list, but its
license page changed in 2026 (a new "Quaternius Asset License"), several kits are
only partly free, and which parts are free was not visible. KayKit is the safer
base because every page opened said "Creative Commons Zero v1.0 Universal".

## 3D: core kit

| Pack | Creator | Cost for what we need | License | Gives us | Link |
| --- | --- | --- | --- | --- | --- |
| Character Pack: Adventurers 2.0 | KayKit | $0 free tier (5 characters: Knight, Barbarian, Rogue, Rogue Hooded, Mage; 25+ weapons and props) | CC0 [V] | Player, guards, soldiers, hooded man, Imral (Mage) | https://kaylousberg.itch.io/kaykit-adventurers |
| Character Pack: Skeletons | KayKit | $0 free tier (4 skeletons) | CC0 [V] | Skeletons, tomb enemies, corpse field | https://kaylousberg.itch.io/kaykit-skeletons |
| Character Animations | KayKit | $0 free tier (150+ humanoid animations; Rig_Medium and Rig_Large) | CC0 [V] | Idle, walk, run, melee combos, hurt, death, simple spell and interact poses | https://kaylousberg.itch.io/kaykit-character-animations |
| Dungeon Pack Remastered | KayKit | $0 free tier (about 200 pieces) | CC0 [V] | Cell, corridors, doors, chests, barrels, torches, banners, traps, tables | https://kaylousberg.itch.io/kaykit-dungeon-pack |
| Castle Kit | Kenney | $0 | CC0 [V] | Walls, towers, gates, castle shell (75 pieces) | https://kenney.nl/assets/castle-kit |
| Fantasy Town Kit | Kenney | $0 | CC0 [V] | Houses, market, village (160 pieces) | https://kenney.nl/assets/fantasy-town-kit |
| Graveyard Kit | Kenney | $0 | CC0 [V] | Tombs, crypt dressing, haunted ground (90 pieces) | https://kenney.nl/assets/graveyard-kit |
| Nature Kit | Kenney | $0 | CC0 [?] | Trees, rocks, forest, desert road | https://kenney.nl/assets/nature-kit |
| Forest Nature Pack | KayKit | $0 free tier [?] | CC0 per other KayKit pages [?] | Forest, trees | https://kaylousberg.itch.io/ |
| Medieval Hexagon Pack | KayKit | $0 free tier (200+ hex tiles) | CC0 [V] | Optional world-map screen only | https://kaylousberg.itch.io/kaykit-medieval-hexagon |

Notes:

- KayKit's free tiers are enough. **Do not buy the Extra or Source tiers.**
- Characters and animations share a rig in the KayKit animations pack, so there is
  no retargeting between KayKit characters. Test early that the Adventurers and
  Skeletons play the Rig_Medium clips correctly.
- KayKit's page warns that animations on other humanoids may not look good, so do
  not retarget Mixamo or Quaternius clips onto KayKit bodies unless the vertical
  slice needs it.
- All KayKit packs use one small gradient atlas. Kenney packs use flat colors. Tint
  Kenney materials toward the KayKit palette so both read as one world.

## 3D: optional, after verifying the free download

Quaternius (https://quaternius.com). CC0 on most pack pages [V], but the site's
license page (updated 2026-08-28) describes a "Quaternius Asset License (QAL)
v1.0" that bars redistributing the raw assets and does not say which packs it
covers. Shipping them inside a game is allowed. Download only what the free tier
contains, and save the license text and a screenshot of the pack page.

| Pack | Why we might want it |
| --- | --- |
| Universal Animation Library 1 and 2 (free Standard tier) | 250+ more animations on one humanoid rig, including combos |
| Medieval Village MegaKit, Fantasy Props MegaKit (free portions) | Pastry shop, smithy, library and market props |
| Bestiary Dungeon Monsters Kit | Demon and other monsters (monster names were not visible) |
| Modular Dungeon Pack | Extra dungeon pieces (untextured) |

## Built in-house (generated, no download)

Anything in the gap table below, plus extra pieces, is generated by the building
agent. Blender 4.x is installed on the dev machine (`/snap/bin/blender`) and can
run headless; Node 24 and npm are available.

| Method | Use for |
| --- | --- |
| three.js code: primitives, lathe, extrude, merged geometry | Siege crossbow, cauldron and vat, torches, tombstones, barrels, trees, rocks, crates, simple walls |
| Canvas-drawn textures and shaders | Runes, summoning circle, stone and cloth patterns, fire, ghosts, bubbling souls, vignette |
| Particle systems (Kenney sprites or procedural) | Fire, smoke, magic, sparks, souls |
| Blender Python (`blender -b -P script.py`), exported to GLB | Modular pieces, edits to kit models (Imral's eye patch and scar, tinted armor, fez, horns), custom props |
| WebAudio synthesis | Whooshes, fire, wind, magic, UI blips where no CC0 clip exists |
| JSON or ASCII-map level generation | All level layouts |

Limits:

- Do not hand-model organic humanoids. Use the KayKit characters and animations.
  Customize them by texture, scale, props and tint instead.
- Match the kit style: flat colors from the shared palette, chunky silhouettes,
  toon shading and outline. Compare every custom prop beside a KayKit piece in a
  screenshot before accepting it.
- Generated assets are the project's own work, so they need no third-party
  license. List them in `CREDITS.md` as "original" and keep the generator scripts
  in `tools/` so they can be rebuilt.

## 3D: gaps and how to fill them for free

| Story item | Free solution |
| --- | --- |
| Giant siege crossbow or ballista | Build from beams and a crossbow primitive in code or Blender. No verified CC0 model was found. Check Poly Pizza and Sketchfab (CC0 filter) for "ballista". |
| Vat of bubbling souls | A cauldron mesh from the dungeon or props kit, a green liquid shader, and rising particles. |
| Summoning circle | Procedural: a canvas or shader draws rings and runes on a floor plane with animated emissive. No asset needed. |
| Ghosts | A skeleton or human mesh with a translucent additive shader and fade. |
| Demon (Scene 36) | A KayKit skeleton or barbarian with a red tint and horn props, or a Quaternius monster. |
| Imral's eye patch and scar | A small texture or decal edit on the Mage atlas, or an extra mesh. |
| Fire, telekinesis, smoke | Particles from the Kenney Particle Pack. |
| Fez (Scene 26) | A tiny custom mesh, or a hat prop from the Adventurers accessories. |
| Mother and boy | Scale a character down for the boy. |

## Audio (all free)

Do not use FreePD (closed), Pixabay (restricts shipping raw audio), or Sonniss
(forbids redistributing raw files in a public repo).

| Need | Source | License | Status |
| --- | --- | --- | --- |
| Footsteps, weapons, doors, UI | Kenney RPG Audio, Impact Sounds, Interface Sounds | CC0 | [V] |
| Torch, crowd, ghost, magic whoosh | Kenney Impact Sounds and RPG Audio first. For gaps, OpenGameArt CC0 sound effects (downloads need no login [?]). Do not use Freesound: it requires a login to download. Synthesize the rest in code with WebAudio (noise plus filter gives fire, wind and whooshes). | CC0 | [?] check each OGA item |
| Dark music | Kevin MacLeod, incompetech.com | CC BY 4.0, a visible credit required | [V] |
| Battle and cinematic music | OpenGameArt: "Fantasy - Battlegrounds", "CC0 - Cinematic Music", "Medieval: Battle" | CC0 per search snippet | [?] pages returned 403, open in a browser |
| Library and keep music | Free Dark Fantasy Music by Lisette Amago (itch.io) | "royalty free", no named license | [V], email the creator before bundling |

Avoid CC-BY-SA and GPL tracks. They force share-alike onto the game. Gaps: village
calm and the sad death sting have no verified source yet. Search OpenGameArt and
MacLeod's catalogue by ear.

## Textures, sky, UI, fonts, effects (all free)

| Need | Source | License |
| --- | --- | --- |
| Stone, brick, moss, wood, paving textures | ambientCG (https://ambientcg.com) | CC0 [V] |
| Sky and lighting HDRIs | Poly Haven (https://polyhaven.com) | CC0 [V] |
| Dialogue boxes, buttons, panels | Kenney UI Pack Adventure | CC0 [V] |
| Title and quote font | Cinzel | SIL OFL [V] |
| Dialogue body font | Crimson Pro | SIL OFL [V] |
| Optional display font | IM Fell Double Pica | SIL OFL [V] |
| Particle sprites | Kenney Particle Pack | CC0 [V] |

Self-host the font files and ship each font's `OFL.txt` beside it. Do not use
MedievalSharp or Uncial Antiqua unless the output file is renamed, because they
carry a Reserved Font Name.

## 2D alternative (not chosen), for the record

If the plan ever flips to 2D, these were verified CC0 at $0: Evil Wizard 3,
Monsters Creatures Fantasy (skeletons, goblin), Medieval Warrior Pack 3 (all
LuizMelo, itch.io), Kenney Tiny Dungeon, Szadi Rogue Fantasy Catacombs
(environment only). Paid or unclear: Dark Knight ($8), Oak Woods ($2), several
packs with "do not redistribute" wording. Coverage of ghosts, demons, villagers,
a library and a village is missing for free.

## Downloading without an account

- **itch.io (KayKit, LuizMelo, others):** no account is needed for free or
  name-your-price packs. On the page, click Download Now, then "No thanks, just
  take me to the downloads". This was tested in research with plain HTTP requests:
  the page returns a CSRF token, a POST to `/download_url` returns a download-page
  URL, and a POST to `/file/<upload id>` on that page returns a signed file URL
  that lasts about 60 seconds. An agent can script this with `curl` and a cookie
  jar, or drive it with Playwright.
- **Kenney:** the pack pages load, but the download link is not in the static HTML
  and plain `curl` without a browser User-Agent gets a 403. Use Playwright and
  click the Download button. No login is shown on the site.
- **Poly Haven, ambientCG, incompetech.com, Google Fonts' GitHub repo:** direct
  downloads, no login.
- **OpenGameArt, Quaternius, Poly Pizza:** direct download links expected, but not
  confirmed because the research fetcher was blocked [?]. Verify in Phase 0.
- If any asset turns out to need an account, drop it and pick another. Do not make
  an account.

## Licensing practice

1. Keep only CC0, CC BY and OFL items. No NonCommercial, no ShareAlike, no GPL.
2. `CREDITS.md` has one row per asset (name, author, URL, license, files). Show it
   in an in-game Credits screen. Kevin MacLeod's credit must be visible.
3. Put a copy of each license text in `licenses/` with the download date.
4. `assets/LICENSES.json` lists every file under `public/`. CI fails if a file is
   missing from it.
5. Do not publish raw packs. Ship the optimized game files only, and do not put
   the original downloaded zip files in the public repo.
6. Re-check licenses before each release.

## Verify first (Phase 0)

These were not confirmed and take a few minutes in a browser:

- That the KayKit free tiers contain the listed characters and the animation
  clips needed (idle, walk, run, three-hit combo, hit, death, a spell or interact
  pose).
- Kenney Nature Kit contents and file formats (GLB, FBX, OBJ).
- OpenGameArt track licenses (CC0 vs other).
- OpenGameArt sound effects and music: confirm CC0 and that download needs no login.
