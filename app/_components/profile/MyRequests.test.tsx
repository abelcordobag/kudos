import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import type { KudoFeedItemDto } from '@/app/_server/kudos'
import type { RedemptionDto } from '@/app/_server/redemption'
import { Balances } from './Balances'
import { KudoList } from './KudoList'
import { MyRequests } from './MyRequests'
import { requestNote, statusOf } from './requests'

const NY = 'America/New_York'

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

const kudo = (over: Partial<KudoFeedItemDto>): KudoFeedItemDto => ({
  id: 'k-1',
  sender: { id: 'u-liam', name: 'Liam Carter', avatarUrl: null },
  receiver: { id: 'u-ana', name: 'Ana Lopez', avatarUrl: null },
  points: 20,
  message: 'Thanks for pairing on the flaky test',
  category: 'saved_the_day',
  createdAt: '2026-12-14T15:00:00.000Z',
  reactions: { clap: 0, heart: 0, rocket: 0 },
  myReactions: [],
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
  it('lists each request with its status, and renders the admin note as text', () => {
    const html = renderToStaticMarkup(
      <MyRequests requests={[request({ status: 'approved' }), request({ id: 'red-2', status: 'rejected', adminNote: '<img src=x onerror=alert(1)>' })]} timeZone={NY} />,
    )
    expect(html).toContain('Approved')
    expect(html).toContain('80 XP spent')
    expect(html).toContain('Rejected')
    expect(html).toContain('Note from HR: &lt;img src=x onerror=alert(1)&gt;')
    expect(html).not.toContain('<img')
    expect(html).toContain('Dec 15')
  })

  it('has an empty state and a load failure message', () => {
    expect(renderToStaticMarkup(<MyRequests requests={[]} timeZone={NY} />)).toContain('No requests yet')
    expect(renderToStaticMarkup(<MyRequests requests={null} timeZone={NY} />)).toContain('Your requests could not be loaded')
  })
})

describe('Balances', () => {
  const allowance = { remaining: 40, given: 60, monthlyAllowance: 100, month: '2026-12', resetsAt: '2027-01-01T05:00:00.000Z' }
  const points = { received: 200, reserved: 80, spent: 40, available: 80 }

  it('shows points to give (expiring) and XP to spend (on hold, spent) as two separate balances', () => {
    const html = renderToStaticMarkup(<Balances allowance={allowance} points={points} timeZone={NY} />)
    expect(html).toContain('POINTS TO GIVE')
    expect(html).toContain('of 100 this month · 60 given')
    expect(html).toContain('they expire on Jan 1')
    expect(html).toContain('aria-valuenow="40"')
    expect(html).toContain('width:40%')
    expect(html).toContain('XP TO SPEND')
    expect(html).toContain('of 200 received from teammates')
    expect(html).toContain('80 XP on hold for pending requests · 40 XP spent on approved requests')
  })

  it('caps the bar and copes with a zero allowance', () => {
    expect(renderToStaticMarkup(<Balances allowance={{ ...allowance, remaining: 0, monthlyAllowance: 0 }} points={points} timeZone={NY} />)).toContain('width:0%')
  })

  it('says when a balance could not be loaded', () => {
    const html = renderToStaticMarkup(<Balances allowance={null} points={null} timeZone={NY} />)
    expect(html).toContain('Allowance unavailable')
    expect(html).toContain('Balance unavailable')
  })
})

describe('KudoList', () => {
  it('shows the other person, points, category, date and message, as text', () => {
    const page = { items: [kudo({ message: '<script>x</script>' })], nextCursor: null }
    const received = renderToStaticMarkup(<KudoList side="received" page={page} timeZone={NY} />)
    const given = renderToStaticMarkup(<KudoList side="given" page={page} timeZone={NY} />)

    expect(received).toContain('Kudos received')
    expect(received).toContain('Liam Carter')
    expect(received).toContain('+20')
    expect(received).toContain('Saved the day')
    expect(received).toContain('Dec 14')
    expect(received).toContain('&lt;script&gt;x&lt;/script&gt;')
    expect(received).not.toContain('<script>')

    expect(given).toContain('Kudos given')
    expect(given).toContain('Ana Lopez')
    expect(given).not.toContain('Liam Carter')
    expect(given).toContain('-20')
  })

  it('says when only the latest are shown', () => {
    const html = renderToStaticMarkup(<KudoList side="received" page={{ items: [kudo({})], nextCursor: 'c' }} timeZone={NY} />)
    expect(html).toContain('Showing your latest 1.')
  })

  it('has a friendly empty state on each side, and a load failure message', () => {
    expect(renderToStaticMarkup(<KudoList side="received" page={{ items: [], nextCursor: null }} timeZone={NY} />)).toContain('No kudos received yet')
    expect(renderToStaticMarkup(<KudoList side="given" page={{ items: [], nextCursor: null }} timeZone={NY} />)).toContain('You have not given kudos yet')
    expect(renderToStaticMarkup(<KudoList side="given" page={null} timeZone={NY} />)).toContain('could not be loaded')
  })
})
