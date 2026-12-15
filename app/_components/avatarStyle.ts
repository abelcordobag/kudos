/** Up to two initials, as the design shows them ("Sofia Martinez" → "SM"). */
export const initials = (name: string): string =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => [...part][0]?.toUpperCase() ?? '')
    .join('')

// Literal class names, so Tailwind generates them (tokens in globals.css).
const TONES = [
  'bg-avatar-1',
  'bg-avatar-2',
  'bg-avatar-3',
  'bg-avatar-4',
  'bg-avatar-5',
  'bg-avatar-6',
  'bg-avatar-7',
  'bg-avatar-8',
  'bg-avatar-9',
  'bg-avatar-10',
] as const

/** A stable avatar color for a person: the same id always gets the same tone. */
export const avatarTone = (id: string): (typeof TONES)[number] => {
  let hash = 0
  for (const char of id) hash = (hash * 31 + (char.codePointAt(0) ?? 0)) >>> 0
  return TONES[hash % TONES.length] ?? TONES[0]
}
