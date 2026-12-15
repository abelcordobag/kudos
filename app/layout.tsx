import type { Metadata, Viewport } from 'next'
import { cookies } from 'next/headers'
import type { ReactNode } from 'react'
import './globals.css'

export const metadata: Metadata = {
  title: 'Kudos',
  description: 'Peer recognition for teams.',
}

export const viewport: Viewport = { width: 'device-width', initialScale: 1 }

export default async function RootLayout({ children }: { children: ReactNode }) {
  // UI preference only (not identity): an explicit choice, or follow the system.
  const theme = (await cookies()).get('theme')?.value
  const dataTheme = theme === 'light' || theme === 'dark' ? theme : undefined

  return (
    <html lang="en" data-theme={dataTheme}>
      <body className="min-h-dvh bg-slate-50 text-slate-900 antialiased dark:bg-slate-950 dark:text-slate-100">{children}</body>
    </html>
  )
}
