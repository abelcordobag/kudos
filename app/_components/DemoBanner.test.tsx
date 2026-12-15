import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { DemoBanner } from './DemoBanner'

const text = (html: string) => html.replace(/<[^>]+>/g, '')

describe('DemoBanner', () => {
  it('says everything the public demo must disclose, with the configured interval', () => {
    const shown = text(renderToStaticMarkup(<DemoBanner resetIntervalHours={6} />))

    expect(shown).toContain('This is a public demo.')
    expect(shown).toContain('Anyone can sign in as any user, including the admin, to try every flow.')
    expect(shown).toContain('The data is fictional and resets every 6 hours.')
    expect(shown).toContain('Every action is recorded, malicious ones included.')
    expect(shown).toContain('In a real deployment the admin role would come from the identity provider.')
  })

  it('does not promise a reset when it is disabled, and says "hour" for one', () => {
    expect(text(renderToStaticMarkup(<DemoBanner resetIntervalHours={null} />))).toContain('The data is fictional. Every action')
    expect(text(renderToStaticMarkup(<DemoBanner resetIntervalHours={1} />))).toContain('resets every 1 hour.')
  })

  it('uses the theme tokens (it follows dark and light) and has no dismiss control', () => {
    const html = renderToStaticMarkup(<DemoBanner resetIntervalHours={6} />)

    expect(html).toContain('bg-accent text-on-accent')
    expect(html).not.toContain('<button')
  })
})
