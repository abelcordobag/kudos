// Entry-adapter handlers for the monthly recap: parse, brand the month, execute, map _tag.
import { z } from 'zod'
import type { CategoryTotal, Helper, RecapQuote, WeekBucket } from '@/lib/core/recap/domain/recap'
import type { GetRecap, RecapView } from '@/lib/core/recap/use-cases/GetRecap'
import type { RegenerateRecap } from '@/lib/core/recap/use-cases/RegenerateRecap'
import { RecapMonth } from '@/lib/core/shared/ids'
import { type ActionResult, failure, fromZod, invalid, success } from './actionResult'

type Runs<U extends { execute: (...args: never[]) => unknown }> = Pick<U, 'execute'>

export type RecapSummaryDto =
  | { readonly state: 'ready'; readonly highlights: readonly string[]; readonly quotes: readonly RecapQuote[]; readonly generatedAt: string }
  | { readonly state: 'emptyMonth' }
  | { readonly state: 'notGenerated' }
  | { readonly state: 'unavailable'; readonly retryAt: string | null }

export interface RecapDto {
  readonly month: string
  readonly label: string
  readonly isCurrentMonth: boolean
  readonly previousMonth: string
  readonly nextMonth: string | null
  readonly stats: {
    readonly kudos: number
    readonly points: number
    readonly peopleRecognized: number
    readonly reactions: number
    readonly perWeek: readonly WeekBucket[]
    readonly perCategory: readonly CategoryTotal[]
    readonly topCategories: readonly string[]
    readonly mostHelpful: readonly { readonly name: string; readonly peopleHelped: number }[]
  }
  readonly summary: RecapSummaryDto
  readonly canRegenerate: boolean
}

const toDto = (view: RecapView): RecapDto => ({
  month: view.month,
  label: view.label,
  isCurrentMonth: view.isCurrentMonth,
  previousMonth: view.previousMonth,
  nextMonth: view.nextMonth,
  stats: {
    ...view.stats,
    mostHelpful: view.stats.mostHelpful.map((helper: Helper) => ({ name: helper.person.name, peopleHelped: helper.peopleHelped })),
  },
  summary:
    view.summary.state === 'ready'
      ? { ...view.summary, generatedAt: view.summary.generatedAt.toISOString() }
      : view.summary.state === 'unavailable'
        ? { state: 'unavailable', retryAt: view.summary.retryAt?.toISOString() ?? null }
        : view.summary,
  canRegenerate: view.canRegenerate,
})

/** `?month=` as the page receives it: a "YYYY-MM" string, absent, or something else (refused). */
export async function handleGetRecap(useCase: Runs<GetRecap>, rawMonth: string | string[] | undefined): Promise<ActionResult<RecapDto>> {
  if (Array.isArray(rawMonth)) return invalid('Month must look like 2026-12', 'month')
  let month: RecapMonth | undefined
  if (rawMonth !== undefined) {
    const branded = RecapMonth(rawMonth)
    if (!branded.ok) return failure(branded.error)
    month = branded.value
  }
  const result = await useCase.execute(month === undefined ? {} : { month })
  return result.ok ? success(toDto(result.value)) : failure(result.error)
}

const regenerateSchema = z.strictObject({ month: z.string() })

export async function handleRegenerateRecap(useCase: Runs<RegenerateRecap>, raw: unknown): Promise<ActionResult<{ month: string; generatedAt: string }>> {
  const parsed = regenerateSchema.safeParse(raw)
  if (!parsed.success) return fromZod(parsed.error)
  const month = RecapMonth(parsed.data.month)
  if (!month.ok) return failure(month.error)
  const result = await useCase.execute({ month: month.value })
  return result.ok ? success({ month: result.value.month, generatedAt: result.value.generatedAt.toISOString() }) : failure(result.error)
}
