/**
 * Calendar arithmetic in the company's time zone. Pure: it receives the
 * instant (from the Clock port) and the zone (from AppConfig); it never reads
 * the current time itself.
 */

interface ZonedParts {
  readonly year: number
  readonly month: number
  readonly day: number
  readonly hour: number
  readonly minute: number
  readonly second: number
}

const formatters = new Map<string, Intl.DateTimeFormat>()

const formatterFor = (timeZone: string): Intl.DateTimeFormat => {
  let formatter = formatters.get(timeZone)
  if (!formatter) {
    formatter = new Intl.DateTimeFormat('en-US', {
      timeZone,
      hourCycle: 'h23',
      year: 'numeric',
      month: 'numeric',
      day: 'numeric',
      hour: 'numeric',
      minute: 'numeric',
      second: 'numeric',
    })
    formatters.set(timeZone, formatter)
  }
  return formatter
}

/** Wall-clock fields of `instant` as seen in `timeZone`. */
export const zonedParts = (instant: Date, timeZone: string): ZonedParts => {
  const parts: Record<string, number> = {}
  for (const part of formatterFor(timeZone).formatToParts(instant)) {
    if (part.type !== 'literal') parts[part.type] = Number(part.value)
  }
  return {
    year: parts.year ?? 0,
    month: parts.month ?? 0,
    day: parts.day ?? 0,
    hour: parts.hour ?? 0,
    minute: parts.minute ?? 0,
    second: parts.second ?? 0,
  }
}

/** Offset of `timeZone` from UTC at `instant`, in milliseconds (New York in winter: -5h). */
const offsetAt = (instant: Date, timeZone: string): number => {
  const p = zonedParts(instant, timeZone)
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second)
  return asUtc - Math.floor(instant.getTime() / 1000) * 1000
}

/** The instant at which the wall clock of `timeZone` shows the given local date and time. */
const instantOfWallTime = (timeZone: string, year: number, month: number, day: number): Date => {
  const guess = Date.UTC(year, month - 1, day)
  const first = guess - offsetAt(new Date(guess), timeZone)
  const second = guess - offsetAt(new Date(first), timeZone)
  return new Date(second)
}

/** First instant of the month that contains `instant`, in `timeZone`. */
export const startOfMonth = (instant: Date, timeZone: string): Date => {
  const { year, month } = zonedParts(instant, timeZone)
  return instantOfWallTime(timeZone, year, month, 1)
}

/** First instant of the next month, in `timeZone`. */
export const startOfNextMonth = (instant: Date, timeZone: string): Date => {
  const { year, month } = zonedParts(instant, timeZone)
  return month === 12 ? instantOfWallTime(timeZone, year + 1, 1, 1) : instantOfWallTime(timeZone, year, month + 1, 1)
}

/** A half-open interval of instants: from ≤ t < to. */
export interface Interval {
  readonly from: Date
  readonly to: Date
}

/** The local calendar month `year`-`month` (1–12) in `timeZone`. */
export const monthIntervalOf = (year: number, month: number, timeZone: string): Interval => ({
  from: instantOfWallTime(timeZone, year, month, 1),
  to: month === 12 ? instantOfWallTime(timeZone, year + 1, 1, 1) : instantOfWallTime(timeZone, year, month + 1, 1),
})

/** First instant of the day that contains `instant`, in `timeZone`. */
export const startOfDay = (instant: Date, timeZone: string): Date => {
  const { year, month, day } = zonedParts(instant, timeZone)
  return instantOfWallTime(timeZone, year, month, day)
}

/** First instant of the next day, in `timeZone` (a day can be 23 or 25 hours long). */
export const startOfNextDay = (instant: Date, timeZone: string): Date => {
  const { year, month, day } = zonedParts(instant, timeZone)
  return instantOfWallTime(timeZone, year, month, day + 1)
}

/** The local month that contains `instant`. */
export const monthOf = (instant: Date, timeZone: string): Interval => ({
  from: startOfMonth(instant, timeZone),
  to: startOfNextMonth(instant, timeZone),
})

/** The local day that contains `instant`. */
export const dayOf = (instant: Date, timeZone: string): Interval => ({
  from: startOfDay(instant, timeZone),
  to: startOfNextDay(instant, timeZone),
})

const pad = (n: number): string => String(n).padStart(2, '0')

/** "YYYY-MM" of `instant` in `timeZone`. */
export const monthKey = (instant: Date, timeZone: string): string => {
  const { year, month } = zonedParts(instant, timeZone)
  return `${year}-${pad(month)}`
}

/** "YYYY-MM-DD" of `instant` in `timeZone`. */
export const dayKey = (instant: Date, timeZone: string): string => {
  const { year, month, day } = zonedParts(instant, timeZone)
  return `${year}-${pad(month)}-${pad(day)}`
}
