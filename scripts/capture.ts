/**
 * Looks at what a type check and a build cannot: the game's WebGL canvas. Run with `pnpm capture` after `pnpm build`:
 * it serves the build, opens each shot below in headless Chromium at a desktop and/or a phone viewport, and writes a
 * screenshot of each to .captures/.
 *
 * A shot fails when
 *   - its canvas is blank (one flat colour: nothing was drawn, or the context was lost),
 *   - the page logged an error or threw,
 *   - what the shot plays did not happen (the session must land a kickflip and show its score), or
 *   - a frame costs more than `CEILINGS` allow.
 *
 *   pnpm capture            every shot
 *   pnpm capture shop       only the shots whose name contains "shop"
 *
 * Headless Chromium draws WebGL in software, so this proves what is drawn and how many draw calls it took, never how
 * fast. Open the screenshots after changing a scene: passing only means nothing is broken, not that it looks right.
 */
import { spawn } from "node:child_process"
import { existsSync } from "node:fs"
import { mkdir, rm } from "node:fs/promises"
import path from "node:path"
import { chromium, type Browser, type BrowserContextOptions, type Page } from "playwright"

const PORT = 4173
const ORIGIN = `http://127.0.0.1:${PORT}`
const OUT = path.join(process.cwd(), ".captures")

/** Brightest minus darkest, 0 to 255, of the canvas shrunk to 32 by 32. Below this it is blank. */
const MIN_CONTRAST = 16

/**
 * The most a frame of Fingerflip may cost. Draw calls are what a phone's CPU pays for, so their ceiling is about a
 * tenth above the dearest shot today (the grind, at 219 with the fingers; each run prints the numbers). A new
 * obstacle that passes it wants merging into a mesh that is already there, or the ceiling raising on purpose. The
 * rest have more room: they are here to catch a leak or a runaway loop, not a new book on the floor.
 */
const CEILINGS = { calls: 240, triangles: 20_000, textures: 100, geometries: 130 }

/** The desktop viewport is a 14-inch MacBook Pro's browser window, near enough: wide, and not very tall. */
type View = { name: "desktop" | "phone"; context: BrowserContextOptions }
const DESKTOP: View = { name: "desktop", context: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 } }
const PHONE: View = { name: "phone", context: { viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true } }

type Counters = { calls: number; triangles: number; points: number; geometries: number; textures: number }
type Sk8State = { x: number; z: number; mode: string; speed: number; score: number; grind: string | null; grindPts: number }
type Sk8Window = {
  sk8?: { counters(): Counters; state(): Sk8State; place(x: number, z: number, heading: number): void; hype(): void; boardOnScreen(): { x: number; y: number } }
}

type Shot = {
  name: string
  path: string
  views: View[]
  /** Put the page in the state to photograph, once it is ready. Throw if it cannot get there. */
  act?: (page: Page) => Promise<void>
}

const SK8 = "main.sk8 canvas"

/** A save that has seen the help card and makes no noise, so "Drop in" starts a session at once. */
const SK8_SAVE = JSON.stringify({ v: 1, seenHelp: true, sound: 0, music: 0 })

