import { describe, expect, it } from 'vitest'
import { inMemoryDatabase } from './db/testing/inMemoryDatabase'
import { SqliteHealthProbe } from './SqliteHealthProbe'

describe('SqliteHealthProbe', () => {
  it('is ok when the database answers', async () => {
    const connection = inMemoryDatabase()
    expect(await new SqliteHealthProbe(() => connection.db).check()).toEqual({ ok: true, value: undefined })
    connection.close()
  })

  it('is Infrastructure when the database is closed or cannot be opened', async () => {
    const connection = inMemoryDatabase()
    connection.close()

    const closed = await new SqliteHealthProbe(() => connection.db).check()
    const missing = await new SqliteHealthProbe(() => {
      throw new Error('DATABASE_PATH is not set')
    }).check()

    expect(closed.ok === false && closed.error._tag).toBe('Infrastructure')
    expect(missing.ok === false && missing.error._tag).toBe('Infrastructure')
  })
})
