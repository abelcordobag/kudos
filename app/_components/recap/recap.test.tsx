import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import type { RecapDto } from '@/app/_server/recap'
import { BarChart } from './BarChart'
import { chartRows, regenerateMessageFor, summaryNotice } from './recap'
import { RecapScreen } from './RecapScreen'

const NY = 'America/New_York'
const recap = (over: Partial<RecapDto> = {}): RecapDto => ({
  month: '2026-12',
  label: 'December 2026',
  isCurrentMonth: true,
  previousMonth: '2026-11',
  nextMonth: null,
  stats: {
    kudos: 3,
    points: 45,
    peopleRecognized: 2,
    reactions: 4,
    perWeek: [
      { label: 'Dec 1–7', kudos: 2 },
      { label: 'Dec 8–14', kudos: 1 },
    ],
    perCategory: [
      { category: 'saved_the_day', kudos: 2, points: 30 },
      { category: 'made_work_fun', kudos: 1, points: 15 },
    ],
    topCategories: ['saved_the_day', 'made_work_fun'],
    mostHelpful: [{ name: 'Ana', peopleHelped: 2 }],
  },
  summary: { state: 'ready', highlights: ['A month of <b>rescues</b>.'], quotes: [{ text: '<script>alert(1)</script>', from: 'Ana', to: 'Ben' }], generatedAt: '2026-12-15T14:00:00.000Z' },
  canRegenerate: false,
  ...over,
})

describe('chart rows and wording', () => {
  it('scales bars to the largest value and copes with all zeros', () => {
    expect(chartRows([['a', 10], ['b', 5], ['c', 0]])).toEqual([
      { label: 'a', value: 10, percent: 100 },
      { label: 'b', value: 5, percent: 50 },
      { label: 'c', value: 0, percent: 0 },
    ])
    expect(chartRows([['a', 0]])[0]?.percent).toBe(0)
  })

  it('has a calm line for every state without a summary', () => {
    expect(summaryNotice({ state: 'ready', highlights: [], quotes: [], generatedAt: '2026-12-15T14:00:00.000Z' }, NY)).toBeNull()
    expect(summaryNotice({ state: 'emptyMonth' }, NY)).toContain('nothing to summarize')
    expect(summaryNotice({ state: 'notGenerated' }, NY)).toBe('The summary for this month has not been generated yet. The numbers and charts below are live.')
    expect(summaryNotice({ state: 'unavailable', retryAt: null }, NY)).toContain('unavailable right now')
    expect(summaryNotice({ state: 'unavailable', retryAt: '2026-12-15T14:10:00.000Z' }, NY)).toContain('after Dec 15, 9:10 AM')
  })

  it('words each Regenerate failure by tag, never showing an infrastructure message', () => {
    expect(regenerateMessageFor({ tag: 'Cooldown', message: 'x' }).text).toContain('less than 10 minutes ago')
    expect(regenerateMessageFor({ tag: 'Unauthorized', message: 'x' }).text).toBe('Only an admin can regenerate the summary.')
    expect(regenerateMessageFor({ tag: 'Conflict', message: 'x' }).text).toContain('not available')
    expect(regenerateMessageFor({ tag: 'Validation', message: 'There are no kudos in this month to summarize' }).text).toBe('There are no kudos in this month to summarize')
    expect(regenerateMessageFor({ tag: 'Infrastructure', message: 'socket hang up' }).text).not.toContain('socket')
  })
})

describe('BarChart', () => {
  it('labels values, gives each bar a tooltip and an accessible name, and has a table with a total', () => {
    const html = renderToStaticMarkup(<BarChart id="c" title="Kudos per week" subtitle="s" dimension="Week" unit="kudos" rows={chartRows([['Dec 1–7', 2], ['Dec 8–14', 1]])} />)
    expect(html).toContain('aria-label="Dec 1–7: 2 kudos"')
    expect(html).toContain('role="tooltip"')
    expect(html).toContain('width:100%')
    expect(html).toContain('width:50%')
    expect(html).toContain('Show as table')
    expect(html).toMatch(/<th scope="col"[^>]*>Week<\/th>/)
    expect(html).toMatch(/Total<\/th><td[^>]*>3<\/td>/)
    expect(html).toContain('Kudos per week, 3 kudos in total')
  })
})

describe('RecapScreen', () => {
  it('shows tiles, the AI summary with its time, quotes and the live figures, all as text', () => {
    const html = renderToStaticMarkup(<RecapScreen recap={recap()} timeZone={NY} />)
    expect(html).toContain('December 2026')
    expect(html).toContain('Written by AI · updated Dec 15, 9:00 AM')
    expect(html).toContain('A month of &lt;b&gt;rescues&lt;/b&gt;.')
    expect(html).toContain('“&lt;script&gt;alert(1)&lt;/script&gt;”')
    expect(html).not.toContain('<script>')
    expect(html).toContain('Ana (2)')
    expect(html).toContain('Saved the day · Made work fun')
    expect(html).toContain('Points per category')
    expect(html).toContain('href="/recap?month=2026-11"')
    expect(html).not.toContain('Next month')
    expect(html).not.toContain('Regenerate')
  })

  it('shows Regenerate only when the server says the caller may', () => {
    expect(renderToStaticMarkup(<RecapScreen recap={recap({ canRegenerate: true })} timeZone={NY} />)).toContain('Regenerate')
  })

  it('without a summary: the calm notice, no AI badge, the live charts', () => {
    const html = renderToStaticMarkup(<RecapScreen recap={recap({ summary: { state: 'notGenerated' } })} timeZone={NY} />)
    expect(html).toContain('has not been generated yet')
    expect(html).not.toContain('Written by AI')
    expect(html).toContain('Kudos per week')
  })

  it('an empty past month: friendly empty state, no charts, a link to the next month', () => {
    const empty = recap({
      month: '2026-11',
      label: 'November 2026',
      isCurrentMonth: false,
      nextMonth: '2026-12',
      summary: { state: 'emptyMonth' },
      stats: { kudos: 0, points: 0, peopleRecognized: 0, reactions: 0, perWeek: [], perCategory: [], topCategories: [], mostHelpful: [] },
    })
    const html = renderToStaticMarkup(<RecapScreen recap={empty} timeZone={NY} />)
    expect(html).toContain('No kudos in November 2026 yet')
    expect(html).not.toContain('Kudos per week')
    expect(html).toContain('href="/recap?month=2026-12"')
    expect(html).toContain('Full month')
  })
})
