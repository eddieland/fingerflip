import assert from "node:assert/strict"
import { test } from "node:test"
import { changesIn, wordsOf } from "@/lib/changelog"

test("a title loses its number and its prefix, and starts with a capital", () => {
  assert.equal(wordsOf("feat(shop): new wheels (#12)"), "New wheels")
  assert.equal(wordsOf("Places: the bedroom becomes one of several (#7)"), "Places: the bedroom becomes one of several")
})

test("work a player never sees is left out", () => {
  for (const title of ["chore: tidy (#1)", "ci(captures): faster (#2)", "docs: say more (#3)", "Bump three from 1 to 2 (#4)", "Initial commit", "test: more (#5)"]) assert.equal(wordsOf(title), null, title)
})

test("the log is the merged pull requests, newest first, in the overrides' words where there are any", () => {
  const log = ["2026-12-20T10:00:00Z\x1ffix: old (#1)", "2026-12-23T01:00:00-05:00\x1fA title (#3)", "2026-12-22T10:00:00Z\x1fHalf done on a branch", "2026-12-21T10:00:00Z\x1fSecret (#2)", ""].join("\n")
  assert.deepEqual(changesIn(log, { 2: null, 3: "Better words" }), [
    { at: "2026-12-23T06:00:00.000Z", text: "Better words" },
    { at: "2026-12-20T10:00:00.000Z", text: "Old" },
  ])
})
