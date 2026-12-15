import { randomUUID } from 'node:crypto'
import { GetMonthlyAllowance } from '@/lib/core/allowance/use-cases/GetMonthlyAllowance'
import { GetRemainingAllowance } from '@/lib/core/allowance/use-cases/GetRemainingAllowance'
import { SetMonthlyAllowance } from '@/lib/core/allowance/use-cases/SetMonthlyAllowance'
import { GiveKudo } from '@/lib/core/kudos/use-cases/GiveKudo'
import { ListKudos } from '@/lib/core/kudos/use-cases/ListKudos'
import { ToggleReaction } from '@/lib/core/kudos/use-cases/ToggleReaction'
import type { AppConfig } from '@/lib/core/shared/config'
import type { Clock } from '@/lib/core/shared/clock'
import { ConflictError, InfrastructureError } from '@/lib/core/shared/errors'
import { err, ok, type Result } from '@/lib/core/shared/result'
import type { IdentityProvider } from '@/lib/core/shared/identity'
import { ListActiveUsers } from '@/lib/core/user/use-cases/ListActiveUsers'
import { DrizzleAllowanceSettingRepository } from '@/lib/infra/allowance/DrizzleAllowanceSettingRepository'
import { RoleAllowancePolicy } from '@/lib/infra/allowance/RoleAllowancePolicy'
import { DrizzleKudoRepository } from '@/lib/infra/kudos/DrizzleKudoRepository'
import { DrizzleReactionRepository } from '@/lib/infra/kudos/DrizzleReactionRepository'
import { RoleKudoPolicy } from '@/lib/infra/kudos/RoleKudoPolicy'
import { EnvAppConfig } from '@/lib/infra/shared/EnvAppConfig'
import { SystemClock } from '@/lib/infra/shared/SystemClock'
import { UnauthenticatedIdentityProvider } from '@/lib/infra/shared/UnauthenticatedIdentityProvider'
import {
  applyMigrations,
  openSqlite,
  readDatabasePath,
  removeSqliteFiles,
  type SqliteConnection,
} from '@/lib/infra/shared/db/connection'
import { seedDemoData, type SeedCounts } from '@/lib/infra/shared/db/seed'
import { DrizzleUserRepository } from '@/lib/infra/user/DrizzleUserRepository'

/**
 * Composition root: the ONLY place where adapters and the database connection
 * are instantiated and injected into use-cases. Entry adapters call
 * makeContainer() and execute a use-case from it; they never construct an
 * adapter or touch the database themselves.
 */
export interface Container {
  readonly clock: Clock
  readonly config: AppConfig
  readonly listActiveUsers: ListActiveUsers
  readonly giveKudo: GiveKudo
  readonly listKudos: ListKudos
  readonly toggleReaction: ToggleReaction
  readonly getRemainingAllowance: GetRemainingAllowance
  readonly getMonthlyAllowance: GetMonthlyAllowance
  readonly setMonthlyAllowance: SetMonthlyAllowance
  /** For the npm db:* scripts only. Entry adapters in app/ must not use it (lint enforces this). */
  readonly maintenance: DatabaseMaintenance
}

export interface DatabaseMaintenance {
  migrate(): Result<void, InfrastructureError>
  seedDemoData(): Result<SeedCounts, ConflictError | InfrastructureError>
  /** Deletes the SQLite file, then recreates it from the migrations and the seed. Refused in production. */
  recreate(): Result<SeedCounts, ConflictError | InfrastructureError>
}

// One connection per process. Kept on globalThis so Next.js dev reloads reuse it.
const holder = globalThis as typeof globalThis & { __kudosSqlite?: { path: string; connection: SqliteConnection } }

const connection = (): SqliteConnection => {
  const path = readDatabasePath()
  if (holder.__kudosSqlite?.path !== path) {
    holder.__kudosSqlite?.connection.close()
    holder.__kudosSqlite = { path, connection: openSqlite(path) }
  }
  return holder.__kudosSqlite.connection
}

const closeConnection = (): void => {
  holder.__kudosSqlite?.connection.close()
  holder.__kudosSqlite = undefined
}

export function makeContainer(): Container {
  const clock: Clock = new SystemClock()
  const config: AppConfig = new EnvAppConfig()
  // Placeholder: nobody is identified yet, so every use-case answers Unauthorized.
  // The "Demo login and app shell" work order replaces it here with the real adapter.
  const identity: IdentityProvider = new UnauthenticatedIdentityProvider()
  const kudoPolicy = new RoleKudoPolicy()
  const allowancePolicy = new RoleAllowancePolicy()

  // Database-backed adapters are built on access, so a container that never
  // reads data never opens the database.
  const db = () => connection().db
  const usersRepository = () => new DrizzleUserRepository(db())
  const kudosRepository = () => new DrizzleKudoRepository(db())
  const allowanceSetting = () => new DrizzleAllowanceSettingRepository(db())

  const migrate = (): Result<void, InfrastructureError> => {
    try {
      applyMigrations(connection().db)
      return ok(undefined)
    } catch (cause) {
      return err(new InfrastructureError('Could not apply the migrations', cause))
    }
  }

  const seed = (): Result<SeedCounts, ConflictError | InfrastructureError> => {
    try {
      return seedDemoData(connection().db, { now: clock.now(), timeZone: config.timeZone, newId: randomUUID })
    } catch (cause) {
      return err(new InfrastructureError('Could not open the database', cause))
    }
  }

  const maintenance: DatabaseMaintenance = {
    migrate,
    seedDemoData: seed,
    recreate: () => {
      if (process.env.NODE_ENV === 'production') {
        return err(new ConflictError('Refusing to reset the database in production.'))
      }
      closeConnection()
      try {
        removeSqliteFiles(readDatabasePath())
      } catch (cause) {
        return err(new InfrastructureError('Could not remove the database file', cause))
      }
      const migrated = migrate()
      if (!migrated.ok) return migrated
      return seed()
    },
  }

  return {
    clock,
    config,
    get listActiveUsers() {
      return new ListActiveUsers(usersRepository())
    },
    get giveKudo() {
      return new GiveKudo(identity, kudoPolicy, usersRepository(), kudosRepository(), allowanceSetting(), clock, config)
    },
    get listKudos() {
      return new ListKudos(identity, kudoPolicy, kudosRepository())
    },
    get toggleReaction() {
      return new ToggleReaction(identity, kudoPolicy, new DrizzleReactionRepository(db()), clock)
    },
    get getRemainingAllowance() {
      return new GetRemainingAllowance(identity, allowancePolicy, kudosRepository(), allowanceSetting(), clock, config)
    },
    get getMonthlyAllowance() {
      return new GetMonthlyAllowance(identity, allowancePolicy, allowanceSetting())
    },
    get setMonthlyAllowance() {
      return new SetMonthlyAllowance(identity, allowancePolicy, allowanceSetting(), clock)
    },
    maintenance,
  }
}
