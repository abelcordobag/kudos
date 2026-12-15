import type { InfrastructureError } from './errors'
import type { HealthProbe } from './health'
import type { Result } from './result'

/**
 * Liveness for the host's health check: ok only when the database answers.
 * Public and read-only: it reveals nothing beyond up or down.
 */
export class CheckHealth {
  constructor(private readonly probe: HealthProbe) {}

  execute(): Promise<Result<void, InfrastructureError>> {
    return this.probe.check()
  }
}
