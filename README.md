# Fingerflip

[![CI](https://github.com/eddieland/fingerflip/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/eddieland/fingerflip/actions/workflows/ci.yml)

A 3D fingerboarding game for phones, live at <https://fingerflip.eddie.land>. You ride a fingerboard round a bedroom
floor in 2003, and the other places its goals open, seen from almost straight above. Tricks build a combo, a session is two minutes, and every 100 points is
$1 of allowance for the shop's decks, wheels, trucks and grip. The left half of the screen steers; the right thumb taps
to ollie, flicks for a flip trick, and holds to manual or grind. On a keyboard: WASD or the arrows to steer, space to
hold, and IJKL with UONM to flick.

Built with Next.js 16, React 19, TypeScript 7, Tailwind CSS 4 and three.js. Nothing is loaded: every texture is drawn
on a canvas and every sound is synthesised. Deployed on Vercel, which builds a preview of a pull request that has the label `preview`.

It used to be `/sk8` on eddie.land; it moved here so its CI runs in the open.

## Running it

Needs Node 26 (see `.nvmrc`) and pnpm. pnpm 10 or later switches itself to the version `package.json` names in
`packageManager`.

```sh
pnpm install
pnpm dev          # dev server on http://localhost:3000 (add ?hq for full quality and window.sk8)
pnpm typecheck    # type-check without building
pnpm test         # the physics, the goals and the places' unit tests
pnpm sk8 check    # a seeded bot skates every place and fails if the board ends up inside anything
pnpm build        # production build; TypeScript errors fail it
pnpm capture      # after a build: screenshot the game in headless Chromium and check it
```

Keep `pnpm-lock.yaml` in step with `package.json`: CI and Vercel install from the lockfile.

## Layout

| Path | What it holds |
| :--- | :--- |
| `app/page.tsx` | The page: fonts, metadata, and the game |
| `app/icon.svg`, `app/apple-icon.png` | The favicon, and the same mark without rounded corners for iOS |
| `components/sk8/Sk8.tsx` | The screens round the canvas: title, HUD, pause, results, shop, how to play |
| `lib/sk8/` | The game: the places, the physics, the tricks, the renderer, the art and the sound |
| `scripts/sk8.ts` | `pnpm sk8 check` |
| `scripts/capture.ts` | `pnpm capture` |

Everything in the room is made up: no real brand, band, magazine or game appears in it.
