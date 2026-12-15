/**
 * SQLite schema (Drizzle). Infrastructure only: the core never imports it.
 * Moving to Postgres means a new schema and adapters next to this one.
 *
 * - Ids are text (UUIDs generated in adapters).
 * - Timestamps are UTC epoch milliseconds.
 * - Deletable entities carry `deleted_at`; nothing is ever hard-deleted, and
 *   every read filters `deleted_at is null`.
 * - There is no balance column. Received = sum of kudos received; reserved and
 *   spent = sums of pending and approved redemptions. Available is always
 *   recomputed from records, so it cannot drift.
 *
 * Imports are relative (not "@/...") because drizzle-kit loads this file.
 */
import { sql, type SQL } from 'drizzle-orm'
import { check, index, integer, sqliteTable, text, uniqueIndex, type AnySQLiteColumn } from 'drizzle-orm/sqlite-core'
import { DEFAULT_MONTHLY_ALLOWANCE, MONTHLY_ALLOWANCE_MAX, MONTHLY_ALLOWANCE_MIN } from '../../../core/allowance/domain/allowance'
import { KUDO_CATEGORIES, KUDO_MESSAGE_MAX_LENGTH, KUDO_POINTS_MAX, KUDO_POINTS_MIN, REACTIONS } from '../../../core/kudos/domain/kudo'
import { REDEMPTION_STATUSES } from '../../../core/redemption/domain/redemption'
import { REWARD_TYPES } from '../../../core/rewards/domain/reward'
import { AuditAction } from '../../../core/shared/audit'
import { Role } from '../../../core/shared/identity'

const ROLES = Object.values(Role)

/** `column in ('a', 'b')` from a list of domain constants (never from input). */
const oneOf = (column: AnySQLiteColumn, values: readonly string[]): SQL =>
  sql`${column} in (${sql.raw(values.map((v) => `'${v.replaceAll("'", "''")}'`).join(', '))})`

const timestampMs = (name: string) => integer(name, { mode: 'timestamp_ms' })

export const users = sqliteTable(
  'users',
  {
    id: text('id').primaryKey(),
    name: text('name').notNull(),
    email: text('email').notNull(),
    role: text('role', { enum: ROLES as [Role, ...Role[]] }).notNull(),
    avatarUrl: text('avatar_url'),
    createdAt: timestampMs('created_at').notNull(),
    deletedAt: timestampMs('deleted_at'),
  },
  (t) => [
    uniqueIndex('users_email_active_uq').on(t.email).where(sql`${t.deletedAt} is null`),
    check('users_role_ck', oneOf(t.role, ROLES)),
  ],
)

export const kudos = sqliteTable(
  'kudos',
  {
    id: text('id').primaryKey(),
    senderId: text('sender_id')
      .notNull()
      .references(() => users.id),
    receiverId: text('receiver_id')
      .notNull()
      .references(() => users.id),
    points: integer('points').notNull(),
    message: text('message').notNull(),
    category: text('category').notNull(),
    createdAt: timestampMs('created_at').notNull(),
    deletedAt: timestampMs('deleted_at'),
  },
  (t) => [
    index('kudos_sender_created_idx').on(t.senderId, t.createdAt),
    index('kudos_receiver_created_idx').on(t.receiverId, t.createdAt),
    index('kudos_created_idx').on(t.createdAt),
    check('kudos_points_ck', sql`${t.points} between ${sql.raw(String(KUDO_POINTS_MIN))} and ${sql.raw(String(KUDO_POINTS_MAX))}`),
    check('kudos_message_ck', sql`length(${t.message}) between 1 and ${sql.raw(String(KUDO_MESSAGE_MAX_LENGTH))}`),
    check('kudos_category_ck', oneOf(t.category, KUDO_CATEGORIES)),
    check('kudos_not_self_ck', sql`${t.senderId} <> ${t.receiverId}`),
  ],
)

export const reactions = sqliteTable(
  'reactions',
  {
    id: text('id').primaryKey(),
    kudoId: text('kudo_id')
      .notNull()
      .references(() => kudos.id),
    userId: text('user_id')
      .notNull()
      .references(() => users.id),
    reaction: text('reaction').notNull(),
    createdAt: timestampMs('created_at').notNull(),
    deletedAt: timestampMs('deleted_at'),
  },
  (t) => [
    uniqueIndex('reactions_active_uq').on(t.kudoId, t.userId, t.reaction).where(sql`${t.deletedAt} is null`),
    index('reactions_kudo_idx').on(t.kudoId),
    check('reactions_reaction_ck', oneOf(t.reaction, REACTIONS)),
  ],
)

