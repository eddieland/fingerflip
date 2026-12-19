import type { Metadata } from "next"
import { Analytics } from "@vercel/analytics/next"
import "./globals.css"

// Each page sets its own title, colours and fonts; this only holds what they share.
export const metadata: Metadata = {
  metadataBase: new URL("https://fingerflip.eddie.land"),
  // Stops iOS Safari from turning numbers in the copy into phone links.
  formatDetection: { telephone: false },
}

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>
        {children}
        <Analytics />
      </body>
    </html>
  )
}
