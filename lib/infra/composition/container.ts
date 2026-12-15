import { randomUUID } from 'node:crypto'
import { GetMonthlyAllowance } from '@/lib/core/allowance/use-cases/GetMonthlyAllowance'
import { GetRemainingAllowance } from '@/lib/core/allowance/use-cases/GetRemainingAllowance'
import { SetMonthlyAllowance } from '@/lib/core/allowance/use-cases/SetMonthlyAllowance'
import { GiveKudo } from '@/lib/core/kudos/use-cases/GiveKudo'
import { ListKudoRecipients } from '@/lib/core/kudos/use-cases/ListKudoRecipients'
import { ListKudos } from '@/lib/core/kudos/use-cases/ListKudos'
import { ToggleReaction } from '@/lib/core/kudos/use-cases/ToggleReaction'
import type { AppConfig } from '@/lib/core/shared/config'
import type { Clock } from '@/lib/core/shared/clock'
import { ConflictError, InfrastructureError } from '@/lib/core/shared/errors'
import { err, ok, type Result } from '@/lib/core/shared/result'
import { CanAccessAdmin } from '@/lib/core/user/use-cases/CanAccessAdmin'
import { GetCurrentUser } from '@/lib/core/user/use-cases/GetCurrentUser'
import { ListActiveUsers } from '@/lib/core/user/use-cases/ListActiveUsers'
import { LogIn } from '@/lib/core/user/use-cases/LogIn'
import { LogOut } from '@/lib/core/user/use-cases/LogOut'
import { DrizzleAllowanceSettingRepository } from '@/lib/infra/allowance/DrizzleAllowanceSettingRepository'
import { RoleAllowancePolicy } from '@/lib/infra/allowance/RoleAllowancePolicy'
import { DrizzleKudoRepository } from '@/lib/infra/kudos/DrizzleKudoRepository'
import { DrizzleReactionRepository } from '@/lib/infra/kudos/DrizzleReactionRepository'
import { RoleKudoPolicy } from '@/lib/infra/kudos/RoleKudoPolicy'
import { EnvAppConfig } from '@/lib/infra/shared/EnvAppConfig'
import { NextCookieJar } from '@/lib/infra/shared/NextCookieJar'
import { SystemClock } from '@/lib/infra/shared/SystemClock'
import {
  applyMigrations,
  openSqlite,
  readDatabasePath,
  removeSqliteFiles,
  type SqliteConnection,
} from '@/lib/infra/shared/db/connection'
import { seedDemoData, type SeedCounts } from '@/lib/infra/shared/db/seed'
import { DemoIdentityProvider } from '@/lib/infra/user/DemoIdentityProvider'
import { DrizzleUserRepository } from '@/lib/infra/user/DrizzleUserRepository'
import { RoleUserPolicy } from '@/lib/infra/user/RoleUserPolicy'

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
  readonly logIn: LogIn
  readonly logOut: LogOut
  readonly getCurrentUser: GetCurrentUser
  readonly canAccessAdmin: CanAccessAdmin
  readonly giveKudo: GiveKudo
  readonly listKudos: ListKudos
  readonly listKudoRecipients: ListKudoRecipients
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
  const userPolicy = new RoleUserPolicy()
  const kudoPolicy = new RoleKudoPolicy()
  const allowancePolicy = new RoleAllowancePolicy()

  // Database-backed adapters are built on access, so a container that never
  // reads data never opens the database.
  const db = () => connection().db
  const usersRepository = () => new DrizzleUserRepository(db())
  const kudosRepository = () => new DrizzleKudoRepository(db())
  const allowanceSetting = () => new DrizzleAllowanceSettingRepository(db())
  // Who is calling, and the session that says so. Swapping the demo login for
  // SSO means replacing this one adapter (IdentityProvider + SessionStore).
  const identity = () => new DemoIdentityProvider(new NextCookieJar(), usersRepository(), clock)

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
    get logIn() {
      return new LogIn(usersRepository(), identity())
    },
    get logOut() {
      return new LogOut(identity())
    },
    get getCurrentUser() {
      return new GetCurrentUser(identity(), userPolicy, usersRepository())
    },
    get canAccessAdmin() {
      return new CanAccessAdmin(identity(), userPolicy)
    },
    get giveKudo() {
      return new GiveKudo(identity(), kudoPolicy, usersRepository(), kudosRepository(), allowanceSetting(), clock, config)
    },
    get listKudos() {
      return new ListKudos(identity(), kudoPolicy, kudosRepository())
    },
    get listKudoRecipients() {
      return new ListKudoRecipients(identity(), kudoPolicy, usersRepository())
    },
    get toggleReaction() {
      return new ToggleReaction(identity(), kudoPolicy, new DrizzleReactionRepository(db()), clock)
    },
    get getRemainingAllowance() {
      return new GetRemainingAllowance(identity(), allowancePolicy, kudosRepository(), allowanceSetting(), clock, config)
    },
    get getMonthlyAllowance() {
      return new GetMonthlyAllowance(identity(), allowancePolicy, allowanceSetting())
    },
    get setMonthlyAllowance() {
      return new SetMonthlyAllowance(identity(), allowancePolicy, allowanceSetting(), clock)
    },
    maintenance,
  }
}
