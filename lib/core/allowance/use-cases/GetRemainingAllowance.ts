import type { KudoRepository } from '../../kudos/ports/KudoRepository'
import { monthKey, monthOf } from '../../shared/calendar'
import type { Clock } from '../../shared/clock'
import type { AppConfig } from '../../shared/config'
import { type InfrastructureError, UnauthorizedError } from '../../shared/errors'
import type { IdentityProvider } from '../../shared/identity'
import { err, ok, type Result } from '../../shared/result'
import { remainingAllowance } from '../domain/allowance'
import type { AllowancePolicy } from '../ports/AllowancePolicy'
import type { AllowanceSettingRepository } from '../ports/AllowanceSettingRepository'

export interface RemainingAllowance {
  /** "YYYY-MM" in the company time zone. */
  readonly month: string
  readonly monthlyAllowance: number
  readonly given: number
  readonly remaining: number
  /** When the allowance resets: the start of next month in the company time zone. */
  readonly resetsAt: Date
}

/** The caller's allowance this month. */
export class GetRemainingAllowance {
  constructor(
    private readonly identity: IdentityProvider,
    private readonly policy: AllowancePolicy,
    private readonly kudos: KudoRepository,
    private readonly allowance: AllowanceSettingRepository,
    private readonly clock: Clock,
    private readonly config: AppConfig,
  ) {}

  async execute(): Promise<Result<RemainingAllowance, UnauthorizedError | InfrastructureError>> {
    const caller = await this.identity.current()
    if (!caller.ok) return caller
    if (!this.policy.can(caller.value, 'read')) return err(new UnauthorizedError('Not allowed to see the allowance'))

    const now = this.clock.now()
    const month = monthOf(now, this.config.timeZone)

    const monthlyAllowance = await this.allowance.get()
    if (!monthlyAllowance.ok) return monthlyAllowance
    const given = await this.kudos.givenPoints(caller.value.id, month)
    if (!given.ok) return given

    return ok({
      month: monthKey(now, this.config.timeZone),
      monthlyAllowance: monthlyAllowance.value,
      given: given.value,
      remaining: remainingAllowance(monthlyAllowance.value, given.value),
      resetsAt: month.to,
    })
  }
}
