import type { InfrastructureError } from '../../shared/errors'
import type { Result } from '../../shared/result'

export interface RestoredCounts {
  readonly users: number
  readonly kudos: number
  readonly rewards: number
}

/** The reset bookkeeping: when the data was last restored and which seed version it holds. */
export interface DemoState {
  readonly lastResetAt: Date
  /** The seed version the stored demo data was built from; null when it was stored before versions existed. */
  readonly seedVersion: number | null
}

/**
 * The public demo's data. Restoring replaces every demo table with the seed in
 * one transaction; the audit trail, the recap cache and the reset bookkeeping
 * are untouched.
 */
export interface DemoDataStore {
  /** The version of the seed this store restores. It changes whenever the seed's content changes. */
  readonly seedVersion: number
  /** The last reset (or the baseline set at first start); null before either. */
  state(): Promise<Result<DemoState | null, InfrastructureError>>
  /** Starts counting from `at` without touching data (first start, on a freshly seeded database), recording the current seed version. */
  markBaseline(at: Date): Promise<Result<void, InfrastructureError>>
  /** Restores the seed and records `at` and the current seed version, atomically. */
  restoreSeed(at: Date): Promise<Result<RestoredCounts, InfrastructureError>>
}
