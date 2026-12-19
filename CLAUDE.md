# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Project Overview

Fingerflip, a 3D fingerboarding game for phones, drawn with three.js and served by Next.js 16, React 19, TypeScript 7 and Tailwind CSS 4. Live at https://fingerflip.eddie.land. It was `/sk8` on eddie.land (a private repo) until December 2026 and moved here, public, so its CI runs on free minutes. You ride a fingerboard round a bedroom floor in 2003, seen from almost straight above; tricks build a combo, a session is two minutes (`SESSION_SECONDS`), and every 100 points is $1 of allowance for the shop's decks, wheels, trucks and grip. The left half of the screen steers; the right thumb taps to ollie, flicks for a flip trick, and holds to manual or grind. It saves under `sk8:v1` in `localStorage`. `?hq` holds full render quality and puts the game on `window.sk8` (for screenshots and poking at it)

## Commands

```bash
pnpm install      # Install dependencies
pnpm dev          # Start development server
pnpm build        # Production build
pnpm typecheck    # Type-check without building
pnpm test         # Unit tests (node:test through tsx): every lib/**/*.test.ts
pnpm sk8 check    # Skate the room with a seeded bot and fail if the board ends up inside anything
pnpm capture      # After a build: screenshot the game in headless Chromium and check it (see scripts/capture.ts)
pnpm start        # Start production server
```

**Important:** This project uses pnpm, pinned by `packageManager` in `package.json` (pnpm 10 or later switches itself to that version). Keep `pnpm-lock.yaml` up-to-date before pushing to Vercel. pnpm's settings live in `pnpm-workspace.yaml`, not in `package.json`: the `overrides`, and `allowBuilds`, which must name every dependency with an install script (allowed or not) or the install fails. pnpm also refuses releases less than a day old, so a dependency bump may have to wait a day

## Architecture

