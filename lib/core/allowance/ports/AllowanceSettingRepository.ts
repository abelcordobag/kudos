import type { InfrastructureError } from '../../shared/errors'
import type { UserId } from '../../shared/ids'
import type { Result } from '../../shared/result'

/** The company-wide monthly allowance setting. */
export interface AllowanceSettingRepository {
  /** The configured allowance, or the default when none was ever set. */
  get(): Promise<Result<number, InfrastructureError>>
  set(monthlyAllowance: number, by: UserId, at: Date): Promise<Result<void, InfrastructureError>>
}
