'use client'

import { useSyncExternalStore } from 'react'

type Theme = 'light' | 'dark'

const CHANGE = 'kudos:theme'
const darkQuery = () => window.matchMedia('(prefers-color-scheme: dark)')

const effectiveTheme = (): Theme => {
  const explicit = document.documentElement.dataset.theme
  if (explicit === 'light' || explicit === 'dark') return explicit
  return darkQuery().matches ? 'dark' : 'light'
}

const subscribe = (onChange: () => void) => {
  const query = darkQuery()
  query.addEventListener('change', onChange)
  window.addEventListener(CHANGE, onChange)
  return () => {
    query.removeEventListener('change', onChange)
    window.removeEventListener(CHANGE, onChange)
  }
}

/**
 * Switches light/dark. The choice is kept in a plain `theme` cookie (not the
 * session) that the root layout reads, so it survives a reload without a flash.
 */
export function ThemeToggle() {
  const theme = useSyncExternalStore<Theme | null>(subscribe, effectiveTheme, () => null)

  const toggle = () => {
    const next: Theme = effectiveTheme() === 'dark' ? 'light' : 'dark'
    document.documentElement.dataset.theme = next
    document.cookie = `theme=${next}; path=/; max-age=31536000; samesite=lax`
    window.dispatchEvent(new Event(CHANGE))
  }

  const label = theme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode'
  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={label}
      title={label}
      className="rounded-full p-2 text-lg leading-none hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-indigo-500 dark:hover:bg-slate-800"
    >
      <span aria-hidden>{theme === 'dark' ? '☀️' : '🌙'}</span>
    </button>
  )
}
