// What the game remembers (in localStorage) and the skate shop's catalogue.
// Score turns into allowance, allowance buys parts, parts change how the board
// rides and how it looks.

import { places, type Place } from './places'

export type Slot = 'deck' | 'wheels' | 'trucks' | 'grip'

export type Part = {
  id: string
  slot: Slot
  name: string
  blurb: string
  price: number
  /** 0 (stock) to 1 (the best there is). */
  tier: number
  /** Main colour, as the scene and the shop's swatch use it. */
  color: string
}

export const slots: { id: Slot; name: string; stat: string }[] = [
  { id: 'deck', name: 'Decks', stat: 'Pop + flip' },
  { id: 'wheels', name: 'Wheels', stat: 'Speed' },
  { id: 'trucks', name: 'Trucks', stat: 'Turn + spin' },
  { id: 'grip', name: 'Grip', stat: 'Balance' },
]

export const parts: Part[] = [
  { id: 'deck-blank', slot: 'deck', name: 'Hand-Me-Down', blurb: "Your cousin's old one. Still rolls.", price: 0, tier: 0, color: '#c9a46a' },
  { id: 'deck-flames', slot: 'deck', name: 'Flame Job', blurb: 'Flames make it go faster. Everybody knows that.', price: 100, tier: 0.25, color: '#ff5a1f' },
  { id: 'deck-checker', slot: 'deck', name: 'Checker Wrecker', blurb: 'Matches your slip-ons.', price: 500, tier: 0.45, color: '#f2f2f2' },
  { id: 'deck-slime', slot: 'deck', name: 'Toxic Slime', blurb: 'Glows under the covers. Probably safe.', price: 1200, tier: 0.65, color: '#7dff3a' },
  { id: 'deck-skull', slot: 'deck', name: 'Skull Krusher', blurb: 'Mom said no. You bought it anyway.', price: 2800, tier: 0.85, color: '#b06cff' },
  { id: 'deck-holo', slot: 'deck', name: 'Holo Foil', blurb: 'Ultra rare. Do NOT trade it at lunch.', price: 6500, tier: 1, color: '#9ef0ff' },

  { id: 'wheels-stock', slot: 'wheels', name: 'Stock Plastics', blurb: 'Loud, slow, came in the pack.', price: 0, tier: 0, color: '#e9e4d8' },
  { id: 'wheels-red', slot: 'wheels', name: 'Cherry Bombs', blurb: 'Red ones go faster.', price: 80, tier: 0.3, color: '#e8262b' },
  { id: 'wheels-green', slot: 'wheels', name: 'Booger Greens', blurb: 'Soft, sticky, gross. Perfect.', price: 450, tier: 0.55, color: '#58e02c' },
  { id: 'wheels-ice', slot: 'wheels', name: 'Ice Cubes', blurb: 'See-through. You can watch the bearings spin.', price: 1100, tier: 0.8, color: '#8fd8ff' },
  { id: 'wheels-gold', slot: 'wheels', name: 'Gold Spinners', blurb: 'They keep spinning after you stop.', price: 3200, tier: 1, color: '#ffc531' },

  { id: 'trucks-stock', slot: 'trucks', name: 'Pot Metal', blurb: 'Turns like a shopping cart.', price: 0, tier: 0, color: '#8d9299' },
  { id: 'trucks-raw', slot: 'trucks', name: 'Raw Steel', blurb: 'Real bushings. Real carving.', price: 150, tier: 0.4, color: '#d8dde4' },
  { id: 'trucks-grape', slot: 'trucks', name: 'Grape Soda', blurb: 'Purple anodized, loosened all the way.', price: 900, tier: 0.7, color: '#8a4dff' },
  { id: 'trucks-gold', slot: 'trucks', name: '24K Kingpins', blurb: 'Grinds like butter on a hot ruler.', price: 2600, tier: 1, color: '#ffbf2e' },

  { id: 'grip-black', slot: 'grip', name: 'Plain Black', blurb: 'Sandpaper, basically.', price: 0, tier: 0, color: '#1b1b1d' },
  { id: 'grip-checker', slot: 'grip', name: 'Checker Strip', blurb: 'One racing stripe of pure balance.', price: 60, tier: 0.35, color: '#f2f2f2' },
  { id: 'grip-flame', slot: 'grip', name: 'Flame Cut', blurb: 'Cut with safety scissors. Still sick.', price: 600, tier: 0.7, color: '#ff7a1a' },
  { id: 'grip-bolt', slot: 'grip', name: 'Thunder Bolt', blurb: 'Manuals for days.', price: 1800, tier: 1, color: '#ffe600' },
]

export const partById = (id: string) => parts.find((p) => p.id === id) ?? parts[0]

export type Save = {
  v: 1
  bucks: number
  best: number
  bestCombo: number
  sessions: number
  owned: string[]
  equipped: Record<Slot, string>
  /** Volume of the effects, 0 to 1. */
  sound: number
  /** Volume of the band, 0 to 1. */
  music: number
  seenHelp: boolean
  /** Where the next session is, by place id. */
  place: string
  /** The goals done, by place id. */
  goals: Record<string, string[]>
  /** The best session in each place. */
  bests: Record<string, number>
}

/** What a goal pays, the first time it is done. */
export const GOAL_PAY = 25

export const goalsDone = (save: Pick<Save, 'goals'>, place: string) => save.goals[place] ?? []

/** Goals done, everywhere: what opens the next place. */
export const goalsTotal = (save: Pick<Save, 'goals'>) => places.reduce((n, p) => n + goalsDone(save, p.id).length, 0)

export const isOpen = (save: Pick<Save, 'goals'>, place: Place) => goalsTotal(save) >= place.needs

