import { AuditAction, type AuditLog, outcomeOf } from '../../shared/audit'
import type { Clock } from '../../shared/clock'
import { type InfrastructureError, type NotFoundError, UnauthorizedError, ValidationError } from '../../shared/errors'
import type { IdentityProvider } from '../../shared/identity'
import type { KudoId, UserId } from '../../shared/ids'
import { err, ok, type Result } from '../../shared/result'
import { isReaction, type Reaction } from '../domain/kudo'
import type { KudoPolicy } from '../ports/KudoPolicy'
import type { ReactionRepository } from '../ports/ReactionRepository'

export interface ToggleReactionInput {
  readonly kudoId: KudoId
  readonly reaction: string
}

export interface ToggleReactionOutput {
  readonly kudoId: KudoId
  readonly reaction: Reaction
  readonly active: boolean
}

export type ToggleReactionError = UnauthorizedError | ValidationError | NotFoundError | InfrastructureError

/** One reaction per user, emoji and kudo: reacting again with the same emoji removes it. */
export class ToggleReaction {
  constructor(
    private readonly identity: IdentityProvider,
    private readonly policy: KudoPolicy,
    private readonly reactions: ReactionRepository,
    private readonly clock: Clock,
    private readonly audit: AuditLog,
  ) {}

  async execute(input: ToggleReactionInput): Promise<Result<ToggleReactionOutput, ToggleReactionError>> {
    let actorId: UserId | null = null
    const result = await this.toggle(input, (id) => (actorId = id))
    await this.audit.record({ actorId, action: AuditAction.React, targetId: input.kudoId, outcome: outcomeOf(result), at: this.clock.now() })
    return result
  }

  private async toggle(input: ToggleReactionInput, identified: (id: UserId) => void): Promise<Result<ToggleReactionOutput, ToggleReactionError>> {
    const caller = await this.identity.current()
    if (!caller.ok) return caller
    identified(caller.value.id)
    if (!this.policy.can(caller.value, 'react')) return err(new UnauthorizedError('Not allowed to react to kudos'))

    if (!isReaction(input.reaction)) return err(new ValidationError('Unknown reaction', 'reaction'))
    const reaction = input.reaction

    const toggled = await this.reactions.toggle(input.kudoId, caller.value.id, reaction, this.clock.now())
    if (!toggled.ok) return toggled
    return ok({ kudoId: input.kudoId, reaction, active: toggled.value.active })
  }
}
