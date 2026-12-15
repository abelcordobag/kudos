import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import type { PlayerDto } from '@/app/_server/welcome'
import { PlayerSelect, playerAccessibleName } from './PlayerSelect'

const players: PlayerDto[] = [
  { id: '00000000-0000-4000-8000-000000000001', name: 'Ava Thompson', canAdminister: true },
  { id: '00000000-0000-4000-8000-000000000005', name: 'Mia Chen', canAdminister: false },
]

describe('PlayerSelect', () => {
  it('names each card "<name>, <role>"', () => {
    expect(players.map(playerAccessibleName)).toEqual(['Ava Thompson, HR admin', 'Mia Chen, Member'])
  })

  it('renders native, required radio inputs named userId inside the form, so a pick works before hydration', () => {
    const html = renderToStaticMarkup(<PlayerSelect players={players} />)

    const radios = html.match(/<input[^>]*type="radio"[^>]*>/g) ?? []
    expect(radios).toHaveLength(2)
    for (const radio of radios) {
      expect(radio).toContain('name="userId"')
      expect(radio).toContain('required')
    }
    expect(radios[1]).toContain('value="00000000-0000-4000-8000-000000000005"')
    expect(radios[1]).toContain('aria-label="Mia Chen, Member"')
    // No hidden field filled by script, and Start is not disabled until a script runs.
    expect(html).not.toContain('type="hidden" name="userId"')
    expect(html).toMatch(/<button type="submit" class="[^"]*">Start<\/button>/)
    // Initials and the visible text are hidden from assistive tech; the input carries the name.
    expect(html).toMatch(/aria-hidden="true"[^>]*>MC<\/span>/)
    expect(html).toMatch(/<span class="min-w-0 flex-1" aria-hidden="true"><span[^>]*>Mia Chen<\/span>/)
  })
})