- **app/page.tsx** - The one page: the fonts (via `next/font`), metadata (`noindex`, no link preview: the game is unlisted) and a viewport fixed for a game (no pinch zoom, drawn under the notch). `app/layout.tsx` only adds the stylesheet and Vercel Analytics
- **components/sk8/Sk8.tsx** - The game's shell: the screens round the canvas (title, HUD, pause, results, shop, how to play). Whatever changes every frame is written to the DOM through refs, so React only renders when the screen changes
- **lib/sk8/** - The game. Units are 10 cm (the board is 1 long); x is east, z is south (down the screen), a heading of 0 points up the screen. Nothing is loaded: every texture is drawn on a canvas and every sound is synthesised
  - `park.ts` (pure) is the room: `solids` (boxes, wedges, quarter pipes and cylinders, which together are the height field `heightAt` that the board rides) and `rails` (segments to grind, plus the edges of any solid with `edges`). A solid's `look` names the model `world.ts` builds for it, and `gap` gives a bonus for clearing it. A new obstacle is a line here and, for a new look, a case in `world.ts`. The board's height comes from the point under its middle, but what it hits comes from its outline: `wall` says whether a disc of it is pressed into an upright face (one that stands taller than the wheels climb, measured from the ground in front of it, so a ramp meeting a ledge flush is not a wall) and `perch` whether it has come down on an edge. Rails that stand off the floor are `bars`: bodies made from `RAIL_BODY`, in the way but never ground (a pencil is low enough to be ground instead). Leave no gap between two obstacles narrower than the board is wide; the check refuses one
  - `sim.ts` (pure, steppable from a script) is the physics and the combo: rolling either end first, leaving the ground at a lip or a drop, flip tricks as timed rotations (land before one is 72% done and you bail), locking on to a rail from the air when the thumb is held, manuals with a balance limit, banking the combo shortly after a clean landing. Collisions use the board's outline, a row of discs (`DISCS`): `shove` pushes the deepest one out of a wall and moves and turns the board as one rigid thing, so it slides along what it glances and bounces back only from a square hit; a thumb held into a wall steers along it. In the air the same walls stop it, and `clip` makes the underside clack off a rail or a ledge's edge it comes down across (or grind it, with the thumb held) instead of passing through. It reports `events` for the sounds, particles and HUD. It reads no clock and draws its random numbers (how a bailed board tumbles) from its own seed, so the same inputs give the same run: `sim.test.ts` plays scripted thumbs and asserts on the events and the score, and `park.test.ts` covers the height field and the rails. A change to the physics or the room wants a test there. `tricks.ts` is the trick book (flick direction to trick, grind names, ranks); `progress.ts` is the catalogue, the save and what each part does to `Stats`
  - `game.ts` owns the renderer, the loop, the camera and the session clock, and lowers the resolution (then bloom and shadow size) to hold the frame rate. `counters()` is the last frame's draw calls and what is held on the GPU, `state()` where the board is and its score; `pnpm capture` reads both. `controls.ts` is the two thumbs and the keyboard. `world.ts` builds the scene, `board.ts` the board (the same builder makes the big skateboard in the corner), `textures.ts` all the canvas art, `fx.ts` the particles, `audio.ts` the sounds and the pop-punk loop
- **scripts/sk8.ts**: `pnpm sk8 check [sessions]` steps `sim.ts` through seeded sessions of a bot that steers at the obstacles, and fails with the seed and the moment if the board is ever sunk in a wall, under a rail, out of the room, moved further than its speed allows or thrown up by a step. Run it after any change to `park.ts` or `sim.ts`, with a few thousand sessions for a change to the collisions
  - `light.ts`: one directional sun casts the shadows, and `lit()` patches every standard material so the sun is cut by a procedural cookie (windows, blind slats, leaves) and can be holographic foil; a material that skips `lit` ignores the blinds. The patch edits three.js's light loop by string, and throws at load if a three.js upgrade moves it. `post.ts` is the final pass: barrel distortion, fringing, tilt-shift blur, bloom, tone mapping, grain
  - Never use a real brand, band, magazine or game's name or artwork on anything in the room; everything is made up
- **Theme** - Scoped by `.sk8` in `app/globals.css` (`--sk-*`, `sk` colours): skate-mag yellow, red and black, sticker buttons with hard shadows, Sharpie on masking tape, in Anton / Permanent Marker / VT323 (the camcorder's REC counter). The page is fixed to the viewport and cannot scroll or zoom
- **scripts/capture.ts** - `pnpm capture [name]`, the only thing that looks at the canvas. It serves the build (`pnpm build` first), opens each entry of `shots` (the title at a desktop (1440 by 900) and a phone viewport, the shop, and a session played from the keyboard that must bank a kickflip for 100) and writes screenshots to `.captures/` (git-ignored; CI uploads them as the `captures` artifact). A shot fails on a blank canvas, a console error or exception, or passing `CEILINGS` (draw calls, triangles, geometries, textures). It draws in software, so it says what is drawn, never how fast. After changing the scene, run it and open the screenshots. Playwright is pinned exactly: its version picks the browser build

## Configuration Notes

- Node.js 26 (see `.nvmrc`; `engines` in `package.json` tells Vercel)
- TypeScript errors fail the build. TypeScript 7 is the native compiler and has no JS API; Next.js type-checks the build through the `tsc` CLI. ESLint is not set up (Next.js 16 no longer lints during builds)
- Tailwind CSS 4, configured in CSS: there is no `tailwind.config.ts`. `app/globals.css` maps the page variables to colours in `@theme inline` (inline so the page's scope class re-colours the utilities inside it) and restores the two Tailwind 3 defaults the pages rely on (gray-200 borders, a pointer over buttons)
- Deployed on Vercel from `main`, with a preview for every pull request; Vercel builds, so Actions never deploys
- Image optimization disabled (`unoptimized: true`)
- `@vercel/analytics` is in the root layout; `pnpm capture` ignores the console error a local server gives for its script
- CI (`.github/workflows/ci.yml`) installs from the lockfile with `--frozen-lockfile`, then runs `pnpm typecheck`, `pnpm test`, `pnpm sk8 check`, `pnpm build` and `pnpm capture`, and lints the workflows with actionlint and zizmor. `ci-passed` is the one check the ruleset requires: a new job goes in its `needs`
- The repo's settings and rulesets are managed from `eddie-on-gh/github-config` (`repos.yaml`), not by hand
