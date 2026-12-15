// Entry-adapter handlers for redemption requests: parse, brand ids, execute,
// map _tag. No rules here: balance, stock, status and who may decide are all
// enforced by the use-cases.
import { z } from 'zod'
import type { Redemption } from '@/lib/core/redemption/domain/redemption'
import type { DecideRedemption } from '@/lib/core/redemption/use-cases/DecideRedemption'
import type { ListMyRedemptions } from '@/lib/core/redemption/use-cases/ListMyRedemptions'
import type { ListPendingRedemptions } from '@/lib/core/redemption/use-cases/ListPendingRedemptions'
import type { RequestRedemption } from '@/lib/core/redemption/use-cases/RequestRedemption'
import { RedemptionId, RewardId } from '@/lib/core/shared/ids'
import { type ActionResult, failure, fromZod, invalid, success } from './actionResult'

type Runs<U extends { execute: (...args: never[]) => unknown }> = Pick<U, 'execute'>

export interface RedemptionDto {
  readonly id: string
  readonly requester: { readonly id: string; readonly name: string }
  readonly reward: { readonly id: string; readonly name: string; readonly type: string }
  readonly points: number
  readonly status: string
  /** Written by an admin: rendered as text, never as HTML. */
  readonly adminNote: string | null
  readonly requestedAt: string
  readonly decidedAt: string | null
}

const toDto = (r: Redemption): RedemptionDto => ({
  id: r.id,
  requester: { id: r.requester.id, name: r.requester.name },
  reward: { id: r.reward.id, name: r.reward.name, type: r.reward.type },
  points: r.points,
  status: r.status,
  adminNote: r.adminNote,
  requestedAt: r.requestedAt.toISOString(),
  decidedAt: r.decidedAt?.toISOString() ?? null,
})

const list = (result: Awaited<ReturnType<ListMyRedemptions['execute']>>): ActionResult<readonly RedemptionDto[]> =>
  result.ok ? success(result.value.map(toDto)) : failure(result.error)

// Only the reward: the requester is the caller and the cost is the reward's.
const requestSchema = z.strictObject({ rewardId: z.string() })

export async function handleRequestRedemption(useCase: Runs<RequestRedemption>, raw: unknown): Promise<ActionResult<RedemptionDto>> {
  const parsed = requestSchema.safeParse(raw)
  if (!parsed.success) return fromZod(parsed.error)
  const rewardId = RewardId(parsed.data.rewardId)
  if (!rewardId.ok) return invalid('Choose a reward', 'rewardId')

  const result = await useCase.execute({ rewardId: rewardId.value })
  return result.ok ? success(toDto(result.value)) : failure(result.error)
}

export async function handleListMyRedemptions(useCase: Runs<ListMyRedemptions>): Promise<ActionResult<readonly RedemptionDto[]>> {
  return list(await useCase.execute())
}

export interface PendingRedemptionDto extends RedemptionDto {
  /** What the requester can still redeem besides this request. */
  readonly requesterAvailable: number
}

export async function handleListPendingRedemptions(useCase: Runs<ListPendingRedemptions>): Promise<ActionResult<readonly PendingRedemptionDto[]>> {
  const result = await useCase.execute()
  return result.ok
    ? success(result.value.map(({ request, requesterAvailable }) => ({ ...toDto(request), requesterAvailable })))
    : failure(result.error)
}

const decideSchema = z.strictObject({ redemptionId: z.string(), note: z.string().nullable().optional() })

/** Approve or reject: the use-case passed in decides which. */
export async function handleDecideRedemption(useCase: Runs<DecideRedemption>, raw: unknown): Promise<ActionResult<RedemptionDto>> {
  const parsed = decideSchema.safeParse(raw)
  if (!parsed.success) return fromZod(parsed.error)
  const redemptionId = RedemptionId(parsed.data.redemptionId)
  if (!redemptionId.ok) return invalid('Choose a request', 'redemptionId')

  const result = await useCase.execute({ redemptionId: redemptionId.value, note: parsed.data.note ?? null })
  return result.ok ? success(toDto(result.value)) : failure(result.error)
}
