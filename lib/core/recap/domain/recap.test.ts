import { describe, expect, it } from 'vitest'
import { RecapMonth } from '../../shared/ids'
import { recapKudo } from '../testing/kudos'
import {
  RECAP_HIGHLIGHT_MAX_LENGTH,
  RECAP_QUOTES,
  chooseQuotes,
  cleanHighlights,
  computeStats,
  cooldownEndsAt,
  currentSummary,
  intervalOf,
  monthContaining,
  monthLabel,
  nextMonthKey,
  previousMonthKey,
  weeksOf,
} from './recap'

const NY = 'America/New_York'
const month = (raw: string): RecapMonth => {
  const m = RecapMonth(raw)
  if (!m.ok) throw new Error(raw)
  return m.value
}
const DEC = month('2026-12')

describe('RecapMonth', () => {
  it.each(['2026-12', '2026-01', '1999-10'])('accepts %s', (raw) => expect(RecapMonth(raw).ok).toBe(true))
  it.each(['2026-13', '2026-00', '2026-1', '26-12', '2026-12-01', '', null, undefined, ' 2026-12'])('rejects %s', (raw) => {
    const result = RecapMonth(raw)
    expect(result.ok === false && result.error._tag === 'Validation' && result.error.field).toBe('month')
  })
})

describe('months', () => {
  it('names, steps across years and finds the month of an instant in the company zone', () => {
    expect(monthLabel(DEC)).toBe('December 2026')
    expect(previousMonthKey(DEC)).toBe('2026-11')
    expect(nextMonthKey(DEC)).toBe('2027-01')
    expect(previousMonthKey(month('2027-01'))).toBe('2026-12')
    expect(nextMonthKey(month('2027-01'))).toBe('2027-02')
    // 03:30 UTC on Jan 1 is still Dec 31 in New York.
    expect(monthContaining(new Date('2027-01-01T03:30:00Z'), NY)).toBe('2026-12')
    expect(monthContaining(new Date('2027-01-01T05:00:00Z'), NY)).toBe('2027-01')
  })

  it('reads the month interval in the company zone', () => {
    expect(intervalOf(DEC, NY)).toEqual({ from: new Date('2026-12-01T05:00:00Z'), to: new Date('2027-01-01T05:00:00Z') })
  })

  it('splits a month into weeks of days 1–7, 8–14, 15–21, 22–28 and the rest', () => {
    expect(weeksOf(DEC).map((w) => w.label)).toEqual(['Dec 1–7', 'Dec 8–14', 'Dec 15–21', 'Dec 22–28', 'Dec 29–31'])
    expect(weeksOf(month('2026-02')).map((w) => w.label)).toEqual(['Feb 1–7', 'Feb 8–14', 'Feb 15–21', 'Feb 22–28'])
    expect(weeksOf(month('2028-02')).map((w) => w.label)).toEqual(['Feb 1–7', 'Feb 8–14', 'Feb 15–21', 'Feb 22–28', 'Feb 29'])
    expect(weeksOf(month('2100-02')).length).toBe(4)
    expect(weeksOf(month('2000-02')).length).toBe(5)
    expect(weeksOf(month('2026-04')).at(-1)?.label).toBe('Apr 29–30')
  })
})

describe('computeStats', () => {
  const kudos = [
    recapKudo('Ana', 'Ben', '2026-12-01T15:00:00Z', { points: 20, category: 'saved_the_day', reactions: 2 }),
    recapKudo('Ana', 'Cy', '2026-12-08T04:30:00Z', { points: 5, category: 'saved_the_day' }), // Dec 7, 23:30 in New York
    recapKudo('Ana', 'Ben', '2026-12-09T15:00:00Z', { points: 10, category: 'made_work_fun', reactions: 1 }),
    recapKudo('Ben', 'Ana', '2026-12-30T15:00:00Z', { points: 15, category: 'made_work_fun' }),
    recapKudo('Cy', 'Ana', '2026-12-31T15:00:00Z', { points: 50, category: 'taught_me_something', reactions: 4 }),
  ]

  it('counts kudos, points, people recognized and reactions', () => {
    const stats = computeStats(DEC, kudos, NY)
    expect([stats.kudos, stats.points, stats.peopleRecognized, stats.reactions]).toEqual([5, 100, 3, 7])
  })

  it('buckets kudos per week by the local day', () => {
    expect(computeStats(DEC, kudos, NY).perWeek).toEqual([
      { label: 'Dec 1–7', kudos: 2 },
      { label: 'Dec 8–14', kudos: 1 },
      { label: 'Dec 15–21', kudos: 0 },
      { label: 'Dec 22–28', kudos: 0 },
      { label: 'Dec 29–31', kudos: 2 },
    ])
  })

  it('totals points per category for every category, and ranks the top ones by kudos then points', () => {
    const stats = computeStats(DEC, kudos, NY)
    expect(stats.perCategory).toEqual([
      { category: 'saved_the_day', kudos: 2, points: 25 },
      { category: 'taught_me_something', kudos: 1, points: 50 },
      { category: 'great_teamwork', kudos: 0, points: 0 },
      { category: 'above_and_beyond', kudos: 0, points: 0 },
      { category: 'made_work_fun', kudos: 2, points: 25 },
    ])
    expect(stats.topCategories).toEqual(['saved_the_day', 'made_work_fun', 'taught_me_something'])
    const tie = computeStats(DEC, [recapKudo('A', 'B', '2026-12-02T15:00:00Z', { category: 'made_work_fun', points: 5 }), recapKudo('A', 'C', '2026-12-02T16:00:00Z', { category: 'great_teamwork', points: 9 })], NY)
    expect(tie.topCategories).toEqual(['great_teamwork', 'made_work_fun'])
    const tieOfThree = computeStats(
      DEC,
      [
        recapKudo('A', 'B', '2026-12-02T15:00:00Z', { category: 'made_work_fun', points: 5 }),
        recapKudo('A', 'C', '2026-12-02T16:00:00Z', { category: 'great_teamwork', points: 9 }),
        recapKudo('A', 'D', '2026-12-02T17:00:00Z', { category: 'saved_the_day', points: 7 }),
        recapKudo('A', 'E', '2026-12-02T18:00:00Z', { category: 'above_and_beyond', points: 6 }),
      ],
      NY,
    )
    expect(tieOfThree.topCategories).toEqual(['great_teamwork', 'saved_the_day', 'above_and_beyond'])
  })

  it('ranks who helped the most different people, then by name, top 3', () => {
    const many = [
      ...kudos,
      recapKudo('Dee', 'Ana', '2026-12-02T15:00:00Z'),
      recapKudo('Dee', 'Ben', '2026-12-02T15:00:00Z'),
      recapKudo('Eve', 'Ana', '2026-12-02T15:00:00Z'),
    ]
    expect(computeStats(DEC, many, NY).mostHelpful.map((h) => [h.person.name, h.peopleHelped])).toEqual([
      ['Ana', 2],
      ['Dee', 2],
      ['Ben', 1],
    ])
  })

  it('is all zeros for a month without kudos', () => {
    const stats = computeStats(DEC, [], NY)
    expect([stats.kudos, stats.points, stats.peopleRecognized, stats.reactions]).toEqual([0, 0, 0, 0])
    expect(stats.perWeek.every((w) => w.kudos === 0)).toBe(true)
    expect(stats.topCategories).toEqual([])
    expect(stats.mostHelpful).toEqual([])
  })
})

