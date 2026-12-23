// The trick book. A flick of the trick thumb picks a flip trick by its direction,
// two flicks run together while stoked pick a special, and grinds are named by
// how the board meets the rail. `flipName` says how a trick is named for the way
// it was done, and `countsAs` reads such a name back (goals ask it).

export type Flick = 'l' | 'r' | 'u' | 'd' | 'ul' | 'ur' | 'dl' | 'dr'

export type Trick = {
  name: string
  pts: number
  /** Turns about the board's long axis (a kickflip is one). */
  flip: number
  /** Half-turns about the vertical (a pop shove-it is one). */
  shuv: number
  /** Turns end over end. */
  wrap: number
  /** Seconds at stock flip speed. */
  dur: number
}

export const flickTricks: Record<Flick, Trick> = {
  l: { name: 'Kickflip', pts: 100, flip: 1, shuv: 0, wrap: 0, dur: 0.4 },
  r: { name: 'Heelflip', pts: 100, flip: -1, shuv: 0, wrap: 0, dur: 0.4 },
  d: { name: 'Pop Shove-it', pts: 90, flip: 0, shuv: 1, wrap: 0, dur: 0.36 },
  u: { name: 'Impossible', pts: 220, flip: 0, shuv: 0, wrap: 1, dur: 0.5 },
  dl: { name: 'Varial Kickflip', pts: 180, flip: 1, shuv: 1, wrap: 0, dur: 0.44 },
  dr: { name: 'Varial Heelflip', pts: 180, flip: -1, shuv: -1, wrap: 0, dur: 0.44 },
  ul: { name: '360 Flip', pts: 300, flip: 1, shuv: 2, wrap: 0, dur: 0.54 },
  ur: { name: 'Hardflip', pts: 260, flip: 1, shuv: -1, wrap: 0, dur: 0.5 },
}

export type Special = Trick & {
  keys: [Flick, Flick]
  /** Too long for an ollie off the floor on the first board. */
  big?: true
}

/**
 * What two different flicks do when the second comes within `TWO_STEP` seconds of the first and the player is stoked.
 * They start up, or down, or go straight back the way they came: the moves a thumb can make without looking. The first
 * six fit in an ollie on the first board; the last two want a ramp under them, or a better deck.
 */
export const specials: Special[] = [
  { keys: ['l', 'r'], name: 'Thumb War', pts: 600, flip: 2, shuv: 1, wrap: 0, dur: 0.58 },
  { keys: ['r', 'l'], name: 'Paper Cut', pts: 650, flip: -3, shuv: 0, wrap: 0, dur: 0.6 },
  { keys: ['d', 'u'], name: 'Loose Tooth', pts: 700, flip: 0, shuv: 2, wrap: 1, dur: 0.62 },
  { keys: ['d', 'l'], name: 'Spinny Chair', pts: 750, flip: 0, shuv: 4, wrap: 0, dur: 0.64 },
  { keys: ['d', 'r'], name: 'Permission Slip', pts: 800, flip: -1, shuv: -3, wrap: 0, dur: 0.66 },
  { keys: ['u', 'd'], name: 'Pencil Sharpener', pts: 850, flip: 4, shuv: 0, wrap: 0, dur: 0.68 },
  { keys: ['u', 'l'], name: 'Sugar Rush', pts: 1100, flip: 2, shuv: 2, wrap: 1, dur: 0.86, big: true },
  { keys: ['u', 'r'], name: 'Past Your Bedtime', pts: 1500, flip: -2, shuv: -2, wrap: 2, dur: 1, big: true },
]

export const TWO_STEP = 0.22

/** The eight directions, clockwise from the right, as an angle on the screen goes. */
const ROUND: Flick[] = ['r', 'dr', 'd', 'dl', 'l', 'ul', 'u', 'ur']
/** How many eighths of a turn there are between two flicks, 0 to 4. */
const between = (a: Flick, b: Flick) => {
  const d = Math.abs(ROUND.indexOf(a) - ROUND.indexOf(b))
  return Math.min(d, 8 - d)
}

/** The flick a swipe at this angle is (0 is right, a quarter turn is down). */
export const flickAt = (angle: number): Flick => ROUND[(Math.round(angle / (Math.PI / 4)) + 16) % 8]

/** The special these two flicks are. One of them may be an eighth of a turn off; two that are nearly the same way are not one. */
export function specialFor(a: Flick, b: Flick): Special | null {
  if (between(a, b) < 2) return null
  let best: Special | null = null
  let off = 2
  for (const s of specials) {
    const d = between(a, s.keys[0]) + between(b, s.keys[1])
    if (d >= off) continue
    best = s
    off = d
  }
  return best
}

