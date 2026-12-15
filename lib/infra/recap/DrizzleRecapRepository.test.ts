import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { RecapMonth } from '@/lib/core/shared/ids'
import { testUserId } from '@/lib/core/shared/testing/identity'
import { applyMigrations, openSqlite, type SqliteConnection } from '@/lib/infra/shared/db/connection'
import { recaps } from '@/lib/infra/shared/db/schema'
import { inMemoryDatabase } from '@/lib/infra/shared/db/testing/inMemoryDatabase'
import { DrizzleRecapRepository } from './DrizzleRecapRepository'

const month = (raw: string) => {
  const m = RecapMonth(raw)
  if (!m.ok) throw new Error(raw)
  return m.value
}
const DEC = month('2026-12')
const NOV = month('2026-11')
const ava = testUserId('u-ava')
const t = (iso: string) => new Date(iso)
const summary = { highlights: ['One', 'Two'], quotes: [{ text: 'Thanks', from: 'Ana', to: 'Ben' }] }

describe('DrizzleRecapRepository', () => {
  let connection: SqliteConnection
  let repository: DrizzleRecapRepository
  let sequence = 0

  beforeEach(() => {
    connection = inMemoryDatabase()
    repository = new DrizzleRecapRepository(connection.db, () => `rc-${++sequence}`)
  })
  afterEach(() => connection.close())

  it('finds nothing, then the saved summary, then the replacement with its new time (one row per month)', async () => {
    expect(await repository.find(DEC)).toEqual({ ok: true, value: null })

    await repository.save(DEC, summary, ava, t('2026-12-15T09:00:00Z'))
    expect(await repository.find(DEC)).toEqual({ ok: true, value: { month: DEC, summary, generatedAt: t('2026-12-15T09:00:00Z') } })

    const replaced = { highlights: ['Again'], quotes: [] }
    const saved = await repository.save(DEC, replaced, ava, t('2026-12-15T10:00:00Z'))
    expect(saved).toEqual({ ok: true, value: { month: DEC, summary: replaced, generatedAt: t('2026-12-15T10:00:00Z') } })
    expect(await repository.find(DEC)).toEqual({ ok: true, value: { month: DEC, summary: replaced, generatedAt: t('2026-12-15T10:00:00Z') } })
    expect(connection.db.select().from(recaps).all()).toHaveLength(1)
    expect(await repository.find(NOV)).toEqual({ ok: true, value: null })
  })

  it('stores a generatedBy that is not a user row (no foreign key: the recap outlives the demo reset)', async () => {
    const saved = await repository.save(DEC, summary, testUserId('u-not-a-row'), t('2026-12-15T09:00:00Z'))
    expect(saved.ok).toBe(true)
  })

  it('reports an unreadable stored summary as Infrastructure', async () => {
    connection.db.insert(recaps).values({ id: 'rc-bad', month: DEC, summary: '{"highlights":"nope"}', generatedAt: t('2026-12-15T09:00:00Z') }).run()
    const result = await repository.find(DEC)
    expect(result.ok === false && result.error._tag).toBe('Infrastructure')
  })

  it('grants the first writer slot, refuses while the last call is after the boundary, grants again at it, per month', async () => {
    const first = await repository.claimWriterSlot(DEC, t('2026-12-15T10:00:00Z'), t('2026-12-15T09:50:00Z'))
    const blocked = await repository.claimWriterSlot(DEC, t('2026-12-15T10:05:00Z'), t('2026-12-15T09:55:00Z'))
    const otherMonth = await repository.claimWriterSlot(NOV, t('2026-12-15T10:05:00Z'), t('2026-12-15T09:55:00Z'))
    const atBoundary = await repository.claimWriterSlot(DEC, t('2026-12-15T10:10:00Z'), t('2026-12-15T10:00:00Z'))
    const afterIt = await repository.claimWriterSlot(DEC, t('2026-12-15T10:12:00Z'), t('2026-12-15T10:02:00Z'))

    expect(first).toEqual({ ok: true, value: { granted: true } })
    expect(blocked).toEqual({ ok: true, value: { granted: false, lastAttemptAt: t('2026-12-15T10:00:00Z') } })
    expect(otherMonth).toEqual({ ok: true, value: { granted: true } })
    expect(atBoundary).toEqual({ ok: true, value: { granted: true } })
    expect(afterIt).toEqual({ ok: true, value: { granted: false, lastAttemptAt: t('2026-12-15T10:10:00Z') } })
  })

  it('returns Infrastructure instead of throwing when the database fails', async () => {
    connection.close()
    const found = await repository.find(DEC)
    const saved = await repository.save(DEC, summary, ava, t('2026-12-15T09:00:00Z'))
    const claimed = await repository.claimWriterSlot(DEC, t('2026-12-15T09:00:00Z'), t('2026-12-15T08:50:00Z'))
    expect([found, saved, claimed].map((r) => r.ok === false && r.error._tag)).toEqual(['Infrastructure', 'Infrastructure', 'Infrastructure'])
    connection = inMemoryDatabase()
  })
})

describe('DrizzleRecapRepository with two connections to the same file', () => {
  let dir: string
  let first: SqliteConnection
  let second: SqliteConnection

  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), 'kudos-recap-'))
    const path = join(dir, 'kudos.db')
    first = openSqlite(path)
    applyMigrations(first.db)
    second = openSqlite(path)
  })
  afterEach(() => {
    first.close()
    second.close()
    rmSync(dir, { recursive: true, force: true })
  })

  it('never grants the same month’s slot to both', async () => {
    const at = t('2026-12-15T10:00:00Z')
    const boundary = t('2026-12-15T09:50:00Z')
    const results = await Promise.all([
      new DrizzleRecapRepository(first.db).claimWriterSlot(DEC, at, boundary),
      new DrizzleRecapRepository(second.db).claimWriterSlot(DEC, at, boundary),
    ])
    expect(results.filter((r) => r.ok && r.value.granted)).toHaveLength(1)
  })
})
