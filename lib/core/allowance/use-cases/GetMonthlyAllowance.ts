import { type InfrastructureError, UnauthorizedError } from '../../shared/errors'
import type { IdentityProvider } from '../../shared/identity'
import { err, type Result } from '../../shared/result'
import type { AllowancePolicy } from '../ports/AllowancePolicy'
import type { AllowanceSettingRepository } from '../ports/AllowanceSettingRepository'

/** The configured monthly allowance (the setting itself, not what the caller has left). */
export class GetMonthlyAllowance {
  constructor(
    private readonly identity: IdentityProvider,
    private readonly policy: AllowancePolicy,
    private readonly allowance: AllowanceSettingRepository,
  ) {}

  async execute(): Promise<Result<number, UnauthorizedError | InfrastructureError>> {
    const caller = await this.identity.current()
    if (!caller.ok) return caller
    if (!this.policy.can(caller.value, 'read')) return err(new UnauthorizedError('Not allowed to see the allowance'))
    return this.allowance.get()
  }
}
