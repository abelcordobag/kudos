import type { Interval } from '../../shared/calendar'
import type { InfrastructureError } from '../../shared/errors'
import type { Result } from '../../shared/result'
import type { RecapKudo } from '../domain/recap'

/** The recap's own read of kudos. Soft-deleted kudos, and kudos of deleted people, do not exist for it. */
export interface RecapDataSource {
  /** Active kudos created inside `month`, oldest first, with their active reaction count. */
  kudosIn(month: Interval): Promise<Result<readonly RecapKudo[], InfrastructureError>>
}
