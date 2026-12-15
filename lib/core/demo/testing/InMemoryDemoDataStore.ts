import { InfrastructureError } from '../../shared/errors'
import { err, ok } from '../../shared/result'
import type { DemoDataStore } from '../ports/DemoDataStore'

/** Fake DemoDataStore that records restores. */
export class InMemoryDemoDataStore implements DemoDataStore {
  last: Date | null = null
  readonly restores: Date[] = []
  failing = false

  async lastResetAt() {
    return this.failing ? err(new InfrastructureError('down')) : ok(this.last)
  }

  async markBaseline(at: Date) {
    this.last = at
    return ok(undefined)
  }

  async restoreSeed(at: Date) {
    if (this.failing) return err(new InfrastructureError('down'))
    this.restores.push(at)
    this.last = at
    return ok({ users: 12, kudos: 30, rewards: 8 })
  }
}
