import { randomUUID } from 'node:crypto'
import { createAnthropic } from '@ai-sdk/anthropic'
import { GetGameRules } from '@/lib/core/allowance/use-cases/GetGameRules'
import { GetMonthlyAllowance } from '@/lib/core/allowance/use-cases/GetMonthlyAllowance'
import { GetRemainingAllowance } from '@/lib/core/allowance/use-cases/GetRemainingAllowance'
import { SetMonthlyAllowance } from '@/lib/core/allowance/use-cases/SetMonthlyAllowance'
import type { DemoConfig } from '@/lib/core/demo/ports/DemoConfig'
import type { RestoredCounts } from '@/lib/core/demo/ports/DemoDataStore'
import { RunDemoResetIfDue } from '@/lib/core/demo/use-cases/RunDemoResetIfDue'
import { GetLatestKudo } from '@/lib/core/kudos/use-cases/GetLatestKudo'
import { GiveKudo } from '@/lib/core/kudos/use-cases/GiveKudo'
import { ListKudoRecipients } from '@/lib/core/kudos/use-cases/ListKudoRecipients'
import { ListKudos } from '@/lib/core/kudos/use-cases/ListKudos'
import { ListTopReceivers } from '@/lib/core/kudos/use-cases/ListTopReceivers'
import { ToggleReaction } from '@/lib/core/kudos/use-cases/ToggleReaction'
import { DecideRedemption } from '@/lib/core/redemption/use-cases/DecideRedemption'
import { GetMyPoints } from '@/lib/core/redemption/use-cases/GetMyPoints'
import { ListMyRedemptions } from '@/lib/core/redemption/use-cases/ListMyRedemptions'
import { ListPendingRedemptions } from '@/lib/core/redemption/use-cases/ListPendingRedemptions'
import { RequestRedemption } from '@/lib/core/redemption/use-cases/RequestRedemption'
import type { RecapWriter } from '@/lib/core/recap/ports/RecapWriter'
import { GetRecap } from '@/lib/core/recap/use-cases/GetRecap'
import { RegenerateRecap } from '@/lib/core/recap/use-cases/RegenerateRecap'
import { CreateReward } from '@/lib/core/rewards/use-cases/CreateReward'
import { DeactivateReward } from '@/lib/core/rewards/use-cases/DeactivateReward'
import { DeleteReward } from '@/lib/core/rewards/use-cases/DeleteReward'
import { ListAllRewards } from '@/lib/core/rewards/use-cases/ListAllRewards'
import { ListRewardCatalog } from '@/lib/core/rewards/use-cases/ListRewardCatalog'
import { UpdateReward } from '@/lib/core/rewards/use-cases/UpdateReward'
import { CheckHealth } from '@/lib/core/shared/CheckHealth'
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
import { DrizzlePointsLedger } from '@/lib/infra/redemption/DrizzlePointsLedger'
import { DrizzleRedemptionRepository } from '@/lib/infra/redemption/DrizzleRedemptionRepository'
import { RoleRedemptionPolicy } from '@/lib/infra/redemption/RoleRedemptionPolicy'
import { DrizzleRecapDataSource } from '@/lib/infra/recap/DrizzleRecapDataSource'
import { DrizzleRecapRepository } from '@/lib/infra/recap/DrizzleRecapRepository'
import { readRecapWriterSettings } from '@/lib/infra/recap/EnvRecapWriterSettings'
import { RoleRecapPolicy } from '@/lib/infra/recap/RoleRecapPolicy'
import { TemplateRecapWriter } from '@/lib/infra/recap/TemplateRecapWriter'
import { UnconfiguredRecapWriter } from '@/lib/infra/recap/UnconfiguredRecapWriter'
import { VercelAIRecapWriter } from '@/lib/infra/recap/VercelAIRecapWriter'
import { DrizzleRewardRepository } from '@/lib/infra/rewards/DrizzleRewardRepository'
import { RoleRewardPolicy } from '@/lib/infra/rewards/RoleRewardPolicy'
import { DrizzleDemoDataStore } from '@/lib/infra/demo/DrizzleDemoDataStore'
import { DrizzleAuditLog } from '@/lib/infra/shared/DrizzleAuditLog'
import { nextClientIp } from '@/lib/infra/shared/NextClientIp'
import { SqliteHealthProbe } from '@/lib/infra/shared/SqliteHealthProbe'
import { EnvAppConfig } from '@/lib/infra/shared/EnvAppConfig'
import { NextCookieJar } from '@/lib/infra/shared/NextCookieJar'
import { SystemClock } from '@/lib/infra/shared/SystemClock'
import { applyMigrations, openSqlite, readDatabasePath, type SqliteConnection } from '@/lib/infra/shared/db/connection'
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
  /** Public-demo settings (the banner shows the reset interval). */
  readonly demoConfig: DemoConfig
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
  /** The caller's received, reserved, spent and available points. */
  readonly getMyPoints: GetMyPoints
  // Redemption requests: the caller's own, and the admin's decisions.
  readonly requestRedemption: RequestRedemption
  readonly listMyRedemptions: ListMyRedemptions
  readonly listPendingRedemptions: ListPendingRedemptions
  readonly approveRedemption: DecideRedemption
  readonly rejectRedemption: DecideRedemption
  // Reward catalog management (admin).
  readonly listAllRewards: ListAllRewards
  readonly createReward: CreateReward
  readonly updateReward: UpdateReward
  readonly deactivateReward: DeactivateReward
  readonly deleteReward: DeleteReward
  // Monthly recap: live stats and charts, the cached AI summary, and regeneration (admin).
  readonly getRecap: GetRecap
  readonly regenerateRecap: RegenerateRecap
  // Public reads for the welcome page (no caller, nothing about the viewer).
  readonly getGameRules: GetGameRules
  readonly getLatestKudo: GetLatestKudo
  readonly listTopReceivers: ListTopReceivers
  readonly listRewardCatalog: ListRewardCatalog
  /** Public health check (GET /healthz): is the database reachable. */
  readonly checkHealth: CheckHealth
  /** For the npm db:* scripts only. Entry adapters in app/ must not use it (lint enforces this). */
  readonly maintenance: DatabaseMaintenance
}

