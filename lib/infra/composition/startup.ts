import type { Result } from '@/lib/core/shared/result'
import type { DemoResetOutcome } from '@/lib/core/demo/use-cases/RunDemoResetIfDue'
import { readRecapWriterSettings } from '@/lib/infra/recap/EnvRecapWriterSettings'
import { makeContainer } from './container'

/** How often the server checks whether the demo reset is due. */
export const DEMO_RESET_TICK_MS = 60_000

type Log = (message: string) => void
type Tick = () => Promise<Result<DemoResetOutcome, { message: string }>>

interface TickHolder {
  __kudosDemoResetTick?: ReturnType<typeof setInterval>
}

/**
 * Starts the demo-reset tick once per process: a second call (Next.js dev
 * reloads the instrumentation module) finds the timer on the holder and does
 * nothing. Runs once right away, then every `everyMs`.
 */
export const startDemoResetTick = (tick: Tick, log: Log, holder: TickHolder = globalThis as TickHolder, everyMs = DEMO_RESET_TICK_MS): boolean => {
  if (holder.__kudosDemoResetTick) return false
  let running = false
  const run = async () => {
    if (running) return
    running = true
    try {
      const result = await tick()
      if (!result.ok) log(`demo reset failed: ${result.error.message}`)
      else if (result.value.kind === 'reset')
        log(`demo reset: data restored (${result.value.counts.kudos} kudos)${result.value.reason === 'seedChanged' ? ', the seed changed' : ''}`)
      else if (result.value.kind === 'baseline') log('demo reset: interval starts now')
    } finally {
      running = false
    }
  }
  holder.__kudosDemoResetTick = setInterval(run, everyMs)
  holder.__kudosDemoResetTick.unref?.()
  void run()
  return true
}

/**
 * Server startup, called from instrumentation.ts register() in the Node.js
 * runtime only (never during `next build`, when the volume is not mounted):
 * apply the migrations, seed an empty database, warn about missing settings
 * (by name, never by value) and start the demo-reset tick.
 */
export const startServer = async (env: Readonly<Record<string, string | undefined>> = process.env, log: Log = console.log, warn: Log = console.warn): Promise<void> => {
  const { maintenance } = makeContainer()

  const migrated = maintenance.migrate()
  if (!migrated.ok) {
    warn(`startup: ${migrated.error.message}`)
    return
  }
  const seeded = maintenance.seedDemoData()
  if (seeded.ok) log(`startup: empty database seeded (${seeded.value.users} users, ${seeded.value.kudos} kudos)`)
  else if (seeded.error._tag !== 'Conflict') warn(`startup: ${seeded.error.message}`)

  if ((env.SESSION_SECRET?.length ?? 0) < 32) warn('startup: SESSION_SECRET is missing or shorter than 32 characters; login is disabled')
  if (!env.AUDIT_IP_SALT?.trim()) warn('startup: AUDIT_IP_SALT is not set; audit rows are stored without an IP hash')
  if (!env.DEMO_RESET_INTERVAL_HOURS?.trim()) log('startup: DEMO_RESET_INTERVAL_HOURS is not set; the demo reset is disabled')
  const writer = readRecapWriterSettings(env)
  if (writer.kind === 'none' && writer.reason) warn(`startup: ${writer.reason}`)
  else if (writer.kind === 'none') log('startup: LLM_PROVIDER is not set; the recap shows cached summaries only')
  else if (writer.kind === 'fake') log('startup: LLM_PROVIDER=fake; recap summaries come from the local template writer, no LLM is called')

  startDemoResetTick(() => maintenance.runDemoResetIfDue.execute(), log)
}