export const rewards = sqliteTable(
  'rewards',
  {
    id: text('id').primaryKey(),
    name: text('name').notNull(),
    description: text('description').notNull(),
    cost: integer('cost').notNull(),
    type: text('type').notNull(),
    /** Null means unlimited. */
    stock: integer('stock'),
    active: integer('active', { mode: 'boolean' }).notNull().default(true),
    /** Shown on the card, e.g. "Example – values set by the company". */
    label: text('label'),
    createdAt: timestampMs('created_at').notNull(),
    updatedAt: timestampMs('updated_at').notNull(),
    deletedAt: timestampMs('deleted_at'),
  },
  (t) => [
    check('rewards_cost_ck', sql`${t.cost} > 0`),
    check('rewards_stock_ck', sql`${t.stock} is null or ${t.stock} >= 0`),
    check('rewards_type_ck', oneOf(t.type, REWARD_TYPES)),
  ],
)

/**
 * A redemption is a record of points, so it is never deleted: rejecting it is
 * a status change. `points` freezes the cost at request time.
 */
export const redemptions = sqliteTable(
  'redemptions',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id),
    rewardId: text('reward_id')
      .notNull()
      .references(() => rewards.id),
    points: integer('points').notNull(),
    status: text('status').notNull(),
    adminNote: text('admin_note'),
    decidedBy: text('decided_by').references(() => users.id),
    requestedAt: timestampMs('requested_at').notNull(),
    decidedAt: timestampMs('decided_at'),
  },
  (t) => [
    index('redemptions_user_status_idx').on(t.userId, t.status),
    index('redemptions_status_idx').on(t.status),
    check('redemptions_points_ck', sql`${t.points} > 0`),
    check('redemptions_status_ck', oneOf(t.status, REDEMPTION_STATUSES)),
    check(
      'redemptions_decision_ck',
      sql`(${t.status} = 'pending' and ${t.decidedAt} is null and ${t.decidedBy} is null) or (${t.status} <> 'pending' and ${t.decidedAt} is not null and ${t.decidedBy} is not null)`,
    ),
  ],
)

/** Single-row table of settings an admin can change. */
export const appSettings = sqliteTable(
  'app_settings',
  {
    id: integer('id').primaryKey(),
    monthlyAllowance: integer('monthly_allowance').notNull().default(DEFAULT_MONTHLY_ALLOWANCE),
    updatedAt: timestampMs('updated_at').notNull(),
    updatedBy: text('updated_by').references(() => users.id),
  },
  (t) => [
    check('app_settings_single_row_ck', sql`${t.id} = 1`),
    check(
      'app_settings_allowance_ck',
      sql`${t.monthlyAllowance} between ${sql.raw(String(MONTHLY_ALLOWANCE_MIN))} and ${sql.raw(String(MONTHLY_ALLOWANCE_MAX))}`,
    ),
  ],
)

/**
 * Cached AI recap, one per month ("YYYY-MM" in the company time zone).
 * Regenerating overwrites it. `summary` is JSON (highlights and quotes). Kept
 * across the demo reset, so it has no foreign key: the summary was written
 * once with an LLM key that may no longer be set.
 */
export const recaps = sqliteTable('recaps', {
  id: text('id').primaryKey(),
  month: text('month').notNull().unique(),
  summary: text('summary').notNull(),
  generatedAt: timestampMs('generated_at').notNull(),
  generatedBy: text('generated_by'),
})

/** Last call to the recap writer per month: the 10-minute cooldown. Kept across the demo reset. */
export const recapAttempts = sqliteTable('recap_attempts', {
  month: text('month').primaryKey(),
  attemptedAt: timestampMs('attempted_at').notNull(),
})

/**
 * Audit trail of every write attempt. Append-only: never updated, never
 * deleted, never reset with the demo data, never shown in the UI. No foreign
 * keys, so it outlives the rows it mentions. Ids and tags only (no kudo
 * text); the client IP is stored only as a salted hash.
 */
export const auditLog = sqliteTable(
  'audit_log',
  {
    id: text('id').primaryKey(),
    at: timestampMs('at').notNull(),
    actorId: text('actor_id'),
    action: text('action').notNull(),
    targetId: text('target_id'),
    outcome: text('outcome').notNull(),
    ipHash: text('ip_hash'),
  },
  (t) => [index('audit_log_at_idx').on(t.at), check('audit_log_action_ck', oneOf(t.action, Object.values(AuditAction)))],
)

/** Single row with the time of the last demo reset. Kept across resets. */
export const demoState = sqliteTable(
  'demo_state',
  {
    id: integer('id').primaryKey(),
    lastResetAt: timestampMs('last_reset_at').notNull(),
    /** DEMO_SEED_VERSION of the seed the demo data was built from; null for data stored before versions existed. */
    seedVersion: integer('seed_version'),
  },
  (t) => [check('demo_state_single_row_ck', sql`${t.id} = 1`)],
)

export const schema = { users, kudos, reactions, rewards, redemptions, appSettings, recaps, recapAttempts, auditLog, demoState }