export interface DatabaseMaintenance {
  migrate(): Result<void, InfrastructureError>
  seedDemoData(): Result<SeedCounts, ConflictError | InfrastructureError>
  /**
   * Applies the migrations, then restores the demo seed in one transaction
   * (the same restore as the public demo's reset). The file is never deleted,
   * so it works while the app runs; the audit trail is kept. Refused in production.
   */
  recreate(): Promise<Result<RestoredCounts, ConflictError | InfrastructureError>>
  /** The public demo's periodic reset. Run by the server's startup tick only. */
  readonly runDemoResetIfDue: RunDemoResetIfDue
}

/**
 * The recap writer chosen by the environment (EnvRecapWriterSettings): the
 * Vercel AI SDK with Anthropic when a key is set, the local template writer
 * with LLM_PROVIDER=fake, otherwise none (the page then shows the cached
 * summary or a calm "not generated yet").
 */
const recapWriter = (clock: Clock): RecapWriter => {
  const settings = readRecapWriterSettings()
  switch (settings.kind) {
    case 'anthropic':
      return new VercelAIRecapWriter(createAnthropic({ apiKey: settings.apiKey })(settings.model))
    case 'fake':
      return new TemplateRecapWriter(() => clock.now())
    case 'none':
      return new UnconfiguredRecapWriter()
  }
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

export function makeContainer(): Container {
  const clock: Clock = new SystemClock()
  const env = new EnvAppConfig()
  const config: AppConfig = env
  const userPolicy = new RoleUserPolicy()
  const kudoPolicy = new RoleKudoPolicy()
  const allowancePolicy = new RoleAllowancePolicy()
  const redemptionPolicy = new RoleRedemptionPolicy()
  const rewardPolicy = new RoleRewardPolicy()
  const recapPolicy = new RoleRecapPolicy()

  // Database-backed adapters are built on access, so a container that never
  // reads data never opens the database.
  const db = () => connection().db
  const usersRepository = () => new DrizzleUserRepository(db())
  const kudosRepository = () => new DrizzleKudoRepository(db())
  const allowanceSetting = () => new DrizzleAllowanceSettingRepository(db())
  const rewardsRepository = () => new DrizzleRewardRepository(db())
  const redemptionsRepository = () => new DrizzleRedemptionRepository(db())
  // Who is calling, and the session that says so. Swapping the demo login for
  // SSO means replacing this one adapter (IdentityProvider + SessionStore).
  const identity = () => new DemoIdentityProvider(new NextCookieJar(), usersRepository(), clock)
  // Every write use-case records its attempts here (see CLAUDE.md, "Audit trail").
  const audit = new DrizzleAuditLog(db, nextClientIp)
  const demoStore = () => new DrizzleDemoDataStore(db, config.timeZone)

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
    recreate: async () => {
      if (process.env.NODE_ENV === 'production') {
        return err(new ConflictError('Refusing to reset the database in production.'))
      }
      const migrated = migrate()
      if (!migrated.ok) return migrated
      return demoStore().restoreSeed(clock.now())
    },
    get runDemoResetIfDue() {
      return new RunDemoResetIfDue(demoStore(), env, audit, clock)
    },
  }

  return {
    clock,
    config,
    demoConfig: env,
    get listActiveUsers() {
      return new ListActiveUsers(usersRepository(), userPolicy)
    },
    get logIn() {
      return new LogIn(usersRepository(), identity(), audit, clock)
    },
    get logOut() {
      const session = identity()
      return new LogOut(session, session, audit, clock)
    },
    get getCurrentUser() {
      return new GetCurrentUser(identity(), userPolicy, usersRepository())
    },
    get canAccessAdmin() {
      return new CanAccessAdmin(identity(), userPolicy)
    },
    get giveKudo() {
      return new GiveKudo(identity(), kudoPolicy, usersRepository(), kudosRepository(), allowanceSetting(), clock, config, audit)
    },
    get listKudos() {
      return new ListKudos(identity(), kudoPolicy, kudosRepository())
    },
    get listKudoRecipients() {
      return new ListKudoRecipients(identity(), kudoPolicy, usersRepository())
    },
    get toggleReaction() {
      return new ToggleReaction(identity(), kudoPolicy, new DrizzleReactionRepository(db()), clock, audit)
    },
    get getRemainingAllowance() {
      return new GetRemainingAllowance(identity(), allowancePolicy, kudosRepository(), allowanceSetting(), clock, config)
    },
    get getMonthlyAllowance() {
      return new GetMonthlyAllowance(identity(), allowancePolicy, allowanceSetting())
    },
    get setMonthlyAllowance() {
      return new SetMonthlyAllowance(identity(), allowancePolicy, allowanceSetting(), clock, audit)
    },
    get getMyPoints() {
      return new GetMyPoints(identity(), redemptionPolicy, new DrizzlePointsLedger(db()))
    },
    get requestRedemption() {
      return new RequestRedemption(identity(), redemptionPolicy, redemptionsRepository(), clock, audit)
    },
    get listMyRedemptions() {
      return new ListMyRedemptions(identity(), redemptionPolicy, redemptionsRepository())
    },
    get listPendingRedemptions() {
      return new ListPendingRedemptions(identity(), redemptionPolicy, redemptionsRepository(), new DrizzlePointsLedger(db()))
    },
    get approveRedemption() {
      return new DecideRedemption('approved', identity(), redemptionPolicy, redemptionsRepository(), clock, audit)
    },
    get rejectRedemption() {
      return new DecideRedemption('rejected', identity(), redemptionPolicy, redemptionsRepository(), clock, audit)
    },
    get listAllRewards() {
      return new ListAllRewards(identity(), rewardPolicy, rewardsRepository())
    },
    get createReward() {
      return new CreateReward(identity(), rewardPolicy, rewardsRepository(), clock, audit)
    },
    get updateReward() {
      return new UpdateReward(identity(), rewardPolicy, rewardsRepository(), clock, audit)
    },
    get deactivateReward() {
      return new DeactivateReward(identity(), rewardPolicy, rewardsRepository(), clock, audit)
    },
    get deleteReward() {
      return new DeleteReward(identity(), rewardPolicy, rewardsRepository(), clock, audit)
    },
    get getGameRules() {
      return new GetGameRules(allowanceSetting(), clock, config)
    },
    get getLatestKudo() {
      return new GetLatestKudo(kudosRepository())
    },
    get listTopReceivers() {
      return new ListTopReceivers(kudosRepository(), clock, config)
    },
    get getRecap() {
      return new GetRecap(identity(), recapPolicy, new DrizzleRecapDataSource(db()), new DrizzleRecapRepository(db()), recapWriter(clock), clock, config, audit)
    },
    get regenerateRecap() {
      return new RegenerateRecap(identity(), recapPolicy, new DrizzleRecapDataSource(db()), new DrizzleRecapRepository(db()), recapWriter(clock), clock, config, audit)
    },
    get listRewardCatalog() {
      return new ListRewardCatalog(rewardsRepository())
    },
    get checkHealth() {
      return new CheckHealth(new SqliteHealthProbe(db))
    },
    maintenance,
  }
}
