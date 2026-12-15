import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import type { KudoFeedItemDto } from '@/app/_server/kudos'
import { KudoCard } from './KudoCard'

const kudo: KudoFeedItemDto = {
  id: 'k-1',
  sender: { id: 'u-a', name: 'Ana <b>Bold</b>', avatarUrl: null },
  receiver: { id: 'u-b', name: 'Ben', avatarUrl: null },
  points: 15,
  message: '<script>alert(1)</script> & <img src=x onerror=alert(2)>',
  category: 'saved_the_day',
  createdAt: '2026-12-14T15:00:00.000Z',
  reactions: { clap: 0, heart: 0, rocket: 0 },
  myReactions: [],
}

describe('KudoCard', () => {
  it('renders the message and names as escaped text, never as HTML', () => {
    const html = renderToStaticMarkup(<KudoCard kudo={kudo} timeZone="America/New_York" />)

    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt; &amp; &lt;img src=x onerror=alert(2)&gt;')
    expect(html).toContain('Ana &lt;b&gt;Bold&lt;/b&gt;')
    expect(html).not.toContain('<script')
    expect(html).not.toContain('<img')
  })

  it('shows sender, receiver, points, category label and the time in the company zone', () => {
    const html = renderToStaticMarkup(<KudoCard kudo={kudo} timeZone="America/New_York" />)

    expect(html).toContain('Ben')
    expect(html).toContain('+15')
    expect(html).toContain('Saved the day')
    expect(html).toContain('Dec 14, 10:00 AM')
  })
})
