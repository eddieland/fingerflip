# AGENTS.md

Fingerflip, a 3D fingerboarding game for phones at <https://fingerflip.eddie.land>, drawn with three.js inside a Next.js page (React, TypeScript, Tailwind). Vercel deploys `main`.

## Commands

Node 26 (`.nvmrc`), pnpm pinned by `packageManager`.

```bash
pnpm install
pnpm dev                     # http://localhost:3000; ?hq: full quality and the game on window.sk8; ?hq&place=kitchen: start there
pnpm typecheck
pnpm test                    # every lib/**/*.test.ts
pnpm exec tsx --tsconfig tsconfig.json --test lib/sk8/sim.test.ts    # one file
pnpm sk8 check               # a seeded bot skates every place; fails if the board ends up inside anything
pnpm sk8 check 2000 kitchen  # that many sessions, one place
pnpm build                   # also fails on a type error
pnpm capture                 # after a build: every shot in headless Chromium, to .captures/
pnpm capture kitchen         # the shots with that in their name
```

There is no linter. `pnpm capture` needs `pnpm exec playwright install chromium` once; Playwright is pinned exactly, because its version picks the browser.

A dependency change keeps `pnpm-lock.yaml` in step, and names every dependency with an install script in `allowBuilds` (`pnpm-workspace.yaml`), allowed or not. pnpm refuses releases less than a day old, so a bump may have to wait.

## How to work

- Work on a branch and open a pull request; never push to `main`. One concern per pull request, kept small.
- Pull requests are squash-merged, so the title becomes the commit on `main`, and players read it on the title screen's tape (the changelog). **Title every pull request in words a player can read**, and start one a player never sees with `chore:`, `ci:`, `docs:`, `test:`, `refactor:` or `build:`, which leaves it out. Where a title does not speak to a player, `changelog.json` says it better by pull request number, or `null` leaves it out; an entry can be written before its pull request merges. No commit hash is ever shown.
- Before you open one, run `pnpm typecheck && pnpm test && pnpm sk8 check && pnpm build`. Say in it what changed, how you checked it and what you could not check, such as how it feels on a phone.
- Open it as a draft. A fresh reviewer (an agent that did not write it) reads the diff, and its findings are settled, before it merges. Leave merging to Eddie unless he says otherwise.
- **Vercel builds a preview only when a pull request asks for one**, with the label `preview`: `gh api repos/eddieland/fingerflip/issues/<number>/labels -f 'labels[]=preview'`. Ask when Eddie should look at or play something, not for your own checks. The address is on the pull request about a minute later. The same label again gives the newest commit. Open the address yourself before you give it to anyone. Nothing happens while there is a merge conflict: solve it, take the label off, put it on again.
- Record in the repository what a future session needs (a decision, a trap, a measurement): nothing else is kept.
- After a change to what is drawn, run `pnpm capture`, the only thing that looks at the canvas, and open the screenshots. It draws in software, so it says what is drawn, never how fast.
- A change to the physics or a room gets a test in `sim.test.ts` or `park.test.ts`. After any change to `park.ts` or `sim.ts` run `pnpm sk8 check`, with a few thousand sessions for a change to the collisions.
- A new CI job goes in the `needs` of `ci-passed`, the one required check. The repository's settings and rulesets are managed as code in another repository, not by hand.

## Rules

- **Never use a real brand, band, magazine or game's name or artwork** on anything in the room. Everything is made up.
- The game is unlisted: keep its `noindex` and its missing link preview.
- Nothing is loaded: every texture is drawn on a canvas and every sound is synthesised.
- `sim.ts`, `park.ts`, `goals.ts`, `hand.ts` and `places/` are pure. The sim reads no clock and draws its random numbers from its own seed, so the same inputs give the same run.
- It should feel like a toy flicked across a floor, not a vehicle.
- The save is `sk8:v1` in `localStorage`, in every player's browser: an older one must still open (`places.test.ts`).
- What changes every frame (score, clock, meters) is written to the DOM through refs, never through React state.
- Leave no gap between two obstacles narrower than the board is wide.
- Measure before raising `BUFFER` (`sim.ts`): at 0.1 s it made ordinary play score 40 times as much.
- `light.ts` edits three.js's light loop by string and throws at load if a three.js upgrade moves it. A material that skips `lit` ignores the light through the window, and one that outlives a change of place goes through `relight`.
- The page is fixed to the viewport: it cannot scroll or zoom.

## Where to look

- How the physics, tricks, combos, goals, light, camera and captures work, before you change one: `docs/architecture.md`.
- **To add a place**: the steps are in `docs/architecture.md` under that name, and `places.test.ts` holds a place to its rules.
- How the game plays: `README.md`.
