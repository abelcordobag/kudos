import { KUDO_CATEGORIES, type KudoCategory } from '../../kudos/domain/kudo'
import { type Interval, monthIntervalOf, monthKey, zonedParts } from '../../shared/calendar'
import { RecapMonth, type UserId } from '../../shared/ids'

/** At most one LLM call per month's recap in this window (spend guard for the public demo). */
export const RECAP_COOLDOWN_MS = 10 * 60 * 1000
/** Quotes shown under the summary, each one a stored kudo message word for word. */
export const RECAP_QUOTES = 3
/** The writer's prose is cut to this many highlights of at most this many characters. */
export const RECAP_HIGHLIGHTS_MAX = 4
export const RECAP_HIGHLIGHT_MAX_LENGTH = 600
/** How many people "who helped the most people" lists. */
export const RECAP_TOP_PEOPLE = 3

const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'] as const
const SHORT_MONTH_NAMES = MONTH_NAMES.map((name) => name.slice(0, 3))

export interface RecapPerson {
  readonly id: UserId
  readonly name: string
}

/** One active kudo of the month, as the recap reads it. */
export interface RecapKudo {
  readonly id: string
  readonly sender: RecapPerson
  readonly receiver: RecapPerson
  readonly points: number
  readonly category: KudoCategory
  readonly message: string
  readonly createdAt: Date
  readonly reactions: number
}

export interface WeekBucket {
  /** "Dec 1–7" */
  readonly label: string
  readonly kudos: number
}

export interface CategoryTotal {
  readonly category: KudoCategory
  readonly kudos: number
  readonly points: number
}

export interface Helper {
  readonly person: RecapPerson
  /** Distinct people this person gave kudos to. */
  readonly peopleHelped: number
}

/** Numbers of a month, computed from the kudos only. The LLM never computes any of them. */
export interface RecapStats {
  readonly kudos: number
  readonly points: number
  readonly peopleRecognized: number
  readonly reactions: number
  readonly perWeek: readonly WeekBucket[]
  /** Every category, in vocabulary order, with zeros. */
  readonly perCategory: readonly CategoryTotal[]
  /** Categories with kudos, most kudos first (then most points), at most 3. */
  readonly topCategories: readonly KudoCategory[]
  readonly mostHelpful: readonly Helper[]
}

export interface RecapQuote {
  readonly text: string
  readonly from: string
  readonly to: string
}

/** The written part of a recap. Highlights are the writer's prose; quotes are verified kudo messages. */
export interface RecapSummary {
  readonly highlights: readonly string[]
  readonly quotes: readonly RecapQuote[]
}

export interface StoredRecap {
  readonly month: RecapMonth
  readonly summary: RecapSummary
  readonly generatedAt: Date
}

/**
 * The month that contains `instant` (from the Clock), in `timeZone`. Not input:
 * monthKey always yields a valid key, so a failure is a programmer error.
 */
export const monthContaining = (instant: Date, timeZone: string): RecapMonth => {
  const month = RecapMonth(monthKey(instant, timeZone))
  if (!month.ok) throw new Error('monthKey produced an invalid month')
  return month.value
}

/** Year and month (1–12) of a "YYYY-MM" key. */
export const partsOf = (month: RecapMonth): { year: number; month: number } => {
  const [year, value] = month.split('-').map(Number)
  return { year: year ?? 0, month: value ?? 0 }
}

/** "December 2026" */
export const monthLabel = (month: RecapMonth): string => {
  const parts = partsOf(month)
  return `${MONTH_NAMES[parts.month - 1]} ${parts.year}`
}

export const intervalOf = (month: RecapMonth, timeZone: string): Interval => {
  const parts = partsOf(month)
  return monthIntervalOf(parts.year, parts.month, timeZone)
}

const key = (year: number, month: number): string => `${year}-${String(month).padStart(2, '0')}`

/** The month before, as a key (branding is the caller's business). */
export const previousMonthKey = (month: RecapMonth): string => {
  const { year, month: m } = partsOf(month)
  return m === 1 ? key(year - 1, 12) : key(year, m - 1)
}

export const nextMonthKey = (month: RecapMonth): string => {
  const { year, month: m } = partsOf(month)
  return m === 12 ? key(year + 1, 1) : key(year, m + 1)
}

const daysIn = (year: number, month: number): number => [31, year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0) ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1] ?? 30

/** Weeks of a month by day of the month: 1–7, 8–14, 15–21, 22–28, and 29 to the end when it exists. */
export const weeksOf = (month: RecapMonth): readonly { from: number; to: number; label: string }[] => {
  const { year, month: m } = partsOf(month)
  const last = daysIn(year, m)
  const name = SHORT_MONTH_NAMES[m - 1]
  const weeks: { from: number; to: number; label: string }[] = []
  for (let from = 1; from <= last; from += 7) {
    const to = Math.min(from + 6, last)
    weeks.push({ from, to, label: from === to ? `${name} ${from}` : `${name} ${from}–${to}` })
  }
  return weeks
}

