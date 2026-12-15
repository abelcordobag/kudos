import type { Metadata, Viewport } from 'next'
import { cookies } from 'next/headers'
import type { ReactNode } from 'react'
import { dmSans, michroma, silkscreen } from './fonts'
import './globals.css'

export const metadata: Metadata = {
  title: 'Kudos by Taller',
  description: 'Peer recognition for teams. Recognition is the game.',
}

export const viewport: Viewport = { width: 'device-width', initialScale: 1 }

export default async function RootLayout({ children }: { children: ReactNode }) {
  // UI preference only (not identity). Dark unless the person chose light.
  const theme = (await cookies()).get('theme')?.value === 'light' ? 'light' : 'dark'

  return (
    <html lang="en" data-theme={theme} className={`${dmSans.variable} ${michroma.variable} ${silkscreen.variable}`}>
      <body className="min-h-dvh bg-canvas font-sans text-ink antialiased">{children}</body>
    </html>
  )
}
