// Entry-adapter handlers for managing the reward catalog: parse, brand ids,
// execute, map _tag. Whether the caller may do it and which values are valid
// are decided by the use-cases.
import { z } from 'zod'
import type { Reward } from '@/lib/core/rewards/domain/reward'
import type { CreateReward } from '@/lib/core/rewards/use-cases/CreateReward'
import type { DeactivateReward } from '@/lib/core/rewards/use-cases/DeactivateReward'
import type { DeleteReward } from '@/lib/core/rewards/use-cases/DeleteReward'
import type { ListAllRewards } from '@/lib/core/rewards/use-cases/ListAllRewards'
import type { UpdateReward } from '@/lib/core/rewards/use-cases/UpdateReward'
import { RewardId } from '@/lib/core/shared/ids'
import { type ActionResult, failure, fromZod, invalid, success } from './actionResult'

type Runs<U extends { execute: (...args: never[]) => unknown }> = Pick<U, 'execute'>

export type ManagedRewardDto = { readonly [K in keyof Reward]: K extends 'id' ? string : Reward[K] }

const toDto = ({ id, name, description, cost, type, stock, label, active }: Reward): ManagedRewardDto => ({
  id,
  name,
  description,
  cost,
  type,
  stock,
  label,
  active,
})

/**
 * The editable fields. Unlike other actions this schema strips unknown keys
 * instead of refusing them: the work order says any other field is ignored.
 * Only these six reach the use-case, which whitelists them again.
 */
const rewardFields = {
  name: z.string(),
  description: z.string().default(''),
  cost: z.number(),
  type: z.string(),
  stock: z.number().nullable().default(null),
  active: z.boolean().default(true),
}
const createSchema = z.object(rewardFields)
const updateSchema = z.object({ rewardId: z.string(), ...rewardFields })
const byIdSchema = z.strictObject({ rewardId: z.string() })

const fieldsOf = ({ name, description, cost, type, stock, active }: z.infer<typeof createSchema>) => ({ name, description, cost, type, stock, active })

export async function handleListAllRewards(useCase: Runs<ListAllRewards>): Promise<ActionResult<readonly ManagedRewardDto[]>> {
  const result = await useCase.execute()
  return result.ok ? success(result.value.map(toDto)) : failure(result.error)
}

export async function handleCreateReward(useCase: Runs<CreateReward>, raw: unknown): Promise<ActionResult<ManagedRewardDto>> {
  const parsed = createSchema.safeParse(raw)
  if (!parsed.success) return fromZod(parsed.error)
  const result = await useCase.execute(fieldsOf(parsed.data))
  return result.ok ? success(toDto(result.value)) : failure(result.error)
}

export async function handleUpdateReward(useCase: Runs<UpdateReward>, raw: unknown): Promise<ActionResult<ManagedRewardDto>> {
  const parsed = updateSchema.safeParse(raw)
  if (!parsed.success) return fromZod(parsed.error)
  const rewardId = RewardId(parsed.data.rewardId)
  if (!rewardId.ok) return invalid('Choose a reward', 'rewardId')
  const result = await useCase.execute({ rewardId: rewardId.value, fields: fieldsOf(parsed.data) })
  return result.ok ? success(toDto(result.value)) : failure(result.error)
}

export async function handleDeactivateReward(useCase: Runs<DeactivateReward>, raw: unknown): Promise<ActionResult<ManagedRewardDto>> {
  const parsed = byIdSchema.safeParse(raw)
  if (!parsed.success) return fromZod(parsed.error)
  const rewardId = RewardId(parsed.data.rewardId)
  if (!rewardId.ok) return invalid('Choose a reward', 'rewardId')
  const result = await useCase.execute({ rewardId: rewardId.value })
  return result.ok ? success(toDto(result.value)) : failure(result.error)
}

export async function handleDeleteReward(useCase: Runs<DeleteReward>, raw: unknown): Promise<ActionResult<{ readonly id: string }>> {
  const parsed = byIdSchema.safeParse(raw)
  if (!parsed.success) return fromZod(parsed.error)
  const rewardId = RewardId(parsed.data.rewardId)
  if (!rewardId.ok) return invalid('Choose a reward', 'rewardId')
  const result = await useCase.execute({ rewardId: rewardId.value })
  return result.ok ? success({ id: rewardId.value }) : failure(result.error)
}
