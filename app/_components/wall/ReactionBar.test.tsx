import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { REACTION_EMOJI } from '@/lib/core/kudos/domain/kudo'
import { ReactionBar } from './ReactionBar'

describe('ReactionBar', () => {
  const html = renderToStaticMarkup(<ReactionBar counts={{ clap: 4, heart: 2, rocket: 0 }} mine={['clap']} pending={false} onToggle={() => {}} />)

  it('names each button by reaction and count, and marks yours as pressed', () => {
    expect(html).toContain('aria-label="Clap (4)"')
    expect(html).toContain('aria-label="Love (2)"')
    expect(html).toContain('aria-label="Rocket (0)"')
    expect(html.match(/aria-pressed="true"/g)).toHaveLength(1)
    expect(html).toMatch(/aria-pressed="true"[^>]*aria-label="Clap \(4\)"/)
  })

  it('draws stroke icons hidden from assistive tech, and no emoji', () => {
    expect(html.match(/<svg[^>]*aria-hidden="true"/g)).toHaveLength(3)
    for (const emoji of Object.values(REACTION_EMOJI)) expect(html).not.toContain(emoji)
  })
})