/** The save after a goal: kept and paid for the moment it is done, so quitting (or closing the tab) loses nothing. */
export function afterGoal(old: Save, place: string, id: string): Save {
  const done = goalsDone(old, place)
  if (done.includes(id)) return old
  return { ...old, bucks: old.bucks + GOAL_PAY, goals: { ...old.goals, [place]: [...done, id] } }
}

/** The save after a session. Its goals were paid as they were done. */
export function afterSession(old: Save, r: { place: string; score: number; bestCombo: number }): Save {
  return {
    ...old,
    bucks: old.bucks + bucksFor(r.score),
    best: Math.max(old.best, r.score),
    bestCombo: Math.max(old.bestCombo, r.bestCombo),
    sessions: old.sessions + 1,
    bests: { ...old.bests, [r.place]: Math.max(old.bests[r.place] ?? 0, r.score) },
  }
}

const KEY = 'sk8:v1'

/** Where both volume sliders start. */
export const DEFAULT_VOLUME = 0.6

// Saves from before the sliders kept an on/off switch: on is the default, off is silence.
const volume = (got: unknown) =>
  typeof got === 'number' && Number.isFinite(got) ? Math.max(0, Math.min(1, got)) : got === false ? 0 : DEFAULT_VOLUME

export const freshSave = (): Save => ({
  v: 1,
  bucks: 0,
  best: 0,
  bestCombo: 0,
  sessions: 0,
  owned: parts.filter((p) => p.price === 0).map((p) => p.id),
  equipped: { deck: 'deck-blank', wheels: 'wheels-stock', trucks: 'trucks-stock', grip: 'grip-black' },
  sound: DEFAULT_VOLUME,
  music: DEFAULT_VOLUME,
  seenHelp: false,
  place: places[0].id,
  goals: {},
  bests: {},
})

export function loadSave(): Save {
  const base = freshSave()
  try {
    const raw = localStorage.getItem(KEY)
    if (!raw) return base
    const got = JSON.parse(raw) as Partial<Save>
    const owned = Array.from(new Set([...(got.owned ?? []), ...base.owned])).filter((id) => parts.some((p) => p.id === id))
    const equipped = { ...base.equipped }
    for (const s of slots) {
      const id = got.equipped?.[s.id]
      if (id && owned.includes(id) && partById(id).slot === s.id) equipped[s.id] = id
    }
    // Only goals and places that still exist. A save from before there were places skated the first one.
    const goals: Save['goals'] = {}
    const bests: Save['bests'] = {}
    for (const p of places) {
      const ids = got.goals?.[p.id]
      if (Array.isArray(ids)) goals[p.id] = p.goals.filter((g) => ids.includes(g.id)).map((g) => g.id)
      const best = Number(got.bests?.[p.id] ?? (got.bests || p !== places[0] ? 0 : got.best))
      if (best > 0) bests[p.id] = best
    }
    const place = places.find((p) => p.id === got.place)
    return {
      ...base,
      goals,
      bests,
      place: place && isOpen({ goals }, place) ? place.id : base.place,
      bucks: Math.max(0, Math.floor(Number(got.bucks) || 0)),
      best: Math.max(0, Number(got.best) || 0),
      bestCombo: Math.max(0, Number(got.bestCombo) || 0),
      sessions: Math.max(0, Number(got.sessions) || 0),
      owned,
      equipped,
      sound: volume(got.sound),
      music: volume(got.music),
      seenHelp: got.seenHelp ?? false,
    }
  } catch {
    return base
  }
}

/** Keep the save, and return what was kept: goals and bests that another tab has stored since are never lost. */
export function storeSave(save: Save): Save {
  try {
    if (localStorage.getItem(KEY)) {
      const got = loadSave()
      const goals = { ...save.goals }
      const bests = { ...save.bests }
      for (const p of places) {
        const ids = new Set([...goalsDone(save, p.id), ...goalsDone(got, p.id)])
        if (ids.size) goals[p.id] = [...ids]
        const best = Math.max(bests[p.id] ?? 0, got.bests[p.id] ?? 0)
        if (best > 0) bests[p.id] = best
      }
      save = { ...save, goals, bests }
    }
    localStorage.setItem(KEY, JSON.stringify(save))
  } catch {
    // Private mode or a full disk: the session still plays, it just isn't kept.
  }
  return save
}

/** A session's score as allowance. */
export const bucksFor = (score: number) => Math.ceil(score / 100)

export type Stats = {
  /** Top pushing speed, units a second. */
  speed: number
  accel: number
  /** Upward speed of an ollie. */
  pop: number
  /** Multiplies every flip trick's duration. */
  flipTime: number
  /** Turning rate on the ground, radians a second. */
  turn: number
  /** Seconds a first manual holds before it tips. */
  balance: number
}

const lerp = (a: number, b: number, t: number) => a + (b - a) * t

export function statsFor(equipped: Record<Slot, string>): Stats {
  const t = (slot: Slot) => partById(equipped[slot]).tier
  return {
    speed: lerp(4.2, 6.0, t('wheels')),
    accel: lerp(6.5, 10, t('wheels')),
    pop: lerp(4.5, 5.9, t('deck')),
    flipTime: lerp(1, 0.74, t('deck')),
    turn: lerp(4.2, 6.4, t('trucks')),
    balance: lerp(2.2, 4.8, t('grip')),
  }
}

/** The four bars the shop draws, each 0 to 1. */
export function statBars(equipped: Record<Slot, string>) {
  const t = (slot: Slot) => partById(equipped[slot]).tier
  return [
    { name: 'Pop', v: t('deck') },
    { name: 'Speed', v: t('wheels') },
    { name: 'Turn', v: t('trucks') },
    { name: 'Balance', v: t('grip') },
  ]
}
