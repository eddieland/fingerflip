import { readChanges } from "@/lib/changelog"

// What changed, written when the site is built and loaded when the tape log is opened (components/sk8/Tape.tsx).
export const dynamic = "force-static"

export function GET() {
  return Response.json(readChanges())
}
