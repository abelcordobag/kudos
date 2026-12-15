import { AuditAction, type AuditLog } from '../../shared/audit'
import type { Clock } from '../../shared/clock'
import type { InfrastructureError } from '../../shared/errors'
import { ok, type Result } from '../../shared/result'
import type { DemoConfig } from '../ports/DemoConfig'
import type { DemoDataStore, RestoredCounts } from '../ports/DemoDataStore'

export type DemoResetOutcome =
  | { readonly kind: 'disabled' }
  | { readonly kind: 'baseline'; readonly at: Date }
  | { readonly kind: 'notDue'; readonly nextAt: Date }
  | { readonly kind: 'reset'; readonly counts: RestoredCounts }

const HOUR_MS = 60 * 60 * 1000

/**
 * Restores the public demo's seed data once the interval has passed since the
 * last reset (kept in storage, so restarts neither advance nor skip it).
 *
 * A system job: there is no caller and no policy. It is reachable only from
 * the server's startup tick through `container.maintenance`, which app/ cannot
 * import (lint). There is no endpoint or button that triggers it.
 */
export class RunDemoResetIfDue {
  constructor(
    private readonly store: DemoDataStore,
    private readonly config: DemoConfig,
    private readonly audit: AuditLog,
    private readonly clock: Clock,
  ) {}

  async execute(): Promise<Result<DemoResetOutcome, InfrastructureError>> {
    const hours = this.config.resetIntervalHours
    if (hours === null) return ok({ kind: 'disabled' })

    const now = this.clock.now()
    const last = await this.store.lastResetAt()
    if (!last.ok) return last

    if (last.value === null) {
      const marked = await this.store.markBaseline(now)
      return marked.ok ? ok({ kind: 'baseline', at: now }) : marked
    }

    const nextAt = new Date(last.value.getTime() + hours * HOUR_MS)
    if (now.getTime() < nextAt.getTime()) return ok({ kind: 'notDue', nextAt })

    const restored = await this.store.restoreSeed(now)
    await this.audit.record({
      actorId: null,
      action: AuditAction.DemoReset,
      targetId: null,
      outcome: restored.ok ? 'ok' : restored.error._tag,
      at: now,
    })
    return restored.ok ? ok({ kind: 'reset', counts: restored.value }) : restored
  }
}
