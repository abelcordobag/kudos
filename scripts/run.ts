import type { Result } from '@/lib/core/shared/result'

/** Runs a maintenance step: prints its outcome and sets the exit code. */
export const report = <T>(label: string, result: Result<T, { message: string; cause?: unknown }>, describe: (value: T) => string): void => {
  if (result.ok) {
    console.log(`${label}: ${describe(result.value)}`)
    return
  }
  console.error(`${label} failed: ${result.error.message}`)
  if (result.error.cause instanceof Error) console.error(`  cause: ${result.error.cause.message}`)
  process.exitCode = 1
}

export const describeCounts = (c: { users: number; kudos: number; rewards: number }): string =>
  `${c.users} users, ${c.kudos} kudos, ${c.rewards} rewards`
