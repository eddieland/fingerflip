"use client"

// Fingerflip's shell: the screens around the canvas (title, HUD, pause,
// results, spots, shop, how to play). The game in lib/sk8/game.ts draws and plays;
// this shows what it reports. Numbers that change every frame are written
// straight to the DOM through refs, so React only renders when a screen changes.

import { useCallback, useEffect, useRef, useState, type CSSProperties } from "react"
import { Tape } from "@/components/sk8/Tape"
import type { Game, Hud, SessionResult } from "@/lib/sk8/game"
import { placeById, places } from "@/lib/sk8/places"
import { afterGoal, afterSession, freshSave, goalsDone, goalsTotal, GOAL_PAY, isOpen, loadSave, parts, slots, statBars, storeSave, type Part, type Save, type Slot } from "@/lib/sk8/progress"
import type { Fonts } from "@/lib/sk8/textures"
import { flickTricks, isSpecial, rankFor, specials, type Flick } from "@/lib/sk8/tricks"

type Screen = "loading" | "error" | "title" | "play" | "paused" | "results" | "spots" | "shop" | "help"

const fmt = (n: number) => Math.round(n).toLocaleString("en-US")
const ARROWS: Record<Flick, string> = { ul: "↖", u: "↑", ur: "↗", l: "←", r: "→", dl: "↙", d: "↓", dr: "↘" }
const clock = (s: number) => `${Math.floor(Math.ceil(s) / 60)}:${String(Math.ceil(s) % 60).padStart(2, "0")}`

function replay(el: HTMLElement | null, cls: string) {
  if (!el) return
  el.classList.remove(cls)
  void el.offsetWidth
  el.classList.add(cls)
}

