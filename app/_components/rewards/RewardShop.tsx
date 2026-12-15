'use client'

import Link from 'next/link'
import { useEffect, useRef, useState } from 'react'
import { getMyPoints, requestRedemption } from '@/app/actions/redemption'
import { listRewardCatalog } from '@/app/actions/rewards'
import type { PointsDto } from '@/app/_server/points'
import type { RewardDto } from '@/app/_server/welcome'
import type { RewardType } from '@/lib/core/rewards/domain/reward'
import { chip } from '../wall/CategoryFilter'
import type { UiMessage } from '../wall/messages'
import { RewardCard } from './RewardCard'
import { cardState, redeemMessageFor, rewardsOfType, SHOP_FILTERS, shopHref, xpLeftAfter } from './shop'

/**
 * The reward shop's client state. The balance and the catalog only change
 * from the server's answers: after a request (accepted or refused) both are
 * fetched again. Whether a request is accepted is decided by the server.
 */
export function RewardShop({
  initialRewards,
  initialPoints,
  type,
}: {
  initialRewards: readonly RewardDto[]
  initialPoints: PointsDto | null
  type: RewardType | undefined
}) {
  const [rewards, setRewards] = useState(initialRewards)
  const [points, setPoints] = useState(initialPoints)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [problem, setProblem] = useState<UiMessage | null>(null)
  const [requested, setRequested] = useState<{ name: string; points: number } | null>(null)
  const [sending, setSending] = useState(false)
  const panelTitle = useRef<HTMLHeadingElement>(null)

  const available = points?.available ?? null
  const selected = rewards.find((reward) => reward.id === selectedId) ?? null
  const shown = rewardsOfType(rewards, type)

  useEffect(() => {
    if (selectedId === null) return
    panelTitle.current?.focus()
    panelTitle.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }, [selectedId])

  const choose = (id: string) => {
    setSelectedId(id)
    setProblem(null)
    setRequested(null)
  }

  const cancel = () => {
    setSelectedId(null)
    setProblem(null)
  }

  const refresh = async () => {
    const [balance, catalog] = await Promise.all([getMyPoints(), listRewardCatalog()])
    if (balance.ok) setPoints(balance.data)
    if (catalog.ok) setRewards(catalog.data)
  }

  const confirm = async () => {
    if (!selected) return
    setSending(true)
    const result = await requestRedemption({ rewardId: selected.id })
    // The answer is shown together with the balance the server holds after it.
    await refresh()
    // Accepted or refused, the request is over: the panel closes or shows why.
    setSelectedId(null)
    if (result.ok) {
      setRequested({ name: result.data.reward.name, points: result.data.points })
      setProblem(null)
    } else {
      setProblem(redeemMessageFor(result.error))
    }
    setSending(false)
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <span className="pixel text-xs text-accent-text">REWARD SHOP</span>
          <h1 className="mt-1 font-display text-[26px]">Cash in your XP</h1>
        </div>
        <p className="flex items-baseline gap-2 rounded-2xl border border-xp-line bg-surface px-4 py-2.5" data-testid="shop-balance">
          <span className="pixel text-[26px] leading-none text-xp">{points ? points.available : '–'}</span>
          <span className="text-sm text-muted">{points ? `XP to spend · ${points.reserved} on hold` : 'Balance unavailable'}</span>
        </p>
      </div>

      <p className="rounded-[14px] border border-dashed border-line bg-sunken px-3.5 py-2.5 text-sm text-ink-soft">
        Example prizes for this demo. In a real rollout your company sets the catalog, the prices and the rules.
      </p>

      <nav aria-label="Filter by type">
        <ul className="flex flex-wrap gap-2">
          <li>
            <Link href={shopHref(undefined)} scroll={false} aria-current={type === undefined ? 'page' : undefined} className={chip(type === undefined)}>
              All
            </Link>
          </li>
          {SHOP_FILTERS.map((filter) => (
            <li key={filter.type}>
              <Link href={shopHref(filter.type)} scroll={false} aria-current={type === filter.type ? 'page' : undefined} className={chip(type === filter.type)}>
                {filter.label}
              </Link>
            </li>
          ))}
        </ul>
      </nav>

      {requested && (
        <p role="status" className="rounded-xl border border-accent-line bg-accent-soft px-3.5 py-2.5 text-sm text-ink">
          <span className="font-semibold">Pending approval.</span> Your request for {requested.name} is waiting for HR. {requested.points} XP is on hold
          until they decide; if they reject it, you get it back.
        </p>
      )}

      <div className="flex flex-wrap items-start gap-6">
        {shown.length === 0 ? (
          <p className="min-w-0 flex-[999_1_620px] rounded-[18px] border border-dashed border-line p-8 text-center text-muted">
            {type ? 'No rewards of this type right now.' : 'No rewards in the catalog right now.'}
          </p>
        ) : (
          <ul aria-label="Rewards" className="grid min-w-0 flex-[999_1_620px] grid-cols-[repeat(auto-fill,minmax(240px,1fr))] gap-3.5">
            {shown.map((reward) => (
              <li key={reward.id} className="grid">
                <RewardCard reward={reward} state={cardState(reward, available)} selected={reward.id === selectedId} onRedeem={() => choose(reward.id)} />
              </li>
            ))}
          </ul>
        )}

        {(selected || problem) && (
          <aside aria-labelledby="confirm-title" className="glow flex min-w-0 flex-[1_1_300px] flex-col gap-3 rounded-[20px] border border-accent-line bg-surface p-5">
            <span className="pixel text-xs text-accent-text">CONFIRM REDEMPTION</span>
            <h2 id="confirm-title" ref={panelTitle} tabIndex={-1} className="font-display text-lg outline-none">
              {selected ? selected.name : 'Request not sent'}
            </h2>
            {problem && (
              <p role="alert" className="rounded-xl bg-danger-soft px-3 py-2 text-sm text-danger">
                {problem.text}{' '}
                {problem.signIn && (
                  <a href="/login" className="font-medium underline">
                    Sign in again
                  </a>
                )}
              </p>
            )}
            {selected && available !== null && (
              <>
                <div className="flex justify-between border-t border-line-soft pt-2.5 text-sm text-ink-soft">
                  <span>Cost</span>
                  <span className="pixel text-xp">{selected.cost} XP</span>
                </div>
                <div className="flex justify-between text-sm text-ink-soft">
                  <span>XP left after</span>
                  <span className="pixel text-ink" data-testid="xp-left-after">
                    {xpLeftAfter(available, selected.cost)} XP
                  </span>
                </div>
                <p className="text-[13px] text-muted">Your XP is put on hold until HR decides. If they reject it, you get it back.</p>
                <button
                  type="button"
                  onClick={confirm}
                  disabled={sending}
                  className="min-h-[46px] rounded-full bg-accent p-3 font-semibold text-on-accent hover:bg-accent-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-60"
                >
                  {sending ? 'Sending…' : 'Confirm request'}
                </button>
              </>
            )}
            <button
              type="button"
              onClick={cancel}
              disabled={sending}
              className="rounded-full border border-line p-[11px] text-ink-soft hover:border-accent-line focus-visible:outline-2 focus-visible:outline-accent disabled:opacity-60"
            >
              {selected ? 'Cancel' : 'Close'}
            </button>
          </aside>
        )}
      </div>
    </div>
  )
}
