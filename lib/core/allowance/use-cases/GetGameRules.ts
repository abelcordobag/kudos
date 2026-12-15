import { KUDO_POINTS_MAX, KUDO_POINTS_MIN, KUDOS_PER_RECEIVER_PER_DAY_MAX } from '../../kudos/domain/kudo'
import { monthKey, monthOf } from '../../shared/calendar'
import type { Clock } from '../../shared/clock'
import type { AppConfig } from '../../shared/config'
import type { InfrastructureError } from '../../shared/errors'
import { ok, type Result } from '../../shared/result'
import type { AllowanceSettingRepository } from '../ports/AllowanceSettingRepository'

export interface GameRules {
  /** Points everyone may give per month (the admin's setting). */
  readonly monthlyAllowance: number
  readonly pointsMin: number
  readonly pointsMax: number
  readonly kudosPerReceiverPerDay: number
  /** The current round: "YYYY-MM" in the company time zone. */
  readonly month: string
  /** When the round ends: the start of next month in the company time zone. */
  readonly resetsAt: Date
}

/**
 * The rules as the welcome page states them. Public: company-wide numbers
 * only, nothing about the viewer, so it runs before sign-in with no policy.
 */
export class GetGameRules {
  constructor(
    private readonly allowance: AllowanceSettingRepository,
    private readonly clock: Clock,
    private readonly config: AppConfig,
  ) {}

  async execute(): Promise<Result<GameRules, InfrastructureError>> {
    const monthlyAllowance = await this.allowance.get()
    if (!monthlyAllowance.ok) return monthlyAllowance

    const now = this.clock.now()
    return ok({
      monthlyAllowance: monthlyAllowance.value,
      pointsMin: KUDO_POINTS_MIN,
      pointsMax: KUDO_POINTS_MAX,
      kudosPerReceiverPerDay: KUDOS_PER_RECEIVER_PER_DAY_MAX,
      month: monthKey(now, this.config.timeZone),
      resetsAt: monthOf(now, this.config.timeZone).to,
    })
  }
}