/** Every figure of the month, from its kudos. Days are read in the company time zone. */
export const computeStats = (month: RecapMonth, kudos: readonly RecapKudo[], timeZone: string): RecapStats => {
  const weeks = weeksOf(month)
  const perWeek = weeks.map((week) => ({ label: week.label, kudos: 0 }))
  const perCategory = new Map<KudoCategory, { kudos: number; points: number }>(KUDO_CATEGORIES.map((c) => [c, { kudos: 0, points: 0 }]))
  const receivers = new Set<string>()
  const helped = new Map<string, { person: RecapPerson; receivers: Set<string> }>()
  let points = 0
  let reactions = 0

  for (const kudo of kudos) {
    points += kudo.points
    reactions += kudo.reactions
    receivers.add(kudo.receiver.id)
    const day = zonedParts(kudo.createdAt, timeZone).day
    const index = weeks.findIndex((week) => day <= week.to)
    const bucket = perWeek[index]
    if (bucket) perWeek[index] = { ...bucket, kudos: bucket.kudos + 1 }
    const category = perCategory.get(kudo.category)
    if (category) {
      category.kudos += 1
      category.points += kudo.points
    }
    const helper = helped.get(kudo.sender.id) ?? { person: kudo.sender, receivers: new Set<string>() }
    helper.receivers.add(kudo.receiver.id)
    helped.set(kudo.sender.id, helper)
  }

  const totals = KUDO_CATEGORIES.map((category) => ({ category, ...(perCategory.get(category) ?? { kudos: 0, points: 0 }) }))
  const topCategories = totals
    .filter((total) => total.kudos > 0)
    .sort((a, b) => b.kudos - a.kudos || b.points - a.points)
    .slice(0, 3)
    .map((total) => total.category)
  const mostHelpful = [...helped.values()]
    .map((helper) => ({ person: helper.person, peopleHelped: helper.receivers.size }))
    .sort((a, b) => b.peopleHelped - a.peopleHelped || a.person.name.localeCompare(b.person.name))
    .slice(0, RECAP_TOP_PEOPLE)

  return { kudos: kudos.length, points, peopleRecognized: receivers.size, reactions, perWeek, perCategory: totals, topCategories, mostHelpful }
}

/**
 * The quotes to keep: the writer's picks that are a stored message word for
 * word (anything else is dropped), then the most reacted, newest kudos until
 * there are RECAP_QUOTES. Never the same message twice.
 */
export const chooseQuotes = (picked: readonly string[], kudos: readonly RecapKudo[]): readonly RecapQuote[] => {
  const byMessage = new Map<string, RecapKudo>()
  for (const kudo of kudos) if (!byMessage.has(kudo.message)) byMessage.set(kudo.message, kudo)
  const chosen: RecapKudo[] = []
  for (const text of picked) {
    const kudo = byMessage.get(text)
    if (kudo && !chosen.includes(kudo) && chosen.length < RECAP_QUOTES) chosen.push(kudo)
  }
  const rest = [...byMessage.values()]
    .filter((kudo) => !chosen.includes(kudo))
    .sort((a, b) => b.reactions - a.reactions || b.createdAt.getTime() - a.createdAt.getTime())
  for (const kudo of rest) {
    if (chosen.length >= RECAP_QUOTES) break
    chosen.push(kudo)
  }
  return chosen.map((kudo) => ({ text: kudo.message, from: kudo.sender.name, to: kudo.receiver.name }))
}

/** The writer's highlights, trimmed, without empty ones, cut to the limits. */
export const cleanHighlights = (highlights: readonly string[]): readonly string[] =>
  highlights
    .map((text) => text.trim())
    .filter((text) => text.length > 0)
    .slice(0, RECAP_HIGHLIGHTS_MAX)
    .map((text) => (text.length > RECAP_HIGHLIGHT_MAX_LENGTH ? `${text.slice(0, RECAP_HIGHLIGHT_MAX_LENGTH - 1)}…` : text))

/** A cached summary as shown today: quotes whose kudo is gone (deleted, reset) are dropped. */
export const currentSummary = (summary: RecapSummary, kudos: readonly RecapKudo[]): RecapSummary => {
  const messages = new Set(kudos.map((kudo) => kudo.message))
  return { highlights: summary.highlights, quotes: summary.quotes.filter((quote) => messages.has(quote.text)) }
}

/** When the next LLM call for a month may run, given its last attempt. */
export const cooldownEndsAt = (lastAttemptAt: Date): Date => new Date(lastAttemptAt.getTime() + RECAP_COOLDOWN_MS)
