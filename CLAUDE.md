# Agent brief

Build a low-poly 3D adventure in three.js inspired by Abdullaah's
choose-your-path story. Read in this order:

1. `docs/DESIGN.md`: what to build and why
2. `docs/ASSETS.md`: what free assets to use
3. `docs/TECH.md`: stack and architecture
4. `docs/PLAN.md`: phases and done criteria
5. `notes/completed-story.md`: the script (source of truth)

Rules:

- **Everything must be free and account-free.** No paid assets, tiers, tools or
  hosting, and no account creation, login or email address to download anything. If
  a task seems to need money or an account, drop that asset and choose another, or
  stop and tell the user.
- Gap assets (siege crossbow, vat of souls, summoning circle, ghosts) are built in
  house with three.js code and headless Blender (`/snap/bin/blender`). See
  "Built in-house" in `docs/ASSETS.md`. Keep generator scripts in `tools/`.
- Generate Story mode data from the completed story markdown. Keep the source
  material available for reference and generate `story.json` through the script.
- Design for enjoyable play. Use recognizable characters, objects, magic words,
  and selected scenes. Adapt scenes, routes, and interactions as the game needs.
- Use sound effects and environmental audio.
- Only use CC0, CC BY or OFL assets. Record every asset in `CREDITS.md` and
  `assets/LICENSES.json`. Do not commit raw downloaded packs.
- Game rules stay pure TypeScript with no three.js import, so they run in Vitest.
- Verify visual work by taking Playwright screenshots and looking at them. Do not
  report a visual feature done from a passing build.
- Run the tests before reporting completion. Commit at the end of each phase and
  push immediately.
- Keep docs describing the current state. History goes in `CHANGELOG.md`.
- Use `python3` for scripts. No emojis, no filler in commit messages or docs.
