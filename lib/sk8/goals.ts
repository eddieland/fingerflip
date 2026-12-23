// What there is to do in a place: a list of goals, items to pick up and one secret. Pure, like the sim: it is stepped
// with the sim and reads only what the sim reports, so the same run always does the same goals (a replay could show
// them, and a check can play for them). Nothing counts until it is landed: tricks, gaps and grinds are read from a
// combo when it banks, so a bail loses them.

import { covers } from './park'
import type { Place } from './places'
import type { ComboEntry, Sim, SimEvent } from './sim'
import { countsAs, isSpecial } from './tricks'

export type Goal = { id: string; text: string } & (
  | { t: 'score'; pts: number }
  /** One combo banked for this much. */
  | { t: 'combo'; pts: number }
  /** One combo multiplied by this much: this many tricks in it (all its wallops are one, and a swivel is none). */
  | { t: 'mult'; n: number }
  /** Land a named gap. */
  | { t: 'gap'; name: string }
  /** Land one of these (fakie, doubled, off a rail or stoked all count: see `countsAs`), `n` times in a session (once, unless it says), leaving from or coming down on one of `on` if it names any. */
  | { t: 'trick'; names: string[]; n?: number; on?: string[] }
  /** Land a special: any, or the one named. */
  | { t: 'special'; name?: string }
  /** Hold one grind this long, on one of `on` if it names any. */
  | { t: 'grind'; secs: number; on?: string[] }
  /** Hold one manual this long, on one of `on` if it names any. */
  | { t: 'manual'; secs: number; on?: string[] }
  /** Grind, land on or take off from every one of these in one combo. */
  | { t: 'line'; on: string[] }
  /** Every item in the place, in one session. */
  | { t: 'items' }
  | { t: 'secret' }
)

export type GoalEvent = { t: 'goal'; goal: Goal } | { t: 'item'; i: number; got: number; of: number } | { t: 'secret'; name: string }

/** How close the board's middle has to come to an item, across the floor and up and down. */
const REACH = 0.55
const REACH_UP = 0.6

export class Goals {
  /** Which items have been picked up this session. */
  got: boolean[] = []
  found = false
  private done: Set<string>
  private tally = new Map<string, number>()

  /** `done` is the ids already done in this place, in sessions before. */
  constructor(
    readonly place: Place,
    done: string[],
  ) {
    this.done = new Set(done)
    this.got = place.items.map(() => false)
  }

  /** After the sim has stepped, with what it reported: anything newly done. */
  step(sim: Sim, events: SimEvent[]): GoalEvent[] {
    const out: GoalEvent[] = []
    const { place, got } = this
    if (sim.mode !== 'bail') {
      for (let i = 0; i < got.length; i++) {
        const it = place.items[i]
        if (got[i] || Math.abs(sim.y + 0.1 - it.y) > REACH_UP || Math.hypot(sim.x - it.x, sim.z - it.z) > REACH) continue
        got[i] = true
        out.push({ t: 'item', i, got: got.filter(Boolean).length, of: got.length })
        if (got.every(Boolean)) this.finish('items', out)
      }
      const s = place.secret
      if (!this.found && sim.mode !== 'air' && sim.y >= s.y && Math.hypot(sim.x - s.x, sim.z - s.z) < s.r) {
        this.found = true
        out.push({ t: 'secret', name: s.name })
        this.finish('secret', out)
      }
    }
    for (const e of events) if (e.t === 'bank') this.bank(sim, e, out)
    return out
  }

  /** Goals of a kind that need nothing more than having happened. */
  private finish(t: Goal['t'], out: GoalEvent[]) {
    for (const goal of this.place.goals) if (goal.t === t) this.mark(goal, out)
  }

  private mark(goal: Goal, out: GoalEvent[]) {
    if (this.done.has(goal.id)) return
    this.done.add(goal.id)
    out.push({ t: 'goal', goal })
  }

  private bank(sim: Sim, { pts, mult, entries }: { pts: number; mult: number; entries: ComboEntry[] }, out: GoalEvent[]) {
    for (const goal of this.place.goals) {
      if (this.done.has(goal.id)) continue
      if (this.met(goal, sim.score, pts, mult, entries)) this.mark(goal, out)
    }
  }

  private met(g: Goal, score: number, pts: number, mult: number, entries: ComboEntry[]): boolean {
    const at = (e: ComboEntry, on?: string[]) => !on || (!!e.from && covers(on, e.from)) || (!!e.to && covers(on, e.to))
    switch (g.t) {
      case 'score':
        return score >= g.pts
      case 'combo':
        return pts >= g.pts
      case 'mult':
        return mult >= g.n
      case 'gap':
        return entries.some((e) => e.name === g.name)
      case 'trick': {
        let n = this.tally.get(g.id) ?? 0
        for (const e of entries) if (at(e, g.on)) n += Math.max(...g.names.map((want) => countsAs(e.name, want)))
        this.tally.set(g.id, n)
        return n >= (g.n ?? 1)
      }
      case 'special':
        return entries.some((e) => (g.name ? e.name === g.name : isSpecial(e.name)))
      case 'grind':
        return entries.some((e) => e.held === 'grind' && e.secs! >= g.secs && at(e, g.on))
      case 'manual':
        return entries.some((e) => e.held === 'manual' && e.secs! >= g.secs && at(e, g.on))
      case 'line':
        return g.on.every((id) => entries.some((e) => at(e, [id])))
      default:
        return false
    }
  }
}
