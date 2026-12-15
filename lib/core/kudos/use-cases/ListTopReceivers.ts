import { monthOf } from '../../shared/calendar'
import type { Clock } from '../../shared/clock'
import type { AppConfig } from '../../shared/config'
import { type InfrastructureError, ValidationError } from '../../shared/errors'
import { err, type Result } from '../../shared/result'
import type { TopReceiver } from '../domain/types'
import type { KudoRepository } from '../ports/KudoRepository'

export const TOP_RECEIVERS_MAX = 10

/**
 * "Most thanked this month": points received in the current month of the
 * company time zone. Public (welcome page and Wall): an aggregate of kudos
 * everyone can already see, with no policy and nothing about the viewer.
 */
export class ListTopReceivers {
  constructor(
    private readonly kudos: KudoRepository,
    private readonly clock: Clock,
    private readonly config: AppConfig,
  ) {}

  async execute(input: { readonly limit: number }): Promise<Result<readonly TopReceiver[], ValidationError | InfrastructureError>> {
    if (!Number.isInteger(input.limit) || input.limit < 1 || input.limit > TOP_RECEIVERS_MAX) {
      return err(new ValidationError(`Limit must be from 1 to ${TOP_RECEIVERS_MAX}`, 'limit'))
    }
    return this.kudos.topReceivers(monthOf(this.clock.now(), this.config.timeZone), input.limit)
  }
}
