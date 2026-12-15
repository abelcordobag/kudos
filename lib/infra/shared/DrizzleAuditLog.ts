import { createHmac, randomUUID } from 'node:crypto'
import type { AuditEntry, AuditLog } from '@/lib/core/shared/audit'
import type { KudosDatabase } from './db/connection'
import { auditLog } from './db/schema'

/** HMAC-SHA256 of the IP with the salt: stable for one client, not reversible without the salt. */
export const hashIp = (ip: string, salt: string): string => createHmac('sha256', salt).update(ip).digest('base64url')

/**
 * Writes the audit trail to SQLite. Adds `ip_hash` from the current request's
 * IP and AUDIT_IP_SALT; the raw IP is never stored or logged. Without a salt
 * the hash is null. A failed write is logged (action and error only) and does
 * not fail the action.
 */
export class DrizzleAuditLog implements AuditLog {
  private readonly salt: string | null

  constructor(
    private readonly db: () => KudosDatabase,
    private readonly clientIp: () => Promise<string | null>,
    env: Readonly<Record<string, string | undefined>> = process.env,
    private readonly newId: () => string = randomUUID,
  ) {
    this.salt = env.AUDIT_IP_SALT?.trim() || null
  }

  async record(entry: AuditEntry): Promise<void> {
    try {
      const ip = this.salt ? await this.clientIp() : null
      this.db()
        .insert(auditLog)
        .values({
          id: this.newId(),
          at: entry.at,
          actorId: entry.actorId,
          action: entry.action,
          targetId: entry.targetId,
          outcome: entry.outcome,
          ipHash: ip && this.salt ? hashIp(ip, this.salt) : null,
        })
        .run()
    } catch (cause) {
      console.error(`audit: could not record ${entry.action}: ${cause instanceof Error ? cause.name : 'unknown error'}`)
    }
  }
}
