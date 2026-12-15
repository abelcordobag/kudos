import type { InfrastructureError } from './errors'
import type { Result } from './result'

/** Whether the app's storage answers. Used by the health check only. */
export interface HealthProbe {
  check(): Promise<Result<void, InfrastructureError>>
}