describe('chooseQuotes', () => {
  const a = recapKudo('Ana', 'Ben', '2026-12-01T15:00:00Z', { message: 'You saved the release', reactions: 1 })
  const b = recapKudo('Ben', 'Cy', '2026-12-02T15:00:00Z', { message: 'Best demo ever', reactions: 5 })
  const c = recapKudo('Cy', 'Ana', '2026-12-03T15:00:00Z', { message: 'Thanks for pairing', reactions: 1 })
  const d = recapKudo('Ana', 'Cy', '2026-12-04T15:00:00Z', { message: 'Great onboarding', reactions: 0 })
  const kudos = [a, b, c, d]

  it('keeps picks that match a stored message word for word, with who sent and received it', () => {
    expect(chooseQuotes(['Thanks for pairing', 'Great onboarding', 'You saved the release'], kudos)).toEqual([
      { text: 'Thanks for pairing', from: 'Cy', to: 'Ana' },
      { text: 'Great onboarding', from: 'Ana', to: 'Cy' },
      { text: 'You saved the release', from: 'Ana', to: 'Ben' },
    ])
  })

  it('drops paraphrases and duplicates and fills with the most reacted, then newest', () => {
    const quotes = chooseQuotes(['you saved the release', 'Best demo ever!', 'Great onboarding', 'Great onboarding'], kudos)
    expect(quotes.map((q) => q.text)).toEqual(['Great onboarding', 'Best demo ever', 'Thanks for pairing'])
    expect(quotes).toHaveLength(RECAP_QUOTES)
  })

  it('never returns more than there are messages, nor more than 3', () => {
    expect(chooseQuotes([], [a])).toEqual([{ text: 'You saved the release', from: 'Ana', to: 'Ben' }])
    expect(chooseQuotes(kudos.map((k) => k.message), kudos)).toHaveLength(3)
    expect(chooseQuotes([a.message], [a, { ...a, id: 'copy', sender: { ...a.sender, name: 'Later' }, reactions: 9 }])).toEqual([{ text: 'You saved the release', from: 'Ana', to: 'Ben' }])
  })
})

describe('cleanHighlights and currentSummary', () => {
  it('trims, drops empty ones, keeps 4 and cuts long ones', () => {
    const long = 'x'.repeat(RECAP_HIGHLIGHT_MAX_LENGTH + 10)
    const result = cleanHighlights(['  One. ', '', '   ', 'Two.', 'Three.', long, 'Five.'])
    expect(result.slice(0, 3)).toEqual(['One.', 'Two.', 'Three.'])
    expect(result).toHaveLength(4)
    expect(result[3]).toHaveLength(RECAP_HIGHLIGHT_MAX_LENGTH)
    expect(result[3]?.endsWith('…')).toBe(true)
    const exact = 'x'.repeat(RECAP_HIGHLIGHT_MAX_LENGTH)
    expect(cleanHighlights([exact])).toEqual([exact])
  })

  it('shows only quotes whose message still exists', () => {
    const kept = recapKudo('Ana', 'Ben', '2026-12-01T15:00:00Z', { message: 'Still here' })
    const summary = { highlights: ['H'], quotes: [{ text: 'Still here', from: 'Ana', to: 'Ben' }, { text: 'Deleted since', from: 'Ana', to: 'Cy' }] }
    expect(currentSummary(summary, [kept])).toEqual({ highlights: ['H'], quotes: [{ text: 'Still here', from: 'Ana', to: 'Ben' }] })
  })

  it('ends the cooldown 10 minutes after the last call', () => {
    expect(cooldownEndsAt(new Date('2026-12-15T10:00:00Z'))).toEqual(new Date('2026-12-15T10:10:00Z'))
  })
})
