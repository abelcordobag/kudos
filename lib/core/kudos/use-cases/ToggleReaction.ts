import type { Clock } from '../../shared/clock'
import { type InfrastructureError, type NotFoundError, UnauthorizedError, ValidationError } from '../../shared/errors'
import type { IdentityProvider } from '../../shared/identity'
import type { KudoId } from '../../shared/ids'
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

/** One reaction per user, emoji and kudo: reacting again with the same emoji removes it. */
export class ToggleReaction {
  constructor(
    private readonly identity: IdentityProvider,
    private readonly policy: KudoPolicy,
    private readonly reactions: ReactionRepository,
    private readonly clock: Clock,
  ) {}

  async execute(
    input: ToggleReactionInput,
  ): Promise<Result<ToggleReactionOutput, UnauthorizedError | ValidationError | NotFoundError | InfrastructureError>> {
    const caller = await this.identity.current()
    if (!caller.ok) return caller
    if (!this.policy.can(caller.value, 'react')) return err(new UnauthorizedError('Not allowed to react to kudos'))

    if (!isReaction(input.reaction)) return err(new ValidationError('Unknown reaction', 'reaction'))
    const reaction = input.reaction

    const toggled = await this.reactions.toggle(input.kudoId, caller.value.id, reaction, this.clock.now())
    if (!toggled.ok) return toggled
    return ok({ kudoId: input.kudoId, reaction, active: toggled.value.active })
  }
}