export const isSpecial = (name: string) => specials.some((s) => s.name === name)

const TIMES = ['', 'Double ', 'Triple ']
/** What a flip pays when it is the first, second or third the same way in one air: more than one at a time would, for the bigger air it takes. */
const TIMES_PAY = [1, 3.5, 7]
export const MOST_TIMES = TIMES.length

/** How a flip was done: how many times over in one air, rolling tail first, and off a rail. */
export type Done = { times: number; fakie: boolean; out: boolean }

export const flipName = (t: Trick, d: Done) => `${d.fakie ? 'Fakie ' : ''}${TIMES[d.times - 1]}${t.name}${d.out ? ' Out' : ''}`
export const flipPts = (t: Trick, d: Done) => t.pts * TIMES_PAY[d.times - 1] * (d.fakie ? FAKIE : 1) * (d.out ? 1.5 : 1)
/** What rolling tail first multiplies a trick by. */
export const FAKIE = 1.2

export type GrindKind = {
  name: string
  /** What it is called when it is started stoked. */
  hot: string
  pts: number
  /** Board's angle off the rail. */
  yaw: number
  /** Nose-up tilt along the direction of travel. */
  tilt: number
  /** Where it bears on the rail (where the sparks come off), measured along the rail from the board's middle, ahead positive: the trucks are 0.28 out. */
  at: number[]
}

export const grinds = {
  fifty: { name: '50-50', hot: 'Butter Knife', pts: 100, yaw: 0, tilt: 0, at: [-0.28, 0.28] },
  five0: { name: '5-0', hot: 'Tiptoes', pts: 150, yaw: 0, tilt: 0.3, at: [-0.28] },
  nose: { name: 'Nosegrind', hot: 'Runny Nose', pts: 160, yaw: 0, tilt: -0.3, at: [0.28] },
  crooked: { name: 'Crooked', hot: 'Crooked Teeth', pts: 200, yaw: 0.45, tilt: -0.22, at: [0.25] },
  smith: { name: 'Smith', hot: 'Splinter', pts: 220, yaw: -0.45, tilt: 0.22, at: [-0.25] },
  board: { name: 'Boardslide', hot: 'Chalkboard', pts: 120, yaw: Math.PI / 2, tilt: 0, at: [0] },
  noseslide: { name: 'Noseslide', hot: 'Nosy Neighbor', pts: 150, yaw: Math.PI / 2, tilt: 0, at: [0] },
  tailslide: { name: 'Tailslide', hot: 'Tail Wagger', pts: 170, yaw: Math.PI / 2, tilt: 0, at: [0] },
} satisfies Record<string, GrindKind>

export const manuals = {
  tail: { name: 'Manual', hot: 'Look Mom' },
  nose: { name: 'Nose Manual', hot: 'Sniff Test' },
}

/** What a grind or a manual started stoked pays, times over. */
export const HOT = 2

const PLAIN = new Map<string, string>([...Object.values(grinds), ...Object.values(manuals)].map((g) => [g.hot, g.name]))
const PARTS = /^(Fakie )?(?:(Double|Triple) )?(.+?)( Out)?$/

/** A trick without how it was done: "Fakie Double Kickflip Out" is a Kickflip. */
export const plainName = (name: string) => PLAIN.get(name) ?? PARTS.exec(name)![3]

/**
 * How many of `want` a trick called `name` is: a goal that asks for a Kickflip takes a Fakie Kickflip as one and a
 * Double Kickflip as two, and one that asks for a 50-50 takes the name it has when stoked. What `want` does say
 * ("Fakie Kickflip") the trick has to have been.
 */
export function countsAs(name: string, want: string): number {
  if (name === want || PLAIN.get(name) === want) return 1
  const [, fakie, times, base, out] = PARTS.exec(name)!
  const [, wantFakie, wantTimes, wantBase, wantOut] = PARTS.exec(want)!
  if (base !== wantBase || (wantFakie && !fakie) || (wantOut && !out)) return 0
  if (wantTimes) return times === wantTimes ? 1 : 0
  return times === 'Double' ? 2 : times === 'Triple' ? 3 : 1
}

/** What a session's score makes you, on the results card. */
export const ranks: [number, string][] = [
  [0, 'Poser'],
  [5_000, 'Grom'],
  [20_000, 'Mall Grabber'],
  [50_000, 'Local'],
  [120_000, 'Ripper'],
  [250_000, 'Flow Team'],
  [500_000, 'Am'],
  [1_000_000, 'Pro'],
  [2_500_000, 'Legend of the Cul-de-sac'],
]

export const rankFor = (score: number) => {
  let name = ranks[0][1]
  for (const [min, n] of ranks) if (score >= min) name = n
  return name
}
