// Pure helpers for the recap screen: wording, chart rows, dates. Unit-tested.
import type { RecapDto, RecapSummaryDto } from '@/app/_server/recap'
import { isKudoCategory, KUDO_CATEGORY_LABELS } from '@/lib/core/kudos/domain/kudo'
import type { UiMessage } from '../wall/messages'

export interface ChartRow {
  readonly label: string
  readonly value: number
  /** Bar length, 0–100, relative to the largest value. */
  readonly percent: number
}

export const chartRows = (pairs: readonly (readonly [string, number])[]): readonly ChartRow[] => {
  const max = Math.max(0, ...pairs.map(([, value]) => value))
  return pairs.map(([label, value]) => ({ label, value, percent: max > 0 ? (value / max) * 100 : 0 }))
}

export const categoryLabel = (category: string): string => (isKudoCategory(category) ? KUDO_CATEGORY_LABELS[category] : category)

export const weeklyRows = (recap: RecapDto) => chartRows(recap.stats.perWeek.map((week) => [week.label, week.kudos]))
export const categoryRows = (recap: RecapDto) => chartRows(recap.stats.perCategory.map((total) => [categoryLabel(total.category), total.points]))

/** "Dec 15, 9:00 AM" in the company time zone. */
export const formatGeneratedAt = (iso: string, timeZone: string) =>
  new Intl.DateTimeFormat('en-US', { timeZone, month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }).format(new Date(iso))

/** The calm line shown instead of a summary. Null when the summary is ready. */
export const summaryNotice = (summary: RecapSummaryDto, timeZone: string): string | null => {
  switch (summary.state) {
    case 'ready':
      return null
    case 'emptyMonth':
      return 'No kudos were given this month, so there is nothing to summarize yet.'
    case 'notGenerated':
      return 'The summary for this month has not been generated yet. The numbers and charts below are live.'
    case 'unavailable':
      return summary.retryAt
        ? `The summary is unavailable right now. It can be written again after ${formatGeneratedAt(summary.retryAt, timeZone)}. The numbers and charts below are live.`
        : 'The summary is unavailable right now. The numbers and charts below are live.'
  }
}

/** Wording for a failed Regenerate, by _tag. */
export const regenerateMessageFor = (error: { tag: string; message: string }): UiMessage => {
  switch (error.tag) {
    case 'Cooldown':
      return { text: 'The summary was written less than 10 minutes ago. Try again in a few minutes.' }
    case 'Unauthorized':
      return { text: 'Only an admin can regenerate the summary.' }
    case 'Conflict':
      return { text: 'The summary writer is not available right now. The current summary stays as it is.' }
    case 'Validation':
      return { text: error.message }
    default:
      return { text: 'The summary could not be written right now. The current summary stays as it is.' }
  }
}
