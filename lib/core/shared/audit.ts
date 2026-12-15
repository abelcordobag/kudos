import type { UserId } from './ids'

/**
 * Every write a person can make is recorded: who (when known), what, on which
 * id, when, and how it ended. Only ids and tags: never kudo text or other
 * user-written content. The client IP never reaches the core: the adapter adds
 * a salted hash of it.
 *
 * Rule: every new write use-case receives an AuditLog and records each
 * attempt, successful or rejected (see CLAUDE.md).
 */
export const AuditAction = {
  GiveKudo: 'kudo.give',
  React: 'kudo.react',
  SetAllowance: 'allowance.set',
  LogIn: 'session.login',
  LogOut: 'session.logout',
  DemoReset: 'demo.reset',
  RequestRedemption: 'redemption.request',
  ApproveRedemption: 'redemption.approve',
  RejectRedemption: 'redemption.reject',
  CreateReward: 'reward.create',
  UpdateReward: 'reward.update',
  DeactivateReward: 'reward.deactivate',
  DeleteReward: 'reward.delete',
  GenerateRecap: 'recap.generate',
  RegenerateRecap: 'recap.regenerate',
} as const
export type AuditAction = (typeof AuditAction)[keyof typeof AuditAction]

export interface AuditEntry {
  /** Null when nobody is identified (anonymous attempt, logout without a session, system job). */
  readonly actorId: UserId | null
  readonly action: AuditAction
  /** The id the action was about (kudo, receiver, user, reward, redemption); null when there is none. */
  readonly targetId: string | null
  /** 'ok', or the _tag of the error the use-case returned. */
  readonly outcome: string
  readonly at: Date
}

export interface AuditLog {
  /**
   * Records one entry. Never throws and never fails the action: if the entry
   * cannot be written the adapter logs that (without IP or secrets) and the
   * use-case carries on.
   */
  record(entry: AuditEntry): Promise<void>
}

/** The outcome column for a Result. */
export const outcomeOf = (result: { ok: true } | { ok: false; error: { _tag: string } }): string => (result.ok ? 'ok' : result.error._tag)
