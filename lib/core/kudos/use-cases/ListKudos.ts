import { type InfrastructureError, UnauthorizedError, ValidationError } from '../../shared/errors'
import type { IdentityProvider } from '../../shared/identity'
import { err, type Result } from '../../shared/result'
import { isKudoCategory } from '../domain/kudo'
import type { KudoCursor, KudoPage } from '../domain/types'
import type { KudoPolicy } from '../ports/KudoPolicy'
import type { KudoRepository } from '../ports/KudoRepository'

export const KUDO_PAGE_SIZE_DEFAULT = 20
export const KUDO_PAGE_SIZE_MAX = 50

/** The caller's own kudos: the ones they received or the ones they gave. */
export const KUDO_LIST_SIDES = ['received', 'given'] as const
export type KudoListSide = (typeof KUDO_LIST_SIDES)[number]
const isKudoListSide = (value: string): value is KudoListSide => (KUDO_LIST_SIDES as readonly string[]).includes(value)

export interface ListKudosInput {
  /** Only the caller's own kudos on this side. The person is always the caller, never an input. */
  readonly mine?: string
  readonly category?: string
  readonly limit?: number
  readonly before?: KudoCursor
}

export class ListKudos {
  constructor(
    private readonly identity: IdentityProvider,
    private readonly policy: KudoPolicy,
    private readonly kudos: KudoRepository,
  ) {}

  async execute(input: ListKudosInput = {}): Promise<Result<KudoPage, UnauthorizedError | ValidationError | InfrastructureError>> {
    const caller = await this.identity.current()
    if (!caller.ok) return caller
    if (!this.policy.can(caller.value, 'list')) return err(new UnauthorizedError('Not allowed to see kudos'))

    if (input.mine !== undefined && !isKudoListSide(input.mine)) {
      return err(new ValidationError('Choose received or given', 'mine'))
    }
    if (input.category !== undefined && !isKudoCategory(input.category)) {
      return err(new ValidationError('Unknown category', 'category'))
    }
    const limit = input.limit ?? KUDO_PAGE_SIZE_DEFAULT
    if (!Number.isInteger(limit) || limit < 1 || limit > KUDO_PAGE_SIZE_MAX) {
      return err(new ValidationError(`Page size must be from 1 to ${KUDO_PAGE_SIZE_MAX}`, 'limit'))
    }

    return this.kudos.list({
      viewerId: caller.value.id,
      ...(input.mine === 'received' && { receiverId: caller.value.id }),
      ...(input.mine === 'given' && { senderId: caller.value.id }),
      limit,
      ...(input.category !== undefined && { category: input.category }),
      ...(input.before !== undefined && { before: input.before }),
    })
  }
}
