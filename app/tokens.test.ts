import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

// The tokens are read from globals.css itself, so this checks what ships.
const css = readFileSync(join(process.cwd(), 'app/globals.css'), 'utf8')

const block = (selectorStart: string): Record<string, string> => {
  const start = css.indexOf(selectorStart)
  if (start < 0) throw new Error(`no block ${selectorStart}`)
  const body = css.slice(css.indexOf('{', start) + 1, css.indexOf('}', start))
  return Object.fromEntries([...body.matchAll(/--([\w-]+):\s*(#[0-9a-f]{6})\s*;/gi)].map((m) => [m[1] ?? '', (m[2] ?? '').toLowerCase()]))
}

const themes = {
  dark: block(':root,\n:root[data-theme='),
  light: block(":root[data-theme='light']"),
}
const shared = block('@theme inline')

const luminance = (hex: string) => {
  const channel = (i: number) => {
    const v = parseInt(hex.slice(i, i + 2), 16) / 255
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5)
}
const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number]
  return (hi + 0.05) / (lo + 0.05)
}

// [text token, background token]: every pairing the screens use for text.
const TEXT_PAIRS: readonly (readonly [string, string])[] = [
  ...['canvas', 'sunken', 'surface', 'raised'].flatMap((bg) => [
    ['k-ink', `k-${bg}`] as const,
    ['k-ink-soft', `k-${bg}`] as const,
    ['k-muted', `k-${bg}`] as const,
    ['k-accent-text', `k-${bg}`] as const,
    ['k-xp', `k-${bg}`] as const,
  ]),
  ['k-accent-text', 'k-accent-soft'],
  ['k-ink-soft', 'k-accent-soft'],
  ['k-ink', 'k-accent-soft'],
  ['k-on-accent', 'k-accent'],
  ['k-on-accent', 'k-accent-hover'],
  ['k-xp', 'k-xp-soft'],
  ['k-gold', 'k-surface'],
  ['k-silver', 'k-surface'],
  ['k-bronze', 'k-surface'],
  ['k-danger', 'k-danger-soft'],
]

// Icons and decorative strokes: 3:1 (WCAG non-text contrast).
const NON_TEXT_PAIRS: readonly (readonly [string, string])[] = [
  ['k-faint', 'k-surface'],
  ['k-mark', 'k-surface'],
  ['k-mark', 'k-canvas'],
  ['k-accent', 'k-canvas'],
]

describe('design tokens', () => {
  it('define the same variables in both themes', () => {
    expect(Object.keys(themes.light).sort()).toEqual(Object.keys(themes.dark).sort())
    expect(Object.keys(themes.dark).length).toBeGreaterThan(20)
  })

  for (const [theme, tokens] of Object.entries(themes)) {
    it.each(TEXT_PAIRS)(`${theme}: %s on %s is at least 4.5:1`, (fg, bg) => {
      expect(contrast(tokens[fg] ?? 'missing', tokens[bg] ?? 'missing')).toBeGreaterThanOrEqual(4.5)
    })
    it.each(NON_TEXT_PAIRS)(`${theme}: %s on %s is at least 3:1`, (fg, bg) => {
      expect(contrast(tokens[fg] ?? 'missing', tokens[bg] ?? 'missing')).toBeGreaterThanOrEqual(3)
    })
  }

  it('give every avatar color at least 4.5:1 against its white initials', () => {
    const avatars = Object.entries(shared).filter(([name]) => name.startsWith('color-avatar-'))
    expect(avatars.length).toBe(10)
    for (const [, color] of avatars) expect(contrast(shared['color-on-avatar'] ?? 'missing', color)).toBeGreaterThanOrEqual(4.5)
  })
})
