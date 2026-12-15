// Entry-adapter handlers for the public reads of the welcome page: execute,
// shape DTOs, map _tag. Nothing here is about the viewer: these run before
// sign-in and return only data the demo already shows everyone.
import type { GetGameRules } from '@/lib/core/allowance/use-cases/GetGameRules'
import type { PublicKudo, TopReceiver } from '@/lib/core/kudos/domain/types'
import type { GetLatestKudo } from '@/lib/core/kudos/use-cases/GetLatestKudo'
import type { ListTopReceivers } from '@/lib/core/kudos/use-cases/ListTopReceivers'
import type { CatalogReward } from '@/lib/core/rewards/domain/reward'
import type { ListRewardCatalog } from '@/lib/core/rewards/use-cases/ListRewardCatalog'
import type { ListActiveUsers } from '@/lib/core/user/use-cases/ListActiveUsers'
import { z } from 'zod'
import { type ActionResult, failure, fromZod, success } from './actionResult'

type Runs<U extends { execute: (...args: never[]) => unknown }> = Pick<U, 'execute'>

export interface GameRulesDto {
  readonly monthlyAllowance: number
  readonly pointsMin: number
  readonly pointsMax: number
  readonly kudosPerReceiverPerDay: number
  readonly month: string
  readonly resetsAt: string
}

export interface PersonDto {
  readonly id: string
  readonly name: string
  readonly avatarUrl: string | null
}

export interface PublicKudoDto {
  readonly id: string
  readonly sender: PersonDto
  readonly receiver: PersonDto
  readonly points: number
  /** Untrusted text: rendered as a text node, never as HTML. */
  readonly message: string
  readonly category: string
  readonly createdAt: string
  readonly reactions: PublicKudo['reactions']
}

export interface TopReceiverDto extends PersonDto {
  readonly points: number
}

export type RewardDto = { readonly [K in keyof CatalogReward]: K extends 'id' ? string : CatalogReward[K] }

export interface PlayerDto {
  readonly id: string
  readonly name: string
  readonly canAdminister: boolean
}

export async function handleGetGameRules(useCase: Runs<GetGameRules>): Promise<ActionResult<GameRulesDto>> {
  const result = await useCase.execute()
  return result.ok ? success({ ...result.value, resetsAt: result.value.resetsAt.toISOString() }) : failure(result.error)
}

export async function handleGetLatestKudo(useCase: Runs<GetLatestKudo>): Promise<ActionResult<PublicKudoDto | null>> {
  const result = await useCase.execute()
  if (!result.ok) return failure(result.error)
  const kudo = result.value
  if (kudo === null) return success(null)
  return success({
    id: kudo.id,
    sender: { id: kudo.sender.id, name: kudo.sender.name, avatarUrl: kudo.sender.avatarUrl },
    receiver: { id: kudo.receiver.id, name: kudo.receiver.name, avatarUrl: kudo.receiver.avatarUrl },
    points: kudo.points,
    message: kudo.message,
    category: kudo.category,
    createdAt: kudo.createdAt.toISOString(),
    reactions: { ...kudo.reactions },
  })
}

const toTopReceiverDto = ({ person, points }: TopReceiver): TopReceiverDto => ({ id: person.id, name: person.name, avatarUrl: person.avatarUrl, points })

const topReceiversSchema = z.strictObject({ limit: z.number() })

export async function handleListTopReceivers(useCase: Runs<ListTopReceivers>, raw: unknown): Promise<ActionResult<readonly TopReceiverDto[]>> {
  const parsed = topReceiversSchema.safeParse(raw)
  if (!parsed.success) return fromZod(parsed.error)
  const result = await useCase.execute({ limit: parsed.data.limit })
  return result.ok ? success(result.value.map(toTopReceiverDto)) : failure(result.error)
}

export async function handleListRewardCatalog(useCase: Runs<ListRewardCatalog>): Promise<ActionResult<readonly RewardDto[]>> {
  const result = await useCase.execute()
  return result.ok
    ? success(result.value.map(({ id, name, description, cost, type, stock, label }) => ({ id, name, description, cost, type, stock, label })))
    : failure(result.error)
}

export async function handleListPlayers(useCase: Runs<ListActiveUsers>): Promise<ActionResult<readonly PlayerDto[]>> {
  const result = await useCase.execute()
  return result.ok ? success(result.value.map(({ id, name, canAdminister }) => ({ id, name, canAdminister }))) : failure(result.error)
}
