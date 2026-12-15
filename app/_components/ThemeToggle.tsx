'use client'

import { useSyncExternalStore } from 'react'
import { MoonIcon, SunIcon } from './icons'

type Theme = 'light' | 'dark'

const CHANGE = 'kudos:theme'

// The root layout always renders data-theme (dark unless the cookie says light).
const currentTheme = (): Theme => (document.documentElement.dataset.theme === 'light' ? 'light' : 'dark')

const subscribe = (onChange: () => void) => {
  window.addEventListener(CHANGE, onChange)
  return () => window.removeEventListener(CHANGE, onChange)
}

/**
 * Switches light/dark. The choice is kept in a plain `theme` cookie (not the
 * session) that the root layout reads, so it survives a reload without a flash.
 */
export function ThemeToggle() {
  const theme = useSyncExternalStore<Theme | null>(subscribe, currentTheme, () => null)

  const toggle = () => {
    const next: Theme = currentTheme() === 'dark' ? 'light' : 'dark'
    document.documentElement.dataset.theme = next
    document.cookie = `theme=${next}; path=/; max-age=31536000; samesite=lax`
    window.dispatchEvent(new Event(CHANGE))
  }

  const label = theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'
  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={label}
      title={label}
      className="grid size-9 shrink-0 place-items-center rounded-full border border-line text-ink-soft hover:border-accent-line hover:text-ink focus-visible:outline-2 focus-visible:outline-accent"
    >
      {theme === 'light' ? <MoonIcon /> : <SunIcon />}
    </button>
  )
}
