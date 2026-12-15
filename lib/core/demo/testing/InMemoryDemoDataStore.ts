import { InfrastructureError } from '../../shared/errors'
import { err, ok } from '../../shared/result'
import type { DemoDataStore, DemoState } from '../ports/DemoDataStore'

/** Fake DemoDataStore that records restores. */
export class InMemoryDemoDataStore implements DemoDataStore {
  last: Date | null = null
  /** The seed version stored with the data; set it to simulate data from an older seed. */
  storedVersion: number | null = null
  readonly restores: Date[] = []
  failing = false

  constructor(readonly seedVersion = 2) {}

  async state() {
    if (this.failing) return err(new InfrastructureError('down'))
    const state: DemoState | null = this.last ? { lastResetAt: this.last, seedVersion: this.storedVersion } : null
    return ok(state)
  }

  async markBaseline(at: Date) {
    this.last = at
    this.storedVersion = this.seedVersion
    return ok(undefined)
  }

  async restoreSeed(at: Date) {
    if (this.failing) return err(new InfrastructureError('down'))
    this.restores.push(at)
    this.last = at
    this.storedVersion = this.seedVersion
    return ok({ users: 12, kudos: 54, rewards: 8 })
  }
}
