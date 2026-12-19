// The trick book. A flick of the trick thumb picks a flip trick by its direction;
// grinds are named by how the board meets the rail.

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

export type GrindKind = {
  name: string
  pts: number
  /** Board's angle off the rail. */
  yaw: number
  /** Nose-up tilt along the direction of travel. */
  tilt: number
  /** Where it bears on the rail (where the sparks come off), measured along the rail from the board's middle, ahead positive: the trucks are 0.28 out. */
  at: number[]
}

export const grinds = {
  fifty: { name: '50-50', pts: 100, yaw: 0, tilt: 0, at: [-0.28, 0.28] },
  five0: { name: '5-0', pts: 150, yaw: 0, tilt: 0.3, at: [-0.28] },
  nose: { name: 'Nosegrind', pts: 160, yaw: 0, tilt: -0.3, at: [0.28] },
  crooked: { name: 'Crooked', pts: 200, yaw: 0.45, tilt: -0.22, at: [0.25] },
  smith: { name: 'Smith', pts: 220, yaw: -0.45, tilt: 0.22, at: [-0.25] },
  board: { name: 'Boardslide', pts: 120, yaw: Math.PI / 2, tilt: 0, at: [0] },
  noseslide: { name: 'Noseslide', pts: 150, yaw: Math.PI / 2, tilt: 0, at: [0] },
  tailslide: { name: 'Tailslide', pts: 170, yaw: Math.PI / 2, tilt: 0, at: [0] },
} satisfies Record<string, GrindKind>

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
