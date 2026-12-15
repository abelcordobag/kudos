import Link from 'next/link'
import type { RemainingAllowanceDto } from '@/app/_server/allowance'
import type { PointsDto } from '@/app/_server/points'
import { formatResetDate } from '../wall/format'

const card = 'flex flex-col gap-2.5 rounded-[20px] border border-line bg-surface p-5'

/**
 * The two separate balances: points to give (expire at month end) and XP to
 * spend (never expire). Every number comes from a use-case.
 */
export function Balances({ allowance, points, timeZone }: { allowance: RemainingAllowanceDto | null; points: PointsDto | null; timeZone: string }) {
  const leftPercent = allowance && allowance.monthlyAllowance > 0 ? Math.min(100, (allowance.remaining / allowance.monthlyAllowance) * 100) : 0
  return (
    <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,300px),1fr))] gap-4">
      <section aria-labelledby="give-title" className={card}>
        <span id="give-title" className="pixel text-xs text-accent-text">
          POINTS TO GIVE
        </span>
        {allowance ? (
          <>
            <p className="flex items-baseline gap-2" data-testid="profile-allowance">
              <span className="pixel text-[32px] leading-none">{allowance.remaining}</span>
              <span className="text-sm text-muted">
                of {allowance.monthlyAllowance} this month · {allowance.given} given
              </span>
            </p>
            <div
              role="progressbar"
              aria-label="Points left to give"
              aria-valuemin={0}
              aria-valuemax={allowance.monthlyAllowance}
              aria-valuenow={allowance.remaining}
              className="h-2.5 overflow-hidden rounded-full bg-canvas"
            >
              <div className="h-full rounded-full bg-accent" style={{ width: `${leftPercent}%` }} />
            </div>
            <p className="text-[13px] text-muted">
              Use them or lose them: they expire on {formatResetDate(allowance.resetsAt, timeZone)}. You can&apos;t spend these, only give them.
            </p>
          </>
        ) : (
          <p className="text-sm text-muted" data-testid="profile-allowance">
            Allowance unavailable
          </p>
        )}
        <Link href="/" className="self-start text-sm font-semibold text-accent-text hover:text-accent-hover">
          Give kudos
        </Link>
      </section>

      <section aria-labelledby="xp-title" className={card}>
        <span id="xp-title" className="pixel text-xs text-xp">
          XP TO SPEND
        </span>
        {points ? (
          <>
            <p className="flex items-baseline gap-2" data-testid="profile-xp">
              <span className="pixel text-[32px] leading-none text-xp">{points.available}</span>
              <span className="text-sm text-muted">of {points.received} received from teammates</span>
            </p>
            <p className="text-[13px] text-muted" data-testid="profile-xp-detail">
              {points.reserved} XP on hold for pending requests · {points.spent} XP spent on approved requests. XP never expires.
            </p>
          </>
        ) : (
          <p className="text-sm text-muted" data-testid="profile-xp">
            Balance unavailable
          </p>
        )}
        <Link href="/rewards" className="self-start text-sm font-semibold text-accent-text hover:text-accent-hover">
          Visit the shop
        </Link>
      </section>
    </div>
  )
}
