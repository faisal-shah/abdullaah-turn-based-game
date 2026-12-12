# Shipped asset audit

The build uses the selected GLB files from KayKit’s public CC0 GitHub
repositories and OFL font files from the Google Fonts source repository. The
manifest records exact source revisions. No asset requests leave the host during
play. Run `python3 tools/fetch-assets.py` after `npm ci` to regenerate the local
copies and strip character clips the game does not use.

| Role | Shipped model |
| --- | --- |
| Protagonist | KayKit Rogue |
| Imral | KayKit Mage body and staff with the Rogue Hooded head and an original eye patch |
| Grammarians | KayKit Mage |
| Guards, general, Warden and Warlord | KayKit Knight |
| Performers, traveler and villagers | KayKit Rogue Hooded |
| Tomb spirits, remains and demon | KayKit Skeleton Warrior |

The character packs have matching clip names. The retained clips include `Idle`,
`Walking_A`, `Running_A`, `Interact`, `Block`, `Dodge_Backward`, `Hit_A`,
`Death_A`, `Spellcast_Shoot`, melee attacks and a ready pose. The source names
and their in-game uses are in `src/animation-names.ts`. The player also retains
`Lie_Pose`, `Lie_StandUp` and `PickUp` for the opening and key pickup animations.

| Location | Pieces and dressing |
| --- | --- |
| Cell block, forked corridors and dead end | KayKit walls, grate, arch, tile, bed, chest, barrels, torches and keyring, with an original swinging cell gate, tally marks and journal |
| Library and school | KayKit shelves, tables, columns, torches and stone kit, with original bookcases, books and a wheeled lever |
| Training yard, temple trail and temple | KayKit arches and storage props, original trees, temple entrance and stone inlay, and siege crossbow |
| Castle, arena, tower, banquet hall and enemy castle | KayKit columns, banners, arches, torches and tables, with an original arena ring, stands and tower canopy |
| Corpse room | KayKit dungeon kit and skeleton, with original burial slabs and map |
| Wilds and village | Original terrain, hills, skies, rocks, trees, houses, market stall and well, with KayKit tables and lanterns |
| Battlefields and tombs | Original stones and headstones, KayKit arch and skeleton |
| Black Keep | KayKit stone kit and columns, original vat, spirits and summoning circle |

The game synthesizes sound through Web Audio. The runtime is independent of
itch.io, Kenney, and any third-party asset host.
