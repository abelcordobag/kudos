import { AuditAction, type AuditLog, outcomeOf } from '../../shared/audit'
import type { Clock } from '../../shared/clock'
import { ConflictError, type InfrastructureError, NotFoundError, UnauthorizedError, type ValidationError } from '../../shared/errors'
import type { IdentityProvider } from '../../shared/identity'
import type { RedemptionId, UserId } from '../../shared/ids'
import { err, type Result } from '../../shared/result'
import { type Redemption, type RedemptionDecision, RedemptionStatus } from '../domain/redemption'
import { validateAdminNote } from '../domain/rules'
import type { RedemptionPolicy } from '../ports/RedemptionPolicy'
import type { RedemptionRepository } from '../ports/RedemptionRepository'

export interface DecideRedemptionInput {
  readonly redemptionId: RedemptionId
  /** Optional admin note, stored with the decision. */
  readonly note?: string | null
}

export type DecideRedemptionError = UnauthorizedError | ValidationError | NotFoundError | ConflictError | InfrastructureError

const AUDIT: Readonly<Record<RedemptionDecision, AuditAction>> = {
  approved: AuditAction.ApproveRedemption,
  rejected: AuditAction.RejectRedemption,
}

/**
 * Approves or rejects a pending request (the container builds one of each).
 * Approving moves its points from reserved to spent; rejecting releases them
 * and gives a stocked reward its unit back. A request already decided is a
 * Conflict and changes nothing.
 */
export class DecideRedemption {
  constructor(
    private readonly decision: RedemptionDecision,
    private readonly identity: IdentityProvider,
    private readonly policy: RedemptionPolicy,
    private readonly redemptions: RedemptionRepository,
    private readonly clock: Clock,
    private readonly audit: AuditLog,
  ) {}

  async execute(input: DecideRedemptionInput): Promise<Result<Redemption, DecideRedemptionError>> {
    let actorId: UserId | null = null
    const result = await this.decide(input, (id) => (actorId = id))
    await this.audit.record({
      actorId,
      action: AUDIT[this.decision],
      targetId: input.redemptionId,
      outcome: outcomeOf(result),
      at: this.clock.now(),
    })
    return result
  }

  private async decide(input: DecideRedemptionInput, identified: (id: UserId) => void): Promise<Result<Redemption, DecideRedemptionError>> {
    const caller = await this.identity.current()
    if (!caller.ok) return caller
    identified(caller.value.id)
    if (!this.policy.can(caller.value, 'decideRedemption')) return err(new UnauthorizedError('Only an admin can decide redemption requests'))

    const note = validateAdminNote(input.note)
    if (!note.ok) return note

    const decided = await this.redemptions.decide({
      id: input.redemptionId,
      decision: this.decision,
      decidedBy: caller.value.id,
      note: note.value,
      decidedAt: this.clock.now(),
    })
    if (decided.ok) return decided

    const failure = decided.error
    if (failure._tag !== 'DecideRefused') return err(failure)
    if (failure.reason === 'notFound') return err(new NotFoundError('That request does not exist'))
    return err(new ConflictError(`That request was already decided; it can no longer be ${this.decision === RedemptionStatus.Approved ? 'approved' : 'rejected'}`))
  }
}
