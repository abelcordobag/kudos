import { describe, expect, it } from 'vitest'
import { dayKey, dayOf, monthKey, monthOf, startOfDay, startOfMonth, startOfNextDay, startOfNextMonth, zonedParts } from './calendar'

const NY = 'America/New_York'
const at = (iso: string) => new Date(iso)

describe('calendar in the company time zone', () => {
  it('reads the wall clock of the zone', () => {
    expect(zonedParts(at('2026-12-14T15:30:00Z'), NY)).toEqual({ year: 2026, month: 12, day: 14, hour: 10, minute: 30, second: 0 })
  })

  it('starts the month at local midnight of day 1 (EST, UTC-5)', () => {
    expect(startOfMonth(at('2026-12-14T15:30:00Z'), NY)).toEqual(at('2026-12-01T05:00:00Z'))
  })

  it('treats the first minutes of day 1 as the new month', () => {
    const now = at('2026-12-01T05:30:00Z') // 00:30 on Dec 1 in New York

    expect(monthKey(now, NY)).toBe('2026-12')
    expect(startOfMonth(now, NY)).toEqual(at('2026-12-01T05:00:00Z'))
  })

  it('keeps an instant that is already next month in UTC in the previous local month', () => {
    const now = at('2026-12-01T03:00:00Z') // 22:00 on Nov 30 in New York

    expect(monthKey(now, 'UTC')).toBe('2026-12')
    expect(monthKey(now, NY)).toBe('2026-11')
    // Nov 1 2026 starts on daylight time (UTC-4).
    expect(startOfMonth(now, NY)).toEqual(at('2026-11-01T04:00:00Z'))
    expect(startOfNextMonth(now, NY)).toEqual(at('2026-12-01T05:00:00Z'))
  })

  it('rolls the year over in December', () => {
    expect(startOfNextMonth(at('2026-12-31T12:00:00Z'), NY)).toEqual(at('2027-01-01T05:00:00Z'))
  })

  it('computes days in the zone across a daylight-saving change', () => {
    const now = at('2026-03-08T12:00:00Z') // Mar 8 2026: clocks go forward at 02:00

    expect(dayKey(now, NY)).toBe('2026-03-08')
    expect(startOfDay(now, NY)).toEqual(at('2026-03-08T05:00:00Z'))
    expect(startOfDay(at('2026-03-09T12:00:00Z'), NY)).toEqual(at('2026-03-09T04:00:00Z'))
  })

  it('works for any IANA zone', () => {
    expect(startOfMonth(at('2026-07-15T00:00:00Z'), 'Asia/Tokyo')).toEqual(at('2026-06-30T15:00:00Z'))
    expect(startOfMonth(at('2026-07-15T00:00:00Z'), 'UTC')).toEqual(at('2026-07-01T00:00:00Z'))
  })

  it('gives half-open day and month intervals in the zone, including 23-hour days', () => {
    expect(dayOf(at('2026-12-15T04:30:00Z'), NY)).toEqual({ from: at('2026-12-14T05:00:00Z'), to: at('2026-12-15T05:00:00Z') })
    expect(startOfNextDay(at('2026-03-08T12:00:00Z'), NY)).toEqual(at('2026-03-09T04:00:00Z'))
    expect(startOfNextDay(at('2026-12-31T12:00:00Z'), NY)).toEqual(at('2027-01-01T05:00:00Z'))
    expect(monthOf(at('2026-12-01T03:00:00Z'), NY)).toEqual({ from: at('2026-11-01T04:00:00Z'), to: at('2026-12-01T05:00:00Z') })
  })
})
