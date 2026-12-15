import type { InfrastructureError } from '../../shared/errors'
import type { Result } from '../../shared/result'
import type { PublicKudo } from '../domain/types'
import type { KudoRepository } from '../ports/KudoRepository'

/**
 * "Latest on the Wall" for the welcome page. Public: it runs before anyone is
 * identified, so it has no policy and returns only what the Wall already shows
 * everyone (never anything about the viewer). The message is untrusted text,
 * escaped on render.
 */
export class GetLatestKudo {
  constructor(private readonly kudos: KudoRepository) {}

  execute(): Promise<Result<PublicKudo | null, InfrastructureError>> {
    return this.kudos.latest()
  }
}
