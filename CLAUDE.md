# Agent brief

Abdullaah's turn-based choose-your-path story is being turned into a 3D low-poly,
locked-angle action-adventure in three.js. Read in this order:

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
- The story markdown is canonical. Generate game data from it. Never hand-edit
  `story.json`.
- The story belongs to Abdullaah. Do not rewrite scenes, branches or endings.
- Only use CC0, CC BY or OFL assets. Record every asset in `CREDITS.md` and
  `assets/LICENSES.json`. Do not commit raw downloaded packs.
- Game rules stay pure TypeScript with no three.js import, so they run in Vitest.
- Verify visual work by taking Playwright screenshots and looking at them. Do not
  report a visual feature done from a passing build.
- Run the tests before reporting completion. Commit at the end of each phase and
  push immediately.
- Keep docs describing the current state. History goes in `CHANGELOG.md`.
- Use `python3` for scripts. No emojis, no filler in commit messages or docs.
