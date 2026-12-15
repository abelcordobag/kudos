import type { AuditEntry, AuditLog } from '../audit'

/** Fake AuditLog that keeps what was recorded. */
export class InMemoryAuditLog implements AuditLog {
  readonly entries: AuditEntry[] = []

  async record(entry: AuditEntry) {
    this.entries.push(entry)
  }
}
