"use client"

// The tape log: what changed in the game, handwritten on the label of the session's VHS tape. A cassette on the title
// screen opens it (never a session, so it is never under a thumb). The words are made when the site is built
// (lib/changelog.ts) and loaded from /changelog.json when it is first opened. A red dot on the cassette says there is
// something newer than the last time it was opened; a first visit has none.

import { useEffect, useRef, useState } from "react"
import type { Change } from "@/lib/changelog"

const SEEN = "sk8:changes"
const dayFormat = new Intl.DateTimeFormat("en-US", { month: "short", day: "numeric", year: "numeric" })

/** The changes by the visitor's own day, in the order they came (newest first). */
function byDay(changes: Change[]): [string, Change[]][] {
  const days = new Map<string, Change[]>()
  for (const c of changes) {
    const day = dayFormat.format(new Date(c.at))
    days.set(day, [...(days.get(day) ?? []), c])
  }
  return [...days]
}

/** `newest` is when the latest change was made; "" when the build has no log, and then there is no tape. */
export function Tape({ newest }: { newest: string }) {
  const ref = useRef<HTMLDialogElement>(null)
  const openedAt = useRef(0)
  /** What was new when the tape was last taken out. */
  const [seen, setSeen] = useState(newest)
  const [dot, setDot] = useState(false)
  const [log, setLog] = useState<Change[] | "failed" | null>(null)

  useEffect(() => {
    try {
      const last = localStorage.getItem(SEEN)
      if (last === null) localStorage.setItem(SEEN, newest)
      else {
        setSeen(last)
        setDot(newest > last)
      }
    } catch {
      // Private mode: nothing is remembered, so nothing is called new.
    }
  }, [newest])

  if (!newest) return null

  const load = async () => {
    try {
      const changes = (await (await fetch("/changelog.json")).json()) as Change[]
      setLog(changes)
      // Closed again before the words came: they have not been read.
      if (ref.current?.open) markRead(changes[0]?.at ?? newest)
    } catch {
      setLog("failed")
    }
  }
  /** The words are on screen: the dot goes, and stays gone. */
  const markRead = (at: string) => {
    setDot(false)
    try {
      localStorage.setItem(SEEN, at)
    } catch {
      // Private mode, as above.
    }
  }
  const open = () => {
    ref.current?.showModal()
    openedAt.current = performance.now()
    if (Array.isArray(log)) markRead(log[0]?.at ?? newest)
    else void load()
  }
  const close = () => ref.current?.close()

  return (
    <>
      <button type="button" className="sk8-chip relative flex items-center gap-1.5 !px-2.5" aria-haspopup="dialog" title="What's new" onClick={open}>
        <svg viewBox="0 0 30 20" width="30" height="20" aria-hidden="true">
          <rect x="1.5" y="1.5" width="27" height="17" rx="2" fill="none" stroke="currentColor" strokeWidth="2.5" />
          <rect x="6" y="5" width="18" height="7" fill="currentColor" />
          <circle cx="10.5" cy="8.5" r="2.2" fill="rgb(var(--sk-ink-rgb))" />
          <circle cx="19.5" cy="8.5" r="2.2" fill="rgb(var(--sk-ink-rgb))" />
          <path d="M9 18l1.5-3h9l1.5 3" fill="none" stroke="currentColor" strokeWidth="2" />
        </svg>
        TAPE
        <span className="sr-only">: what&apos;s new{dot && ", something since you last looked"}</span>
        {dot && <span className="sk8-tape-dot" data-dot aria-hidden="true" />}
      </button>
      <dialog
        ref={ref}
        className="sk8-tape"
        aria-labelledby="sk8-tape-title"
        // What was new stops being new once it has been read.
        onClose={() => Array.isArray(log) && setSeen(log[0]?.at ?? newest)}
        // A tap beside the tape lands on the dialog itself.
        // The second press of a double one does too, so not at once.
        onClick={(e) => e.target === e.currentTarget && performance.now() - openedAt.current > 400 && close()}
      >
        <div className="sk8-tape-shell">
          <div className="sk8-tape-reels" aria-hidden="true">
            <i />
            <i />
          </div>
          <div className="sk8-tape-label">
            <h2 id="sk8-tape-title">What&apos;s on this tape</h2>
            {/* It scrolls, so the keyboard has to be able to reach it. */}
            <div className="sk8-tape-list" tabIndex={0} role="region" aria-label="Changes">
              {log === null && <p role="status">rewinding…</p>}
              {log === "failed" && (
                <p role="status">
                  The tape is chewed up.{" "}
                  <button type="button" className="underline" onClick={() => void load()}>
                    Try again
                  </button>
                </p>
              )}
              {Array.isArray(log) &&
                byDay(log).map(([day, changes]) => (
                  <section key={day}>
                    <h3>{day}</h3>
                    <ul>
                      {changes.map((c) => (
                        <li key={c.at + c.text}>
                          {c.at > seen && (
                            <>
                              <span className="sk8-tape-new" aria-hidden="true" />
                              <span className="sr-only">New: </span>
                            </>
                          )}
                          {c.text}
                        </li>
                      ))}
                    </ul>
                  </section>
                ))}
            </div>
            <a href="https://github.com/eddieland/fingerflip/commits/main" target="_blank" rel="noopener" className="sk8-tape-more">
              uncut footage on GitHub
            </a>
          </div>
          <button type="button" className="sk8-btn mt-3 w-full text-[24px]" onClick={close}>
            ⏏ Eject
          </button>
        </div>
      </dialog>
    </>
  )
}
