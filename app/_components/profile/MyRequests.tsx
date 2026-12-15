import Link from 'next/link'
import type { PointsDto } from '@/app/_server/points'
import type { RedemptionDto } from '@/app/_server/redemption'
import { formatResetDate } from '../wall/format'
import { requestNote, type StatusTone, statusOf } from './requests'

const TONES: Record<StatusTone, string> = {
  pending: 'border-gold text-gold',
  approved: 'border-accent-line bg-accent-soft text-accent-text',
  rejected: 'border-xp-line bg-danger-soft text-danger',
}

/** The person's XP and their redemption requests. HR's notes are rendered as text. */
export function MyRequests({ points, requests, timeZone }: { points: PointsDto | null; requests: readonly RedemptionDto[] | null; timeZone: string }) {
  return (
    <div className="flex flex-col gap-6">
      <section aria-labelledby="xp-title" className="flex max-w-[560px] flex-col gap-2.5 rounded-[20px] border border-line bg-surface p-5">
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
          <p className="text-sm text-muted">Balance unavailable</p>
        )}
        <Link href="/rewards" className="self-start text-sm font-semibold text-accent-text hover:text-accent-hover">
          Visit the shop
        </Link>
      </section>

      <section aria-labelledby="requests-title" className="flex flex-col gap-3">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <h2 id="requests-title" className="font-display text-xl">
            My requests
          </h2>
          <span className="text-[13px] text-muted">HR approves or rejects each one. A rejection returns your XP.</span>
        </div>
        {requests === null ? (
          <p className="text-sm text-muted">Your requests could not be loaded. Please reload the page.</p>
        ) : requests.length === 0 ? (
          <p className="rounded-[18px] border border-dashed border-line p-6 text-center text-muted">
            No requests yet. Pick something in the{' '}
            <Link href="/rewards" className="font-medium text-accent-text underline">
              reward shop
            </Link>
            .
          </p>
        ) : (
          <div className="relative overflow-x-auto rounded-[20px] border border-line bg-surface" tabIndex={0} role="region" aria-label="My requests table">
            <table className="w-full min-w-[620px] border-collapse text-sm">
              <thead>
                <tr className="text-left text-muted">
                  <th scope="col" className="px-[18px] py-3 font-medium">
                    Reward
                  </th>
                  <th scope="col" className="px-[18px] py-3 font-medium">
                    Cost
                  </th>
                  <th scope="col" className="px-[18px] py-3 font-medium">
                    Requested
                  </th>
                  <th scope="col" className="px-[18px] py-3 font-medium">
                    Status
                  </th>
                </tr>
              </thead>
              <tbody>
                {requests.map((request) => {
                  const status = statusOf(request.status)
                  return (
                    <tr key={request.id} className="border-t border-line-soft" data-testid="my-request">
                      <td className="px-[18px] py-3 font-semibold">
                        {request.reward.name}
                        <div className="text-[13px] font-normal text-muted">{requestNote(request)}</div>
                      </td>
                      <td className="pixel px-[18px] py-3 text-xp">{request.points} XP</td>
                      <td className="px-[18px] py-3 text-ink-soft">{formatResetDate(request.requestedAt, timeZone)}</td>
                      <td className="px-[18px] py-3">
                        <span className={`inline-flex rounded-full border px-2.5 py-1 text-[13px] font-semibold ${TONES[status.tone]}`}>{status.label}</span>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}
