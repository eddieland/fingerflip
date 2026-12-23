// What changed for a player: the titles of the pull requests merged to main, read from git when the site is built.
// The title screen's tape log (components/sk8/Tape.tsx) loads them from `/changelog.json` when it is opened.
// Server only: it runs git.
//
// `changelog.json`, by pull request number, says it better where a title does not speak to a player, and `null` leaves
// one out. Chores, CI, tests, docs and dependency bumps are left out by their titles (`wordsOf`).
//
// Vercel and CI clone only the last commits. This repo is public, so the rest is fetched, once; if that fails the log
// is what the clone has. A build with no git gets an empty log, and then the title screen has no tape.

import { execFileSync } from "node:child_process"
import { readFileSync } from "node:fs"
import path from "node:path"

const REPO = "https://github.com/eddieland/fingerflip.git"

export interface Change {
  /** When it merged, ISO 8601 in UTC, so two compare as text. */
  at: string
  text: string
}

/** By pull request number: what to say of it, or null to leave it out. */
export type Overrides = Record<string, string | null>

/** Work a player never sees, by its title's prefix (`chore:`, `ci(captures):`) or its first words. */
const UNSEEN = /^(?:(?:build|chore|ci|deps?|docs?|lint|refactor|style|tests?|wip)(?:\([^)]*\))?!?:|(?:bump \S+ (?:from|to)|merge (?:branch|pull)|revert "|initial commit))/i
/** Prefixes that say what kind of change it is, which the words after them say better. */
const KIND = /^(?:feat|feature|fix|perf|ui)(?:\([^)]*\))?!?:\s*/i

/** A pull request's title as a player reads it, or null when it is not for them. */
export function wordsOf(title: string): string | null {
  const bare = title.replace(/(?:\s*\(#\d+\))+$/, "").trim()
  if (UNSEEN.test(bare)) return null
  const words = bare.replace(KIND, "").trim()
  return words ? words[0].toUpperCase() + words.slice(1) : null
}

/** The changes in `git log --format=%cI%x1f%s`, newest first. */
export function changesIn(log: string, overrides: Overrides): Change[] {
  return log
    .split("\n")
    .flatMap((line) => {
      const [at, title = ""] = line.split("\x1f")
      // A squash merge's title ends in its number. Anything else is a branch at work, which only a preview would have.
      const pr = title.match(/\(#(\d+)\)$/)?.[1]
      if (!pr) return []
      const text = pr in overrides ? overrides[pr] : wordsOf(title)
      return text ? [{ at: new Date(at).toISOString(), text }] : []
    })
    .sort((a, b) => (a.at < b.at ? 1 : a.at > b.at ? -1 : 0))
}

const git = (args: string[], timeout = 10_000) =>
  execFileSync("git", args, {
    encoding: "utf8",
    timeout,
    stdio: ["ignore", "pipe", "ignore"],
    // Never wait on a password prompt in a build.
    env: { ...process.env, GIT_TERMINAL_PROMPT: "0" },
  })

let changes: Change[] | undefined

export function readChanges(): Change[] {
  if (changes) return changes
  // Outside the try: a mistake in the file fails the build, and is not taken for a build without git.
  const overrides = JSON.parse(readFileSync(path.join(process.cwd(), "changelog.json"), "utf8")) as Overrides
  try {
    if (git(["rev-parse", "--is-shallow-repository"]).trim() === "true") {
      try {
        // This build's own commit, not main: a pull request's would stay cut off from its parents.
        git(["fetch", "--unshallow", "--quiet", "--no-tags", REPO, git(["rev-parse", "HEAD"]).trim()], 30_000)
      } catch {
        // Keep what the clone has.
      }
    }
    changes = changesIn(git(["log", "--no-merges", "--format=%cI%x1f%s"]), overrides)
  } catch {
    changes = []
  }
  return changes
}
