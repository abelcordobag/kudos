import type { Clock } from '../../shared/clock'
import { type InfrastructureError, UnauthorizedError, type ValidationError } from '../../shared/errors'
import type { IdentityProvider } from '../../shared/identity'
import { err, ok, type Result } from '../../shared/result'
import { validateMonthlyAllowance } from '../domain/allowance'
import type { AllowancePolicy } from '../ports/AllowancePolicy'
import type { AllowanceSettingRepository } from '../ports/AllowanceSettingRepository'

export interface SetMonthlyAllowanceInput {
  readonly monthlyAllowance: number
}

/**
 * Changes the allowance for everyone, effective at once for the current month:
 * remaining = new allowance − given this month, never below 0.
 */
export class SetMonthlyAllowance {
  constructor(
    private readonly identity: IdentityProvider,
    private readonly policy: AllowancePolicy,
    private readonly allowance: AllowanceSettingRepository,
    private readonly clock: Clock,
  ) {}

  async execute(input: SetMonthlyAllowanceInput): Promise<Result<number, UnauthorizedError | ValidationError | InfrastructureError>> {
    const caller = await this.identity.current()
    if (!caller.ok) return caller
    if (!this.policy.can(caller.value, 'set')) return err(new UnauthorizedError('Only an admin can change the monthly allowance'))

    const value = validateMonthlyAllowance(input.monthlyAllowance)
    if (!value.ok) return value

    const saved = await this.allowance.set(value.value, caller.value.id, this.clock.now())
    if (!saved.ok) return saved
    return ok(value.value)
  }
}
