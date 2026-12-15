import { describe, expect, it } from 'vitest'
import { avatarTone, initials } from './avatarStyle'

describe('initials', () => {
  it.each([
    ['Sofia Martinez', 'SM'],
    ['Ava', 'A'],
    ['  mia   chen  ', 'MC'],
    ['Amara Okafor Smith', 'AO'],
    ['', ''],
  ])('%j → %j', (name, expected) => {
    expect(initials(name)).toBe(expected)
  })
})

describe('avatarTone', () => {
  it('is stable for an id and spreads different ids over the palette', () => {
    expect(avatarTone('00000000-0000-4000-8000-000000000003')).toBe(avatarTone('00000000-0000-4000-8000-000000000003'))
    const tones = new Set(Array.from({ length: 12 }, (_, i) => avatarTone(`00000000-0000-4000-8000-0000000000${String(i + 1).padStart(2, '0')}`)))
    expect(tones.size).toBeGreaterThan(5)
    for (const tone of tones) expect(tone).toMatch(/^bg-avatar-([1-9]|10)$/)
  })
})