const shots: Shot[] = [
  { name: "title", path: "/?hq", views: [DESKTOP, PHONE] },
  {
    name: "shop",
    path: "/?hq",
    views: [PHONE],
    async act(page) {
      await page.getByRole("button", { name: "Sk8 shop" }).click()
      await page.waitForTimeout(1000)
    },
  },
  {
    // What changed, for someone who last looked a while ago: a dot on the cassette, nothing loaded before it is opened,
    // no commit hash, and the focus back on the cassette once Escape has closed it.
    name: "tape",
    path: "/?hq",
    views: [DESKTOP, PHONE],
    async act(page) {
      const door = page.getByRole("button", { name: /what's new/ })
      if (await door.locator("[data-dot]").count()) throw new Error("a first visit is told there is something new")
      await page.evaluate(() => localStorage.setItem("sk8:changes", "2026-12-20T00:00:00.000Z"))
      await page.reload()
      await door.locator("[data-dot]").waitFor({ timeout: 60_000 })
      if (await page.evaluate(() => performance.getEntriesByType("resource").some((r) => r.name.endsWith("/changelog.json")))) throw new Error("the tape log loaded before it was opened")
      await door.focus()
      await page.keyboard.press("Enter")
      const log = page.getByRole("dialog")
      await log.locator("li").first().waitFor()
      const hash = (await log.innerText()).match(/\b(?=[0-9a-f]*\d)(?=[0-9a-f]*[a-f])[0-9a-f]{7,40}\b|#\d+/)
      if (hash) throw new Error(`the tape log says ${hash[0]}`)
      await page.keyboard.press("Escape")
      await log.waitFor({ state: "hidden" })
      if (!(await door.evaluate((el) => el === document.activeElement))) throw new Error("closing the tape log did not give the cassette the focus back")
      if (await door.locator("[data-dot]").count()) throw new Error("the dot stayed after the tape log was read")
      // Again for the picture, with something new in it.
      await page.evaluate(() => localStorage.setItem("sk8:changes", "2026-12-20T00:00:00.000Z"))
      await page.reload()
      await door.locator("[data-dot]").waitFor({ timeout: 60_000 })
      await door.click()
      await log.locator("li").first().waitFor()
      await page.waitForTimeout(600)
    },
  },
  {
    // Where to skate next: the places, and what there is to do in the one that is picked.
    name: "spots",
    path: "/?hq",
    views: [PHONE],
    async act(page) {
      await page.getByRole("button", { name: /spots/i }).click()
      await page.getByRole("button", { name: "Skate here" }).waitFor({ timeout: 10_000 })
      await page.waitForTimeout(600)
    },
  },
  {
    // A session played from the keyboard: push off, kickflip, roll away. The thumbs, the sim and the HUD all have to
    // work for the score to read 100.
    name: "play",
    path: "/?hq",
    views: [PHONE],
    async act(page) {
      const state = () => page.evaluate(() => (window as unknown as Sk8Window).sk8!.state())
      const wait = waiter(page)
      await page.getByRole("button", { name: "Drop in" }).click()
      await page.keyboard.down("w")
      await wait("rolling", "window.sk8.state().speed > 3")
      await page.keyboard.press("j")
      await wait("in the air", "window.sk8.state().mode === 'air'")
      await page.keyboard.up("w")
      await wait("kickflip banked", "window.sk8.state().score > 0")
      const { score } = await state()
      if (score !== 100) throw new Error(`a kickflip banked ${score}, not 100`)
      // The HUD counts up to the score.
      await page
        .locator(".sk8-hud")
        .getByText("100", { exact: true })
        .waitFor({ timeout: 10_000 })
        .catch(() => {
          throw new Error("the HUD never showed the score of 100")
        })
    },
  },
  {
    // The `?hand` pilot: one finger drags the board and lets go, then two land on it and lift together for an ollie,
    // banked.
    name: "hand",
    path: "/?hq&hand",
    views: [PHONE],
    async act(page) {
      const wait = waiter(page)
      await page.getByRole("button", { name: "Drop in" }).click()
      // Fingers are pointer events sent to the layer the touches land on. The software renderer takes a different
      // while to draw each frame on each machine, so a finger stepped once a frame would move at whatever speed that
      // gave: on each frame it moves instead for `BURST` ms at `vx` pixels a millisecond, inside one callback so no
      // frame is drawn halfway, and the game always measures the same finger.
      // (Sent as source: tsx names the functions it compiles with a helper the page does not have.)
      const fingers = (moves: { id: number; dx: number; dy: number; vx: number }[], frames: number) =>
        page.evaluate(`new Promise((done) => {
          const BURST = 100
          const moves = ${JSON.stringify(moves)}
          const el = document.querySelector("main.sk8 canvas + div")
          const b = window.sk8.boardOnScreen()
          const r = el.getBoundingClientRect()
          const send = (type, id, x, y) =>
            el.dispatchEvent(new PointerEvent(type, { pointerId: id, clientX: r.left + x, clientY: r.top + y, bubbles: true, cancelable: true, pointerType: "touch" }))
          for (const m of moves) send("pointerdown", m.id, b.x + m.dx, b.y + m.dy)
          let moved = 0
          let n = 0
          const step = () => {
            const t0 = performance.now()
            for (let at = 0; at <= BURST; at += 10) {
              while (performance.now() - t0 < at) {}
              for (const m of moves) send("pointermove", m.id, b.x + m.dx + m.vx * (moved + at), b.y + m.dy)
            }
            moved += BURST
            if (++n < ${frames}) return requestAnimationFrame(step)
            for (const m of moves) send("pointerup", m.id, b.x + m.dx + m.vx * moved, b.y + m.dy)
            done()
          }
          requestAnimationFrame(step)
        })`)
      // One finger pushes the board left (the floor is open that way from the start) and lets go.
      await fingers([{ id: 21, dx: 0, dy: 0, vx: -0.45 }], 6)
      await wait("kicked off by a finger", "window.sk8.state().speed > 1")
      // Two fingers land on it and lift together.
      await fingers(
        [
          { id: 22, dx: 0, dy: -22, vx: 0 },
          { id: 23, dx: 0, dy: 22, vx: 0 },
        ],
        2,
      )
      await wait("an ollie from two fingers", "window.sk8.state().mode === 'air'")
      // Dragged side on, the board turns whichever end is nearer to lead: 25 nose first, 30 for a Fakie Ollie.
      await wait("the ollie banked", "[25, 30].includes(window.sk8.state().score)")
    },
  },
  {
    // Down the ruler: roll at it from its end, ollie, and hold the trick thumb in the air. Photographed mid-grind, in
    // its sparks, with the HUD counting what it pays.
    name: "grind",
    path: "/?hq",
    views: [PHONE],
    async act(page) {
      const wait = waiter(page)
      await page.getByRole("button", { name: "Drop in" }).click()
      // The ruler lies north-south at x = 9, from z = 0.6 to z = 3.6.
      await page.evaluate(() => (window as unknown as Sk8Window).sk8!.place(9, 8, 0))
      await page.keyboard.down("w")
      await wait("rolling at the ruler", "window.sk8.state().z < 5.2")
      await page.keyboard.press("Space")
      await wait("in the air", "window.sk8.state().mode === 'air'")
      await page.keyboard.down("Space")
      await wait("grinding", "window.sk8.state().mode === 'grind'")
      await page.keyboard.up("w")
      await wait("a grind that has paid more than it starts at", "window.sk8.state().grindPts > 120")
      // Pushing up the screen into the lock makes it a Nosegrind.
      await wait("the HUD showing the grind", `/^Nosegrind \\+\\d+$/.test(document.querySelector(".sk8-grind[data-on='1']")?.textContent ?? "")`)
    },
  },
  {
    // The kitchen: up the chopping board and over to the cereal box, which must bank an ollie and the gap for 650, then
    // a grind along the front edge of the counter, photographed with nothing beside it but the floor.
    name: "kitchen",
    path: "/?hq&place=kitchen",
    views: [PHONE, DESKTOP],
    async act(page) {
      const wait = waiter(page)
      await page.getByRole("button", { name: "Drop in" }).click()
      await page.keyboard.down("w")
      await wait("near the top of the chopping board", "window.sk8.state().z < 11.8")
      await page.keyboard.press("Space")
      await wait("in the air", "window.sk8.state().mode === 'air'")
      await wait("the jump to the cereal banked for 650", "window.sk8.state().score === 650")
      await page.evaluate(() => (window as unknown as Sk8Window).sk8!.place(7.9, 14.5, 0))
      await wait("rolling along the edge", "window.sk8.state().z < 13")
      await page.keyboard.press("Space")
      await wait("in the air over the edge", "window.sk8.state().mode === 'air'")
      await page.keyboard.down("Space")
      await wait("grinding the edge", "window.sk8.state().mode === 'grind'")
      await page.keyboard.up("w")
      await wait("a grind that has paid more than it starts at", "window.sk8.state().grindPts > 200")
    },
  },
  {
    // A special from the keyboard: stoked by hand (banking enough combos would take a minute), then two flicks one after
    // the other off the floor. It has to bank for what it pays. The name on the HUD is held still for the photograph.
    name: "special",
    path: "/?hq",
    views: [PHONE],
    async act(page) {
      const wait = waiter(page)
      await page.getByRole("button", { name: "Drop in" }).click()
      await page.keyboard.down("w")
      await wait("rolling", "window.sk8.state().speed > 3")
      await page.evaluate(() => (window as unknown as Sk8Window).sk8!.hype())
      await wait("the meter saying so", `/STOKED/.test(document.querySelector(".sk8-stoke[data-on='1']")?.textContent ?? "")`)
      // The two keys go down with no frame between them to miss: the controls hand the flicks over one at a time.
      await page.keyboard.press("j")
      await page.keyboard.press("l")
      await page.keyboard.up("w")
      await wait(
        "a Thumb War on the HUD",
        `(() => {
          const el = document.querySelector(".sk8-popup[data-special='1']")
          if (!/^Thumb War \\+600$/.test(el?.textContent ?? "")) return false
          for (const a of el.getAnimations()) {
            a.pause()
            a.currentTime = 400
          }
          return true
        })()`,
      )
      await wait("the special banked", "window.sk8.state().score === 600")
      await wait("its goal done", "window.sk8.state().goals.includes('special')")
    },
  },
]

/**
 * Wait in the page until `test` (evaluated there) is true, or throw naming `what` and where the board got to. It waits
 * long, because the game never steps more than 0.05 s a frame: on a slow CI machine a second of it can take 30.
 */
function waiter(page: Page) {
  const state = () => page.evaluate(() => (window as unknown as Sk8Window).sk8!.state())
  return (what: string, test: string) =>
    page.waitForFunction(test, undefined, { timeout: 90_000 }).catch(async () => {
      throw new Error(`the session never got to "${what}": ${JSON.stringify(await state())}`)
    })
}

/** How much the canvas's own pixels vary, read in the frame they were drawn (afterwards a WebGL canvas reads empty). */
function contrastOf(page: Page, selector: string): Promise<number> {
  return page.evaluate(
    (sel) =>
      new Promise<number>((resolve) => {
        requestAnimationFrame(() => {
          const canvas = document.querySelector<HTMLCanvasElement>(sel)
          const ctx = new OffscreenCanvas(32, 32).getContext("2d")
          if (!canvas || !ctx) return resolve(-1)
          ctx.drawImage(canvas, 0, 0, 32, 32)
          const px = ctx.getImageData(0, 0, 32, 32).data
          let dark = 255
          let bright = 0
          for (let i = 0; i < px.length; i += 4) {
            const level = (px[i] + px[i + 1] + px[i + 2]) / 3
            dark = Math.min(dark, level)
            bright = Math.max(bright, level)
          }
          resolve(Math.round(bright - dark))
        })
      }),
    selector,
  )
}

/** What draws WebGL 2 in this browser. The software renderer differs between machines; the log says which this was. */
async function glRenderer(browser: Browser): Promise<string> {
  const page = await browser.newPage()
  const name = await page.evaluate(() => {
    const gl = document.createElement("canvas").getContext("webgl2")
    const info = gl?.getExtension("WEBGL_debug_renderer_info")
    return gl ? String(gl.getParameter(info ? info.UNMASKED_RENDERER_WEBGL : gl.RENDERER)) : "nothing: no WebGL 2"
  })
  await page.close()
  return name
}

async function capture(browser: Browser, shot: Shot, view: View): Promise<string[]> {
  const name = `${shot.name}-${view.name}`
  const problems: string[] = []
  const context = await browser.newContext({ ...view.context, reducedMotion: "no-preference" })
  await context.addInitScript((save) => localStorage.setItem("sk8:v1", save), SK8_SAVE)
  const page = await context.newPage()
  /** Not failures, but printed beside one: a warning is often the reason. */
  const warnings: string[] = []
  page.on("console", (m) => {
    if (m.type() === "warning") warnings.push(m.text().slice(0, 300))
    // Vercel serves its analytics script; a local server has none to give.
    if (m.type() === "error" && !m.location().url.includes("/_vercel/")) problems.push(`console: ${m.text().slice(0, 300)}`)
  })
  page.on("pageerror", (e) => problems.push(`threw: ${String(e).slice(0, 300)}`))
  try {
    await page.goto(ORIGIN + shot.path, { waitUntil: "load" })
    // The game says it is drawing by putting itself on the window.
    await page.waitForFunction(() => "sk8" in window, undefined, { timeout: 60_000 })
    await page.getByRole("button", { name: "Drop in" }).waitFor({ timeout: 60_000 })
    await page.waitForTimeout(1500)
    await shot.act?.(page)

    const contrast = await contrastOf(page, SK8)
    if (contrast < MIN_CONTRAST) problems.push(`blank canvas: contrast ${contrast}, expected at least ${MIN_CONTRAST}`)
    const c = await page.evaluate(() => (window as unknown as Sk8Window).sk8!.counters())
    for (const key of ["calls", "triangles", "geometries", "textures"] as const) {
      if (c[key] > CEILINGS[key]) problems.push(`${key}: ${c[key]}, over the ceiling of ${CEILINGS[key]}`)
    }
    if (c.calls === 0) problems.push("no draw calls: nothing was rendered")
    const numbers = `contrast ${contrast}, ${c.calls} draw calls, ${c.triangles} triangles, ${c.geometries} geometries, ${c.textures} textures`
    console.log(`${problems.length ? "FAIL" : "ok  "} ${name}: ${numbers}`)
  } catch (e) {
    problems.push(e instanceof Error ? e.message.split("\n")[0] : String(e))
    console.log(`FAIL ${name}`)
  }
  await page.screenshot({ path: path.join(OUT, `${name}.png`), timeout: 90_000 }).catch(() => problems.push("no screenshot could be taken"))
  for (const w of problems.length ? [...new Set(warnings)].slice(0, 12) : []) console.log(`     warning: ${w}`)
  await context.close()
  return problems.map((p) => `${name}: ${p}`)
}

/** `next start` on the build, resolved once it answers. */
async function serve() {
  if (!existsSync(".next/BUILD_ID")) {
    console.error("There is no build to look at. Run `pnpm build` first.")
    process.exit(1)
  }
  const server = spawn(path.join("node_modules", ".bin", "next"), ["start", "-p", String(PORT), "-H", "127.0.0.1"], { stdio: ["ignore", "ignore", "inherit"] })
  let gone = false
  server.on("exit", () => (gone = true))
  for (let i = 0; i < 120; i++) {
    if (gone) break
    const up = await fetch(ORIGIN + "/", { redirect: "manual" }).then(
      (r) => r.status < 500,
      () => false,
    )
    if (up) return server
    await new Promise((r) => setTimeout(r, 250))
  }
  server.kill()
  console.error(`The build would not serve on port ${PORT}.`)
  process.exit(1)
}

const only = process.argv[2]
const wanted = shots.filter((s) => !only || s.name.includes(only))
if (!wanted.length) {
  console.error(`No shot's name contains "${only}". The shots are: ${shots.map((s) => s.name).join(", ")}`)
  process.exit(1)
}

async function main() {
  const server = await serve()
  // Software WebGL everywhere, so a run here and a run in CI draw the same way.
  const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] })
  const failures: string[] = []
  try {
    console.log(`WebGL 2 is drawn by: ${await glRenderer(browser)}`)
    await rm(OUT, { recursive: true, force: true })
    await mkdir(OUT, { recursive: true })
    for (const shot of wanted) for (const view of shot.views) failures.push(...(await capture(browser, shot, view)))
  } finally {
    await browser.close()
    server.kill()
  }

  if (failures.length) {
    console.error(`\n${failures.length} problem(s):\n${failures.join("\n")}`)
    process.exit(1)
  }
  console.log(`\nAll captures passed. The screenshots are in .captures/`)
}

void main()
