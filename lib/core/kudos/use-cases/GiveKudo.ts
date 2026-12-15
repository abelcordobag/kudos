import { AllowanceExceededError } from '../../allowance/domain/errors'
import type { AllowanceSettingRepository } from '../../allowance/ports/AllowanceSettingRepository'
import { AuditAction, type AuditLog, outcomeOf } from '../../shared/audit'
import { dayOf, monthOf } from '../../shared/calendar'
import type { Clock } from '../../shared/clock'
import type { AppConfig } from '../../shared/config'
import { type InfrastructureError, type NotFoundError, UnauthorizedError, type ValidationError } from '../../shared/errors'
import type { IdentityProvider } from '../../shared/identity'
import type { UserId } from '../../shared/ids'
import { err, type Result } from '../../shared/result'
import type { UserRepository } from '../../user/ports/UserRepository'
import { DailyLimitReachedError, SelfKudoError } from '../domain/errors'
import { KUDOS_PER_RECEIVER_PER_DAY_MAX } from '../domain/kudo'
import type { Kudo } from '../domain/types'
import { validateKudoFields } from '../domain/validation'
import type { KudoPolicy } from '../ports/KudoPolicy'
import type { KudoRepository } from '../ports/KudoRepository'

/** The whole input. The sender is never part of it: it is the caller. */
export interface GiveKudoInput {
  readonly receiverId: UserId
  readonly points: number
  readonly message: string
  readonly category: string
}

export type GiveKudoError =
  | UnauthorizedError
  | ValidationError
  | SelfKudoError
  | NotFoundError
  | DailyLimitReachedError
  | AllowanceExceededError
  | InfrastructureError

export class GiveKudo {
  constructor(
    private readonly identity: IdentityProvider,
    private readonly policy: KudoPolicy,
    private readonly users: UserRepository,
    private readonly kudos: KudoRepository,
    private readonly allowance: AllowanceSettingRepository,
    private readonly clock: Clock,
    private readonly config: AppConfig,
    private readonly audit: AuditLog,
  ) {}

  /** Every attempt is audited: the kudo id on success, the receiver id otherwise. Never the message. */
  async execute(input: GiveKudoInput): Promise<Result<Kudo, GiveKudoError>> {
    let actorId: UserId | null = null
    const result = await this.give(input, (id) => (actorId = id))
    await this.audit.record({
      actorId,
      action: AuditAction.GiveKudo,
      targetId: result.ok ? result.value.id : input.receiverId,
      outcome: outcomeOf(result),
      at: this.clock.now(),
    })
    return result
  }

  private async give(input: GiveKudoInput, identified: (id: UserId) => void): Promise<Result<Kudo, GiveKudoError>> {
    const caller = await this.identity.current()
    if (!caller.ok) return caller
    identified(caller.value.id)
    if (!this.policy.can(caller.value, 'give')) return err(new UnauthorizedError('Not allowed to give kudos'))

    const fields = validateKudoFields(input)
    if (!fields.ok) return fields

    if (input.receiverId === caller.value.id) return err(new SelfKudoError('You cannot give kudos to yourself'))

    const receiver = await this.users.findById(input.receiverId)
    if (!receiver.ok) return receiver

    const monthlyAllowance = await this.allowance.get()
    if (!monthlyAllowance.ok) return monthlyAllowance

    const now = this.clock.now()
    const inserted = await this.kudos.insertWithinLimits(
      { senderId: caller.value.id, receiverId: receiver.value.id, ...fields.value, createdAt: now },
      {
        month: monthOf(now, this.config.timeZone),
        day: dayOf(now, this.config.timeZone),
        monthlyAllowance: monthlyAllowance.value,
        maxPerReceiverPerDay: KUDOS_PER_RECEIVER_PER_DAY_MAX,
      },
    )
    if (inserted.ok) return inserted

    const failure = inserted.error
    if (failure._tag !== 'LimitCrossed') return err(failure)
    if (failure.limit === 'dailyPerReceiver') {
      return err(new DailyLimitReachedError(`You can give at most ${KUDOS_PER_RECEIVER_PER_DAY_MAX} kudos a day to the same person`))
    }
    return err(new AllowanceExceededError(`You have ${failure.remaining} points left to give this month`, failure.remaining))
  }
}
