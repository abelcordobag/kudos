'use client'

import { useState } from 'react'
import type { PendingRedemptionDto } from '@/app/_server/redemption'
import type { ManagedRewardDto } from '@/app/_server/rewards'
import { chip } from '../wall/CategoryFilter'
import { AllowanceForm } from './AllowanceForm'
import { Approvals } from './Approvals'
import { RewardsAdmin } from './RewardsAdmin'

/** HR's control room: approvals, the catalog and the monthly allowance. */
export function AdminScreen({
  pending,
  rewards,
  monthlyAllowance,
  timeZone,
}: {
  pending: readonly PendingRedemptionDto[] | null
  rewards: readonly ManagedRewardDto[] | null
  monthlyAllowance: number | null
  timeZone: string
}) {
  const [pendingCount, setPendingCount] = useState(pending?.length ?? null)

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="pixel text-xs text-gold">HR CONTROL ROOM</span>
          <h1 className="mt-1 font-display text-[26px]">Admin</h1>
        </div>
        <nav aria-label="Admin sections">
          <ul className="flex flex-wrap gap-2">
            <li>
              <a href="#approvals" className={chip(true)}>
                Approvals{pendingCount === null ? '' : ` · ${pendingCount}`}
              </a>
            </li>
            <li>
              <a href="#catalog" className={chip(false)}>
                Rewards
              </a>
            </li>
            <li>
              <a href="#allowance" className={chip(false)}>
                Allowance
              </a>
            </li>
          </ul>
        </nav>
      </div>
      <Approvals initialPending={pending} timeZone={timeZone} onCount={setPendingCount} />
      <RewardsAdmin initialRewards={rewards} />
      <AllowanceForm initialAllowance={monthlyAllowance} />
    </div>
  )
}
