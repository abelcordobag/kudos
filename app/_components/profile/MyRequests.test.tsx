import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import type { RedemptionDto } from '@/app/_server/redemption'
import { MyRequests } from './MyRequests'
import { requestNote, statusOf } from './requests'

const request = (over: Partial<RedemptionDto>): RedemptionDto => ({
  id: 'red-1',
  requester: { id: 'u-ana', name: 'Ana' },
  reward: { id: 'r-mug', name: 'Insulated mug', type: 'merch' },
  points: 80,
  status: 'pending',
  adminNote: null,
  requestedAt: '2026-12-15T15:00:00.000Z',
  decidedAt: null,
  ...over,
})

describe('statusOf and requestNote', () => {
  it.each([
    ['pending', 'Pending approval', 'pending', 'XP on hold until HR decides'],
    ['approved', 'Approved', 'approved', '80 XP spent'],
    ['rejected', 'Rejected', 'rejected', '80 XP returned to your balance'],
  ])('%s', (status, label, tone, note) => {
    expect(statusOf(status)).toEqual({ label, tone })
    expect(requestNote({ status, adminNote: null, points: 80 })).toBe(note)
  })

  it("shows HR's note instead of the default line", () => {
    expect(requestNote({ status: 'rejected', adminNote: 'After the freeze', points: 80 })).toBe('Note from HR: After the freeze')
  })
})

describe('MyRequests', () => {
  const points = { received: 200, reserved: 80, spent: 40, available: 80 }

  it('shows the XP to spend, on hold and spent', () => {
    const html = renderToStaticMarkup(<MyRequests points={points} requests={[]} timeZone="America/New_York" />)
    expect(html).toContain('>80<')
    expect(html).toContain('80 XP on hold for pending requests · 40 XP spent on approved requests')
    expect(html).toContain('No requests yet')
  })

  it('lists each request with its status, and renders the admin note as text', () => {
    const html = renderToStaticMarkup(
      <MyRequests
        points={points}
        requests={[request({ status: 'approved' }), request({ id: 'red-2', status: 'rejected', adminNote: '<img src=x onerror=alert(1)>' })]}
        timeZone="America/New_York"
      />,
    )
    expect(html).toContain('Approved')
    expect(html).toContain('80 XP spent')
    expect(html).toContain('Rejected')
    expect(html).toContain('Note from HR: &lt;img src=x onerror=alert(1)&gt;')
    expect(html).not.toContain('<img')
    expect(html).toContain('Dec 15')
  })

  it('says when the requests or the balance could not be loaded', () => {
    const html = renderToStaticMarkup(<MyRequests points={null} requests={null} timeZone="America/New_York" />)
    expect(html).toContain('Balance unavailable')
    expect(html).toContain('Your requests could not be loaded')
  })
})
