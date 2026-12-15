import type { InfrastructureError } from '../../shared/errors'
import type { Result } from '../../shared/result'

export interface RestoredCounts {
  readonly users: number
  readonly kudos: number
  readonly rewards: number
}

/**
 * The public demo's data. Restoring replaces every demo table with the seed in
 * one transaction; the audit trail and the reset bookkeeping are untouched.
 */
export interface DemoDataStore {
  /** When the demo data was last restored, or the baseline set at first start; null before either. */
  lastResetAt(): Promise<Result<Date | null, InfrastructureError>>
  /** Starts counting from `at` without touching data (first start). */
  markBaseline(at: Date): Promise<Result<void, InfrastructureError>>
  /** Restores the seed and records `at` as the last reset, atomically. */
  restoreSeed(at: Date): Promise<Result<RestoredCounts, InfrastructureError>>
}
