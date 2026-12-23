/**
 * Fingerflip's physics, checked without a browser. Run with `pnpm sk8 check [sessions] [place]`: a bot (see bot.ts)
 * skates every place, or the one named, with the sessions dealt out over the processors.
 *
 * Exits 1 if the board ever goes somewhere it can't, naming the place, the seed and the moment.
 */
import { spawn } from "node:child_process"
import { availableParallelism } from "node:os"
import type { ParkDef } from "@/lib/sk8/park"
import { places } from "@/lib/sk8/places"
import { skate, type Totals } from "./bot"

/** A bare shelf with a drop on every side: what a counter's edge does, with nothing else in the way. */
const shelf: ParkDef & { id: string } = { id: "shelf", room: { x: 6, z: 4 }, drops: ["n", "s", "e", "w"], start: { x: 0, z: 0, heading: 0 }, solids: [], rails: [] }
const parks: (ParkDef & { id: string })[] = [...places, shelf]

const [command, count, only, shard] = process.argv.slice(2)
if (command !== "check" || (only && !parks.some((p) => p.id === only))) {
  console.error(`Usage: pnpm sk8 check [sessions] [${parks.map((p) => p.id).join(" | ")}]`)
  process.exit(1)
}
const sessions = Math.max(1, Number(count) || 300)
/** How many sessions one process skates. */
const SHARD = 100

if (shard) {
  const from = Number(shard)
  process.stdout.write(JSON.stringify(skate(parks.find((p) => p.id === only)!, from, Math.min(sessions, from + SHARD - 1))))
} else void main()

/** Deal the sessions out to as many processes at once as there are processors, and add up what each place's say. */
async function main() {
  const jobs = parks.filter((p) => !only || p.id === only).flatMap((p) => Array.from({ length: Math.ceil(sessions / SHARD) }, (_, i) => ({ id: p.id, from: i * SHARD + 1 })))
  const said = new Map<string, { problem: string | null; totals: Totals }[]>()
  const work = async (): Promise<void> => {
    const job = jobs.shift()
    if (!job) return
    const out = await new Promise<string>((done) => {
      const child = spawn(process.execPath, [...process.execArgv, process.argv[1], "check", String(sessions), job.id, String(job.from)], { stdio: ["ignore", "pipe", "inherit"] })
      let text = ""
      child.stdout.on("data", (d) => (text += d))
      child.on("close", () => done(text))
    })
    let got: { problem: string | null; totals: Totals }
    try {
      got = JSON.parse(out)
    } catch {
      console.error(`${job.id}: sessions from ${job.from} died without a word`)
      process.exit(1)
    }
    said.set(job.id, [...(said.get(job.id) ?? []), got])
    return work()
  }
  await Promise.all(Array.from({ length: availableParallelism() }, work))
  let failed = false
  for (const [id, all] of said) {
    const problem = all.find((s) => s.problem)?.problem
    if (problem) {
      failed = true
      console.error(`${id}: ${problem}`)
      continue
    }
    const sum = (k: keyof Totals) => all.reduce((n, s) => n + s.totals[k], 0)
    const most = (k: keyof Totals) => Math.max(...all.map((s) => s.totals[k]))
    console.log(
      `${id}: ${sessions} sessions, ${sum("steps")} steps: ${sum("bonks")} bonks, ${sum("lands")} landings, ${sum("grinds")} grinds, ${sum("bails")} bails. ` +
        `Deepest into a wall ${most("deepest").toFixed(3)}, for at most ${most("longest").toFixed(2)} s; furthest in one step ${most("pushed").toFixed(3)}.`,
    )
  }
  process.exit(failed ? 1 : 0)
}
