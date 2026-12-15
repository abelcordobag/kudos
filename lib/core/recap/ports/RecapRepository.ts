import type { InfrastructureError } from '../../shared/errors'
import type { RecapMonth, UserId } from '../../shared/ids'
import type { Result } from '../../shared/result'
import type { RecapSummary, StoredRecap } from '../domain/recap'

/** Asked for a slot to call the writer: granted, or refused with the attempt that blocks it. */
export type WriterSlot = { readonly granted: true } | { readonly granted: false; readonly lastAttemptAt: Date }

/** Cached summaries, one per month, and the time of each month's last writer call. Both outlive the demo reset. */
export interface RecapRepository {
  find(month: RecapMonth): Promise<Result<StoredRecap | null, InfrastructureError>>
  /** Creates or replaces the month's summary. */
  save(month: RecapMonth, summary: RecapSummary, generatedBy: UserId, at: Date): Promise<Result<StoredRecap, InfrastructureError>>
  /**
   * Atomically: if the month's last writer call is after `blockedAfter`, refuse
   * with it; otherwise record `at` as the month's last call and grant. Two
   * concurrent requests can never both be granted.
   */
  claimWriterSlot(month: RecapMonth, at: Date, blockedAfter: Date): Promise<Result<WriterSlot, InfrastructureError>>
}
