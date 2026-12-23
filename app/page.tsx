import type { Metadata, Viewport } from "next"
import { Anton, Permanent_Marker, VT323 } from "next/font/google"
import { Sk8 } from "@/components/sk8/Sk8"
import { readChanges } from "@/lib/changelog"

// Anton for the skate-mag headlines, Permanent Marker for everything a kid
// wrote in Sharpie, VT323 for the camcorder's on-screen display.
const head = Anton({ subsets: ["latin"], weight: "400", variable: "--font-sk-head" })
const marker = Permanent_Marker({ subsets: ["latin"], weight: "400", variable: "--font-sk-marker" })
const mono = VT323({ subsets: ["latin"], weight: "400", variable: "--font-sk-mono" })

// Unlisted: noindex, no link preview, and nothing on eddie.land links here.
export const metadata: Metadata = {
  title: "Fingerflip",
  description: "A fingerboard, a bedroom floor, and two minutes before the bell.",
  robots: {
    index: false,
    follow: false,
    nocache: true,
    googleBot: { index: false, follow: false, noimageindex: true },
  },
  openGraph: null,
  twitter: null,
}

// A game, not a document: no pinch zoom, and draw under the notch.
export const viewport: Viewport = {
  themeColor: "#050407",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
  viewportFit: "cover",
}

export default function Sk8Page() {
  return (
    <div className={`${head.variable} ${marker.variable} ${mono.variable}`}>
      <Sk8 fonts={{ head: head.style.fontFamily, marker: marker.style.fontFamily, mono: mono.style.fontFamily }} newest={readChanges()[0]?.at ?? ""} />
    </div>
  )
}
