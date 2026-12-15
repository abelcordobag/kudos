// Entry-adapter handlers for kudos: parse, brand ids, execute, map _tag.
// No business rules here: every rule is enforced by the use-case.
import { z } from 'zod'
import { isKudoCategory, type KudoCategory } from '@/lib/core/kudos/domain/kudo'
import type { Kudo, KudoCursor, KudoFeedItem } from '@/lib/core/kudos/domain/types'
import type { GiveKudo } from '@/lib/core/kudos/use-cases/GiveKudo'
import type { ListKudoRecipients } from '@/lib/core/kudos/use-cases/ListKudoRecipients'
import type { ListKudos } from '@/lib/core/kudos/use-cases/ListKudos'
import type { ToggleReaction, ToggleReactionOutput } from '@/lib/core/kudos/use-cases/ToggleReaction'
import { KudoId, UserId } from '@/lib/core/shared/ids'
import { type ActionResult, failure, fromZod, invalid, success } from './actionResult'

type Runs<U extends { execute: (...args: never[]) => unknown }> = Pick<U, 'execute'>

export interface KudoDto {
  readonly id: string
  readonly senderId: string
  readonly receiverId: string
  readonly points: number
  readonly message: string
  readonly category: string
  readonly createdAt: string
}

export interface KudoFeedItemDto extends Omit<KudoFeedItem, 'createdAt' | 'id' | 'sender' | 'receiver'> {
  readonly id: string
  readonly sender: { readonly id: string; readonly name: string; readonly avatarUrl: string | null }
  readonly receiver: { readonly id: string; readonly name: string; readonly avatarUrl: string | null }
  readonly createdAt: string
}

export interface KudoPageDto {
  readonly items: readonly KudoFeedItemDto[]
  readonly nextCursor: string | null
}

const toKudoDto = (kudo: Kudo): KudoDto => ({ ...kudo, createdAt: kudo.createdAt.toISOString() })

const toFeedItemDto = (item: KudoFeedItem): KudoFeedItemDto => ({ ...item, createdAt: item.createdAt.toISOString() })

// Cursor: "<epoch ms>_<kudo id>", opaque to the UI.
const encodeCursor = (cursor: KudoCursor): string => `${cursor.createdAt.getTime()}_${cursor.id}`
const decodeCursor = (raw: string): KudoCursor | null => {
  const separator = raw.indexOf('_')
  const ms = Number(raw.slice(0, separator))
  const id = KudoId(raw.slice(separator + 1))
  if (separator < 1 || !Number.isSafeInteger(ms) || !id.ok) return null
  return { createdAt: new Date(ms), id: id.value }
}

const giveKudoSchema = z.strictObject({
  receiverId: z.string(),
  points: z.number(),
  message: z.string(),
  category: z.string(),
})

export async function handleGiveKudo(useCase: Runs<GiveKudo>, raw: unknown): Promise<ActionResult<KudoDto>> {
  const parsed = giveKudoSchema.safeParse(raw)
  if (!parsed.success) return fromZod(parsed.error)
  const receiverId = UserId(parsed.data.receiverId)
  if (!receiverId.ok) return invalid('Choose who receives the kudo', 'receiverId')

  const { points, message, category } = parsed.data
  const result = await useCase.execute({ receiverId: receiverId.value, points, message, category })
  return result.ok ? success(toKudoDto(result.value)) : failure(result.error)
}

const listKudosSchema = z
  .strictObject({
    mine: z.string().optional(),
    category: z.string().optional(),
    limit: z.number().optional(),
    cursor: z.string().optional(),
  })
  .optional()

export async function handleListKudos(useCase: Runs<ListKudos>, raw: unknown): Promise<ActionResult<KudoPageDto>> {
  const parsed = listKudosSchema.safeParse(raw)
  if (!parsed.success) return fromZod(parsed.error)
  const { mine, category, limit, cursor } = parsed.data ?? {}
  const before = cursor === undefined ? undefined : decodeCursor(cursor)
  if (before === null) return invalid('Invalid page cursor', 'cursor')

  const result = await useCase.execute({
    ...(mine !== undefined && { mine }),
    ...(category !== undefined && { category }),
    ...(limit !== undefined && { limit }),
    ...(before !== undefined && { before }),
  })
  if (!result.ok) return failure(result.error)
  return success({
    items: result.value.items.map(toFeedItemDto),
    nextCursor: result.value.nextCursor ? encodeCursor(result.value.nextCursor) : null,
  })
}

const toggleReactionSchema = z.strictObject({ kudoId: z.string(), reaction: z.string() })

export async function handleToggleReaction(
  useCase: Runs<ToggleReaction>,
  raw: unknown,
): Promise<ActionResult<Omit<ToggleReactionOutput, 'kudoId'> & { kudoId: string }>> {
  const parsed = toggleReactionSchema.safeParse(raw)
  if (!parsed.success) return fromZod(parsed.error)
  const kudoId = KudoId(parsed.data.kudoId)
  if (!kudoId.ok) return invalid('Unknown kudo', 'kudoId')

  const result = await useCase.execute({ kudoId: kudoId.value, reaction: parsed.data.reaction })
  return result.ok ? success(result.value) : failure(result.error)
}

export interface KudoRecipientDto {
  readonly id: string
  readonly name: string
  readonly avatarUrl: string | null
}

export async function handleListKudoRecipients(useCase: Runs<ListKudoRecipients>): Promise<ActionResult<readonly KudoRecipientDto[]>> {
  const result = await useCase.execute()
  return result.ok ? success(result.value.map(({ id, name, avatarUrl }) => ({ id, name, avatarUrl }))) : failure(result.error)
}

/**
 * The Wall's `?category=` search param: one of the domain's categories, or
 * undefined ("All") for anything else, including unknown or repeated values.
 */
export const wallCategory = (raw: string | string[] | undefined): KudoCategory | undefined =>
  typeof raw === 'string' && isKudoCategory(raw) ? raw : undefined