/** `newest` is when the game last changed, for the tape log (lib/changelog.ts). */
export function Sk8({ fonts, newest }: { fonts: Fonts; newest: string }) {
  const [screen, setScreen] = useState<Screen>("loading")
  const [save, setSave] = useState<Save>(freshSave)
  const [result, setResult] = useState<(SessionResult & { bucks: number; best: boolean; opened: string[] }) | null>(null)
  const [slot, setSlot] = useState<Slot>("deck")
  /** The place whose card is open, and whether one is being built. */
  const [look, setLook] = useState(places[0].id)
  const [moving, setMoving] = useState(false)
  const [back, setBack] = useState<Screen>("title")
  const [hint, setHint] = useState(false)
  /** The `?hand` pilot: fingers on the board, not two thumbs. Read after the page is up (the server never sees the URL). */
  const [hand, setHand] = useState(false)
  useEffect(() => setHand(new URLSearchParams(location.search).has("hand")), [])
  // The title screen keeps the volume sliders behind a speaker button, folded away until it is tapped.
  const [mixer, setMixer] = useState(false)

  const game = useRef<Game | null>(null)
  const saveRef = useRef(save)
  /** The save as the session started, to say what it opened. */
  const before = useRef(save)
  /** The screen as it is now, for whatever finishes later. */
  const screenRef = useRef(screen)
  screenRef.current = screen
  const canvas = useRef<HTMLCanvasElement>(null)
  const touch = useRef<HTMLDivElement>(null)
  const stick = useRef<HTMLDivElement>(null)
  const knob = useRef<HTMLDivElement>(null)
  const thumb = useRef<HTMLDivElement>(null)
  const arrow = useRef<HTMLDivElement>(null)
  const scoreEl = useRef<HTMLDivElement>(null)
  const timeEl = useRef<HTMLSpanElement>(null)
  const comboBox = useRef<HTMLDivElement>(null)
  const comboEl = useRef<HTMLDivElement>(null)
  const comboPts = useRef<HTMLDivElement>(null)
  const meterBox = useRef<HTMLDivElement>(null)
  const meterFill = useRef<HTMLDivElement>(null)
  const grindEl = useRef<HTMLDivElement>(null)
  const holdEl = useRef<HTMLDivElement>(null)
  const stokeBox = useRef<HTMLDivElement>(null)
  const stokeFill = useRef<HTMLDivElement>(null)
  const stokeText = useRef<HTMLSpanElement>(null)
  const popEl = useRef<HTMLDivElement>(null)
  const bankEl = useRef<HTMLDivElement>(null)
  const bailEl = useRef<HTMLDivElement>(null)
  const goalEl = useRef<HTMLDivElement>(null)
  const mixerEl = useRef<HTMLDivElement>(null)
  const shown = useRef({ score: -1, time: "", combo: "", pts: "", meter: -2, grind: "-", hold: true, stoke: -1, stoked: true })

  const commit = useCallback((next: Save) => {
    const kept = storeSave(next)
    saveRef.current = kept
    setSave(kept)
  }, [])

  // Build the game once the fonts its textures are drawn with have arrived.
  useEffect(() => {
    let dead = false
    let made: Game | null = null
    const loaded = loadSave()
    // `?place=` starts somewhere, open or not, for the screenshots.
    const query = new URLSearchParams(location.search)
    const asked = places.find((p) => query.has("hq") && p.id === query.get("place"))
    if (asked) loaded.place = asked.id
    saveRef.current = loaded
    setSave(loaded)
    setLook(loaded.place)
    const html = document.documentElement
    const prev = html.style.overscrollBehavior
    html.style.overscrollBehavior = "none"

    const hud = (h: Hud) => {
      const s = shown.current
      if (h.score !== s.score) {
        s.score = h.score
        if (scoreEl.current) scoreEl.current.textContent = fmt(h.score)
      }
      const t = h.overtime ? "LAST TRICK!" : clock(h.time)
      if (t !== s.time) {
        s.time = t
        if (timeEl.current) {
          timeEl.current.textContent = t
          timeEl.current.dataset.low = h.overtime || h.time < 10 ? "1" : ""
        }
      }
      if (h.combo !== s.combo) {
        s.combo = h.combo
        const list = h.combo.split(" + ")
        if (comboEl.current) comboEl.current.textContent = list.length > 5 ? `… + ${list.slice(-5).join(" + ")}` : h.combo
        if (comboBox.current) comboBox.current.style.opacity = h.mult ? "1" : "0"
      }
      const p = h.mult ? `${fmt(h.comboPts)} × ${h.mult}` : ""
      if (p !== s.pts) {
        s.pts = p
        if (comboPts.current) comboPts.current.textContent = p
      }
      const m = h.meter < 0 ? -1 : Math.round(h.meter * 100)
      if (m !== s.meter) {
        s.meter = m
        if (meterBox.current) meterBox.current.style.opacity = m < 0 ? "0" : "1"
        if (meterFill.current) {
          meterFill.current.style.transform = `scaleX(${Math.max(0, m) / 100})`
          meterFill.current.dataset.hot = m > 70 ? "1" : ""
        }
      }
      const stoke = Math.round(h.stoke * 100)
      if (stoke !== s.stoke) {
        s.stoke = stoke
        if (stokeFill.current) stokeFill.current.style.transform = `scaleX(${stoke / 100})`
      }
      if (h.stoked !== s.stoked) {
        s.stoked = h.stoked
        if (stokeBox.current) stokeBox.current.dataset.on = h.stoked ? "1" : ""
        if (stokeText.current) stokeText.current.textContent = h.stoked ? "STOKED!" : "STOKE"
      }
      if (h.grind !== s.grind) {
        s.grind = h.grind
        if (grindEl.current) {
          grindEl.current.textContent = h.grind
          grindEl.current.dataset.on = h.grind ? "1" : ""
        }
      }
      if (h.hold !== s.hold) {
        s.hold = h.hold
        if (holdEl.current) holdEl.current.dataset.on = h.hold ? "1" : ""
      }
    }

    /** A strip of tape under the score: a goal done, an item found. One at a time, and none of them missed. */
    const notes: [string, string][] = []
    let noting: ReturnType<typeof setTimeout> | null = null
    let told = 0
    const showNote = () => {
      const el = goalEl.current
      const next = notes.shift()
      noting = null
      if (!el || !next) return
      ;[el.textContent, el.dataset.kind] = next
      replay(el, "sk8-note-in")
      noting = setTimeout(showNote, notes.length ? 1300 : 1900)
    }
    const note = (text: string, kind = "") => {
      notes.push([text, kind])
      if (!noting) showNote()
    }

    ;(async () => {
      try {
        const [{ Game }] = await Promise.all([
          import("@/lib/sk8/game"),
          // A font that fails to arrive only costs the textures their lettering style.
          ...[fonts.head, fonts.marker, fonts.mono].map((f) => document.fonts.load(`32px ${f}`, "SK8 03").catch(() => null)),
        ])
        if (dead || !canvas.current || !touch.current || !stick.current || !knob.current || !thumb.current || !arrow.current) return
        // Let the loading card paint before the long task of drawing every texture.
        await new Promise((r) => requestAnimationFrame(() => setTimeout(r, 30)))
        if (dead) return
        made = new Game(canvas.current, touch.current, { stick: stick.current, knob: knob.current, thumb: thumb.current, arrow: arrow.current }, fonts, loaded.equipped, placeById(loaded.place), goalsDone(loaded, loaded.place), {
          hud,
          trick(name, pts) {
            if (popEl.current) {
              popEl.current.textContent = `${name} +${fmt(pts)}`
              popEl.current.dataset.special = isSpecial(name) ? "1" : ""
              replay(popEl.current, "sk8-pop")
            }
          },
          bank(pts, mult) {
            if (bankEl.current) {
              bankEl.current.textContent = `+${fmt(pts)}`
              bankEl.current.dataset.big = mult >= 4 ? "1" : ""
              replay(bankEl.current, "sk8-bank")
            }
          },
          // What to do about it is only news the first few times; the meter and the noise say the rest.
          stoked: () => {
            if (told++ < 3) note("Stoked! Flick two ways fast", "stoked")
          },
          bail(lost, fell) {
            if (bailEl.current) {
              const word = fell ? "TIMBER!" : "BAIL!"
              bailEl.current.textContent = lost > 0 ? `${word} −${fmt(lost)}` : word
              replay(bailEl.current, "sk8-stamp")
            }
          },
          goal(g) {
            commit(afterGoal(saveRef.current, saveRef.current.place, g.id))
            note(`✓ ${g.text}`, "goal")
          },
          item: (got, of) => {
            const [one, many] = placeById(saveRef.current.place).itemName
            if (got < of) note(`${got} of ${of} ${of === 1 ? one : many}`)
          },
          secret: (name) => note(`Secret spot: ${name}`, "goal"),
          sessionEnd(r) {
            const old = saveRef.current
            const next = afterSession(old, r)
            commit(next)
            const opened = places.filter((p) => isOpen(next, p) && !isOpen(before.current, p)).map((p) => p.name)
            setResult({ ...r, bucks: next.bucks - old.bucks + r.goals.length * GOAL_PAY, best: r.score > (old.bests[r.place] ?? 0), opened })
            setScreen("results")
          },
        })
        made.audio.set(loaded.sound, loaded.music)
        made.pauseRequested = () => {
          made?.setMode("paused")
          setScreen("paused")
        }
        game.current = made
        setScreen("title")
      } catch (err) {
        console.error(err)
        if (!dead) setScreen("error")
      }
    })()

    return () => {
      dead = true
      if (noting) clearTimeout(noting)
      html.style.overscrollBehavior = prev
      made?.dispose()
      game.current = null
    }
  }, [fonts, commit])

  const play = () => {
    const g = game.current
    if (!g) return
    g.audio.unlock()
    shown.current = { score: -1, time: "", combo: "", pts: "", meter: -2, grind: "-", hold: true, stoke: -1, stoked: true }
    if (comboBox.current) comboBox.current.style.opacity = "0"
    if (!saveRef.current.seenHelp) {
      commit({ ...saveRef.current, seenHelp: true })
      setBack("play")
      setScreen("help")
      return
    }
    before.current = saveRef.current
    g.startSession()
    // The pilot's gestures are new to everyone: say them every session.
    setHint(saveRef.current.sessions < 2 || hand)
    setScreen("play")
  }

  const go = (to: Screen) => {
    const g = game.current
    if (!g) return
    g.audio.unlock()
    if (to === "title" || to === "spots") {
      g.leaveSession()
      g.setMode("menu")
    } else if (to === "shop") {
      g.leaveSession()
      g.setMode("shop", slot)
    } else if (to === "paused") g.setMode("paused")
    else if (to === "play") g.setMode("play")
    setScreen(to)
  }

  /** Go to a place, if it is open: it takes a moment to build, so the card says so first. */
  const travel = (id: string, then: () => void) => {
    const g = game.current
    const s = saveRef.current
    const place = placeById(id)
    if (!g || moving || !isOpen(s, place)) return
    g.audio.unlock()
    if (s.place === id) {
      then()
      return
    }
    setMoving(true)
    requestAnimationFrame(() =>
      setTimeout(() => {
        try {
          g.setPlace(place, goalsDone(saveRef.current, id))
          commit({ ...saveRef.current, place: id })
          // Unless they have gone back while it was being built.
          if (screenRef.current === "spots") then()
        } catch (err) {
          console.error(err)
          setScreen("error")
        } finally {
          setMoving(false)
        }
      }, 30),
    )
  }

  const closeHelp = () => {
    if (back === "play") play()
    else go(back)
  }

  // A slider moves the volume as it is dragged; the effects one also plays a
  // blip now and then, so there is something to judge the level by.
  const lastBlip = useRef(0)
  const setVolume = (key: "sound" | "music", v: number) => {
    const next = { ...saveRef.current, [key]: v }
    commit(next)
    const audio = game.current?.audio
    if (!audio) return
    audio.unlock()
    audio.set(next.sound, next.music)
    const now = performance.now()
    if (key === "sound" && now - lastBlip.current > 140) {
      lastBlip.current = now
      audio.tick(Math.round(v * 8))
    }
  }

  const pick = (p: Part) => {
    const g = game.current
    const s = saveRef.current
    if (!g) return
    if (s.owned.includes(p.id)) {
      const next = { ...s, equipped: { ...s.equipped, [p.slot]: p.id } }
      commit(next)
      g.equip(next.equipped)
      return
    }
    if (s.bucks < p.price) {
      g.audio.nope()
      return
    }
    const next = { ...s, bucks: s.bucks - p.price, owned: [...s.owned, p.id], equipped: { ...s.equipped, [p.slot]: p.id } }
    commit(next)
    g.equip(next.equipped)
    g.audio.buy()
  }

  const showSlot = (id: Slot) => {
    setSlot(id)
    game.current?.setMode("shop", id)
  }

  // Escape or P pauses; the first touch of a session hides the thumb hints.
  useEffect(() => {
    if (screen !== "play") return
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape" || e.key.toLowerCase() === "p") go("paused")
    }
    window.addEventListener("keydown", key)
    const t = setTimeout(() => setHint(false), 7000)
    return () => {
      window.removeEventListener("keydown", key)
      clearTimeout(t)
    }
  }, [screen])

  // The folded-out sliders close on a tap anywhere else, on Escape, and whenever the screen changes.
  useEffect(() => {
    if (!mixer) return
    const away = (e: PointerEvent) => {
      if (!mixerEl.current?.contains(e.target as Node)) setMixer(false)
    }
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMixer(false)
    }
    window.addEventListener("pointerdown", away)
    window.addEventListener("keydown", key)
    return () => {
      window.removeEventListener("pointerdown", away)
      window.removeEventListener("keydown", key)
    }
  }, [mixer])
  useEffect(() => setMixer(false), [screen])

  const playing = screen === "play"
  const here = placeById(save.place)
  const shownPlace = placeById(look)
  const total = goalsTotal(save)
  const goalList = (id: string, now: string[] = []) => {
    const done = goalsDone(save, id)
    return (
      <ul className="sk8-goals">
        {placeById(id).goals.map((g) => (
          <li key={g.id} data-done={done.includes(g.id) || undefined} data-new={now.includes(g.id) || undefined}>
            {g.text}
          </li>
        ))}
      </ul>
    )
  }
  const silent = save.sound === 0 && save.music === 0
  const volumes = (
    <div className="sk8-volume">
      {(
        [
          ["sound", "SFX"],
          ["music", "BAND"],
        ] as const
      ).map(([key, label]) => (
        <label key={key}>
          <span>{label}</span>
          <input
            type="range"
            min={0}
            max={100}
            step={5}
            value={Math.round(save[key] * 100)}
            style={{ "--v": `${save[key] * 100}%` } as CSSProperties}
            aria-valuetext={save[key] > 0 ? `${Math.round(save[key] * 100)}%` : "off"}
            onChange={(e) => setVolume(key, Number(e.currentTarget.value) / 100)}
          />
          <output className="sk8-mono">{save[key] > 0 ? Math.round(save[key] * 100) : "OFF"}</output>
        </label>
      ))}
    </div>
  )

  return (
    <main className="sk8">
      <canvas ref={canvas} className="absolute inset-0 h-full w-full" aria-label={`A fingerboard: ${here.name}`} />
      <div ref={touch} className="absolute inset-0" style={{ touchAction: "none" }}>
        <div ref={stick} className="sk8-stick">
          <div ref={knob} className="sk8-knob" />
        </div>
        <div ref={thumb} className="sk8-thumb">
          <div ref={arrow} className="sk8-arrow" />
        </div>
      </div>

      {/* The HUD: always mounted so the game can write to it, shown only in play. */}
      <div className="sk8-hud" style={{ opacity: playing || screen === "paused" ? 1 : 0 }} aria-hidden={!playing}>
        <div className="absolute left-3 top-2">
          <div className="sk8-mono text-[15px] leading-none text-sk-tape">SCORE</div>
          <div ref={scoreEl} className="sk8-head sk8-ink text-[40px] leading-none">
            0
          </div>
          <div ref={stokeBox} className="sk8-stoke">
            <div ref={stokeFill} className="sk8-stoke-fill" />
            <span ref={stokeText} className="sk8-mono">
              STOKE
            </span>
          </div>
        </div>
        <div className="absolute right-3 top-2 flex items-start gap-3">
          <div className="sk8-mono text-right text-[26px] leading-none">
            <span className="sk8-rec" /> REC
            <br />
            <span ref={timeEl} className="sk8-time">
              2:00
            </span>
          </div>
          <button type="button" className="sk8-chip pointer-events-auto !px-3 !text-[20px]" aria-label="Pause" onClick={() => go("paused")}>
            II
          </button>
        </div>
        <div ref={popEl} className="sk8-popup sk8-head sk8-ink" />
        <div ref={bankEl} className="sk8-banked sk8-head sk8-ink" />
        <div ref={bailEl} className="sk8-bail sk8-head" />
        <div ref={goalEl} className="sk8-note" role="status" />
        <div ref={grindEl} className="sk8-grind sk8-head sk8-ink" />
        <div ref={holdEl} className="sk8-hold sk8-head">
          HOLD!
          <small className="sk8-mono">to grind</small>
        </div>
        <div ref={meterBox} className="sk8-meter" style={{ opacity: 0 }}>
          <div ref={meterFill} className="sk8-meter-fill" />
          <span className="sk8-mono">BALANCE</span>
        </div>
        <div ref={comboBox} className="sk8-combo" style={{ opacity: 0 }}>
          <div ref={comboPts} className="sk8-head sk8-ink text-[30px] leading-none text-sk-tape" />
          <div ref={comboEl} className="mt-1 text-[15px] leading-tight" />
        </div>
        {hint && playing && hand && (
          <div className="sk8-hint left-1/2 w-[84%] max-w-sm -translate-x-1/2">
            FINGERS ON THE BOARD
            <small>drag &amp; let go to kick · two down, lift both to ollie · swipe to flip · touch in the air to grind</small>
          </div>
        )}
        {hint && playing && !hand && (
          <>
            <div className="sk8-hint left-[8%]">
              STEER
              <small>drag · swipe to kick</small>
            </div>
            <div className="sk8-hint right-[8%]">
              TRICKS
              <small>tap · flick · hold</small>
            </div>
          </>
        )}
      </div>

      {screen === "loading" && (
        <div className="sk8-screen items-center justify-center bg-sk-ink">
          <div className="sk8-head sk8-title text-[64px]">LOADING</div>
          <p className="mt-3 text-[18px] text-sk-paper/80">blowing on the cartridge…</p>
        </div>
      )}

      {screen === "error" && (
        <div className="sk8-screen items-center justify-center bg-sk-ink px-8 text-center">
          <div className="sk8-head sk8-title text-[56px]">BUMMER</div>
          <p className="mt-4 max-w-sm text-[18px]">This browser couldn&apos;t start WebGL 2, so the board stays in the backpack. Try a newer phone or browser.</p>
        </div>
      )}

      {screen === "title" && (
        <div className="sk8-screen justify-between">
          <header className="px-5 pt-6 text-center">
            <div className="flex justify-between">
              <Tape newest={newest} />
              <div ref={mixerEl} className="relative ml-auto">
                <button
                  type="button"
                  className="sk8-chip flex items-center gap-1.5 !px-2.5"
                  aria-expanded={mixer}
                  aria-controls="sk8-mixer"
                  aria-label="Volume"
                  onClick={() => setMixer((m) => !m)}
                >
                  <svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="square">
                    <path d="M3 9h4l5-4v14l-5-4H3z" fill="currentColor" strokeLinejoin="round" />
                    {silent ? <path d="M16 9l5 6m0-6l-5 6" /> : <path d="M16 8.5a5 5 0 0 1 0 7M19 5.5a9 9 0 0 1 0 13" />}
                  </svg>
                  {silent ? "OFF" : "VOL"}
                </button>
                {mixer && (
                  <div id="sk8-mixer" className="sk8-mixer absolute right-0 top-full z-10 mt-2">
                    {volumes}
                  </div>
                )}
              </div>
            </div>
            <h1 className="sk8-head sk8-title mt-3 text-[clamp(64px,23vw,128px)] leading-[0.82]">
              Finger
              <br />
              <span>flip</span>
            </h1>
            <p className="sk8-tag mt-4 inline-block text-[17px]">{here.tag}</p>
          </header>
          <footer className="sk8-panel">
            <div className="flex items-end justify-between gap-3 sk8-mono text-[20px] leading-none">
              <span>
                HI-SCORE <b className="text-sk-tape">{fmt(save.bests[here.id] ?? 0)}</b>
              </span>
              <span>
                ALLOWANCE <b className="text-sk-slime">${fmt(save.bucks)}</b>
              </span>
            </div>
            <button type="button" className="sk8-btn sk8-btn-hot mt-4 w-full text-[40px]" onClick={play}>
              Drop in
            </button>
            <button
              type="button"
              className="sk8-spot mt-3"
              onClick={() => {
                setLook(here.id)
                go("spots")
              }}
            >
              <span className="sk8-head text-[22px] leading-none">{here.name}</span>
              <span className="sk8-mono text-[18px] leading-none">
                {goalsDone(save, here.id).length}/{here.goals.length} GOALS · SPOTS ▸
              </span>
            </button>
            <div className="mt-3 grid grid-cols-2 gap-3">
              <button type="button" className="sk8-btn text-[24px]" onClick={() => go("shop")}>
                Sk8 shop
              </button>
              <button
                type="button"
                className="sk8-btn sk8-btn-paper text-[24px]"
                onClick={() => {
                  setBack("title")
                  setScreen("help")
                }}
              >
                How 2 play
              </button>
            </div>
          </footer>
        </div>
      )}

      {screen === "paused" && (
        <div className="sk8-screen sk8-tall items-center bg-black/70 px-6">
          <div className="sk8-head sk8-title mt-auto text-[72px]">Paused</div>
          <p className="mb-3 mt-1 text-[17px]">mom is calling. hold on.</p>
          <div className="sk8-card mb-4 w-full max-w-xs !p-3">{goalList(here.id)}</div>
          <div className="mb-auto flex w-full max-w-xs flex-col gap-3 pb-3">
            <button type="button" className="sk8-btn sk8-btn-hot text-[30px]" onClick={() => go("play")}>
              Keep skating
            </button>
            <div className="grid grid-cols-2 gap-3">
              <button type="button" className="sk8-btn text-[22px]" onClick={play}>
                Start over
              </button>
              <button
                type="button"
                className="sk8-btn text-[22px]"
                onClick={() => {
                  setBack("paused")
                  setScreen("help")
                }}
              >
                How 2 play
              </button>
            </div>
            <button type="button" className="sk8-btn sk8-btn-paper text-[22px]" onClick={() => go("title")}>
              Quit
            </button>
            <div className="mt-2 flex justify-center">{volumes}</div>
          </div>
        </div>
      )}

      {screen === "results" && result && (
        <div className="sk8-screen justify-end">
          <div className="sk8-panel sk8-in">
            <div className="sk8-hazard" />
            <h2 className="sk8-head sk8-title mt-3 text-[54px] leading-none">Bell rang!</h2>
            {result.best && result.score > 0 && <div className="sk8-stamp-still sk8-head">NEW HI-SCORE</div>}
            <dl className="sk8-mono mt-3 grid grid-cols-[1fr_auto] gap-x-4 text-[24px] leading-tight">
              <dt>SESSION</dt>
              <dd className="text-right text-sk-tape">{fmt(result.score)}</dd>
              <dt>BEST COMBO</dt>
              <dd className="text-right">{fmt(result.bestCombo)}</dd>
              <dt>TRICKS LANDED</dt>
              <dd className="text-right">{result.tricks}</dd>
              <dt>ALLOWANCE</dt>
              <dd className="text-right text-sk-slime">+${fmt(result.bucks)}</dd>
            </dl>
            <p className="mt-3 text-[19px]">
              You skate like a <span className="sk8-tag">{rankFor(result.score)}</span>
            </p>
            {result.goals.length > 0 && (
              <ul className="sk8-goals mt-3">
                {result.goals.map((g) => (
                  <li key={g.id} data-done data-new>
                    {g.text}
                  </li>
                ))}
              </ul>
            )}
            {result.opened.map((name) => (
              <p key={name} className="sk8-tag mt-3 text-[18px]">
                New spot open: {name}!
              </p>
            ))}
            <button type="button" className="sk8-btn sk8-btn-hot mt-4 w-full text-[34px]" onClick={play}>
              One more run
            </button>
            <div className="mt-3 grid grid-cols-3 gap-3">
              <button type="button" className="sk8-btn text-[22px]" onClick={() => go("spots")}>
                Spots
              </button>
              <button type="button" className="sk8-btn text-[22px]" onClick={() => go("shop")}>
                Shop
              </button>
              <button type="button" className="sk8-btn sk8-btn-paper text-[22px]" onClick={() => go("title")}>
                Title
              </button>
            </div>
          </div>
        </div>
      )}

      {screen === "spots" && (
        <div className="sk8-screen sk8-tall">
          <header className="flex items-start justify-between px-4 pt-4">
            <button type="button" className="sk8-chip" onClick={() => go("title")}>
              ← BACK
            </button>
            <div className="sk8-mono text-right text-[24px] leading-none">
              GOALS DONE
              <br />
              <b className="text-[34px] text-sk-tape">{total}</b>
            </div>
          </header>
          <div className="sk8-panel !mt-auto !pb-4">
            <div className="sk8-spots" role="tablist" aria-label="Places to skate">
              {places.map((p) => {
                const open = isOpen(save, p)
                return (
                  <button key={p.id} type="button" role="tab" aria-selected={look === p.id} data-shut={!open || undefined} className="sk8-tab sk8-head" onClick={() => setLook(p.id)}>
                    {open ? p.name : `${p.needs - total} to go`}
                  </button>
                )
              })}
            </div>
            <h2 className="sk8-head mt-3 text-[34px] leading-none">{shownPlace.name}</h2>
            <p className="mt-1 text-[16px] leading-tight opacity-80">{shownPlace.blurb}</p>
            <div className="sk8-mono mt-2 flex justify-between text-[20px] leading-none">
              <span>
                BEST <b className="text-sk-tape">{fmt(save.bests[look] ?? 0)}</b>
              </span>
              <span>
                GOALS <b className="text-sk-slime">
                  {goalsDone(save, look).length}/{shownPlace.goals.length}
                </b>
              </span>
            </div>
            <div className="sk8-list mt-2">{goalList(look)}</div>
            <button type="button" className="sk8-btn sk8-btn-hot mt-4 w-full text-[34px]" disabled={moving || !isOpen(save, shownPlace)} onClick={() => travel(look, play)}>
              {moving ? "On the way…" : isOpen(save, shownPlace) ? "Skate here" : `Do ${shownPlace.needs - total} more goal${shownPlace.needs - total === 1 ? "" : "s"}`}
            </button>
          </div>
        </div>
      )}

      {screen === "shop" && (
        <div className="sk8-screen justify-between">
          <header className="flex items-start justify-between px-4 pt-4">
            <button type="button" className="sk8-chip" onClick={() => go("title")}>
              ← BACK
            </button>
            <div className="sk8-mono text-right text-[24px] leading-none">
              ALLOWANCE
              <br />
              <b className="text-[34px] text-sk-slime">${fmt(save.bucks)}</b>
            </div>
          </header>
          <div className="sk8-panel !pb-3">
            <div className="grid grid-cols-4 gap-x-3 gap-y-1">
              {statBars(save.equipped).map((b) => (
                <div key={b.name}>
                  <div className="sk8-mono text-[15px] leading-none">{b.name.toUpperCase()}</div>
                  <div className="sk8-bar">
                    <i style={{ width: `${12 + b.v * 88}%` }} />
                  </div>
                </div>
              ))}
            </div>
            <div className="mt-3 grid grid-cols-4 gap-2" role="tablist">
              {slots.map((s) => (
                <button key={s.id} type="button" role="tab" aria-selected={slot === s.id} className="sk8-tab sk8-head" onClick={() => showSlot(s.id)}>
                  {s.name}
                </button>
              ))}
            </div>
            <ul className="sk8-list mt-2">
              {parts
                .filter((p) => p.slot === slot)
                .map((p) => {
                  const owned = save.owned.includes(p.id)
                  const on = save.equipped[p.slot] === p.id
                  const poor = !owned && save.bucks < p.price
                  return (
                    <li key={p.id}>
                      <button type="button" className="sk8-part" data-on={on || undefined} data-poor={poor || undefined} onClick={() => pick(p)}>
                        <i className="sk8-swatch" style={{ background: p.color }} />
                        <span className="min-w-0 flex-1 text-left">
                          <b className="sk8-head block text-[21px] leading-none">{p.name}</b>
                          <span className="block text-[13px] leading-tight opacity-80">{p.blurb}</span>
                        </span>
                        <span className="sk8-mono shrink-0 text-right text-[22px] leading-none">{on ? "RIDING" : owned ? "OWNED" : `$${fmt(p.price)}`}</span>
                      </button>
                    </li>
                  )
                })}
            </ul>
            <p className="sk8-mono mt-2 text-center text-[16px] leading-none opacity-70">
              {slots.find((s) => s.id === slot)?.stat.toUpperCase()} · EVERY 100 POINTS IS $1
            </p>
          </div>
        </div>
      )}

      {screen === "help" && (
        <div className="sk8-screen items-center justify-center bg-black/75 px-4">
          <div className="sk8-card sk8-in">
            <h2 className="sk8-head text-[38px] leading-none">How 2 play</h2>
            <div className="mt-3 grid grid-cols-2 gap-3 text-[15px] leading-tight">
              <div>
                <b className="sk8-head block text-[20px] text-sk-blood">Left thumb</b>
                Drag to steer and push. <b>Swipe</b> to kick it off that way: kicks stack past top speed. Pull back to brake. In the air, lean sideways to spin.
              </div>
              <div>
                <b className="sk8-head block text-[20px] text-sk-blood">Right thumb</b>
                <b>Tap</b> to ollie. <b>Flick</b> for a flip trick. <b>Hold</b> to manual. To grind, ollie at a rail or an edge and put your thumb back down in the air; let go to hop off.
              </div>
            </div>
            <div className="sk8-compass mt-3">
              {(["ul", "u", "ur", "l", null, "r", "dl", "d", "dr"] as const).map((f) =>
                f ? (
                  <span key={f}>
                    <i>{ARROWS[f]}</i>
                    {flickTricks[f].name}
                  </span>
                ) : (
                  <span key="tap" className="!bg-sk-ink !text-sk-tape">
                    <i>tap</i>Ollie
                  </span>
                ),
              )}
            </div>
            <ul className="mt-3 list-disc space-y-1 pl-5 text-[15px] leading-tight">
              <li>Every trick before you roll away adds to the multiplier. To keep one going: hold a manual, <b>swipe back</b> with the left thumb as you land to swivel, or bump a wall, let go of it and <b>tap</b> to pop off.</li>
              <li>Land with your thumb <b>up</b> to bank the combo. Land mid-flip and you lose it.</li>
              <li>You have two minutes until the bell. Points become allowance for the shop.</li>
              <li className="max-sm:hidden">Keyboard: WASD or arrows, space, and I J K L (U O N M for the diagonals).</li>
            </ul>
            <div className="mt-3 text-[15px] leading-tight">
              <b className="sk8-head block text-[20px] text-sk-blood">Get stoked</b>
              Bank combos, and mix it up, to fill the STOKE bar. While it burns, flick <b>two ways fast</b> (one swipe with a corner in it will do) for a special. Bail and it is gone.
            </div>
            <ul className="sk8-specials mt-2">
              {specials.map((s) => (
                <li key={s.name} className="min-[360px]:whitespace-nowrap">
                  <i>{s.keys.map((k) => ARROWS[k]).join("")}</i>
                  {s.name}
                  {s.big && "*"}
                </li>
              ))}
            </ul>
            <p className="mt-1 text-[14px] leading-tight">* wants a ramp, or a better deck.</p>
            <button type="button" className="sk8-btn sk8-btn-hot sticky bottom-0 mt-4 w-full text-[28px]" onClick={closeHelp}>
              {back === "play" ? "Let's go" : "Got it"}
            </button>
          </div>
        </div>
      )}
    </main>
  )
}
