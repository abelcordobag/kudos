'use client'

import Link from 'next/link'
import { useState } from 'react'
import { getRemainingAllowance } from '@/app/actions/allowance'
import { listKudos, listTopReceivers, toggleReaction } from '@/app/actions/kudos'
import type { RemainingAllowanceDto } from '@/app/_server/allowance'
import type { KudoFeedItemDto, KudoPageDto, KudoRecipientDto } from '@/app/_server/kudos'
import type { PointsDto } from '@/app/_server/points'
import type { TopReceiverDto } from '@/app/_server/welcome'
import type { KudoCategory, Reaction } from '@/lib/core/kudos/domain/kudo'
import { CategoryFilter } from './CategoryFilter'
import { Confetti } from './Confetti'
import { applyReaction, appendPage } from './feed'
import { formatResetDate, monthName } from './format'
import { GiveKudoDialog } from './GiveKudoDialog'
import { KudoCard } from './KudoCard'
import { messageFor, type UiMessage } from './messages'
import { ReactionBar } from './ReactionBar'
import { TopReceivers, WALL_TOP_RECEIVERS } from './TopReceivers'


/**
 * The Wall's client state. Every change comes from a server action's answer:
 * after a kudo the first page, the allowance and the ranking are fetched
 * again; a reaction applies the state the server stored. No rule is decided here.
 */
export function Wall({
  initialPage,
  initialAllowance,
  points,
  initialTop,
  recipients,
  category,
  timeZone,
}: {
  initialPage: KudoPageDto
  initialAllowance: RemainingAllowanceDto | null
  points: PointsDto | null
  initialTop: readonly TopReceiverDto[] | null
  recipients: readonly KudoRecipientDto[]
  category: KudoCategory | undefined
  timeZone: string
}) {
  const [items, setItems] = useState<readonly KudoFeedItemDto[]>(initialPage.items)
  const [nextCursor, setNextCursor] = useState(initialPage.nextCursor)
  const [allowance, setAllowance] = useState(initialAllowance)
  const [top, setTop] = useState(initialTop)
  const [notice, setNotice] = useState<UiMessage | null>(null)
  const [loadingMore, setLoadingMore] = useState(false)
  const [reacting, setReacting] = useState<string | null>(null)
  const [giving, setGiving] = useState(false)
  const [burst, setBurst] = useState(0)

  const filter = category === undefined ? {} : { category }

  const loadMore = async () => {
    if (!nextCursor) return
    setLoadingMore(true)
    const result = await listKudos({ ...filter, cursor: nextCursor })
    setLoadingMore(false)
    if (!result.ok) return setNotice(messageFor(result.error))
    setItems((current) => appendPage(current, result.data.items))
    setNextCursor(result.data.nextCursor)
  }

  const react = async (kudoId: string, reaction: Reaction) => {
    setReacting(kudoId)
    const result = await toggleReaction({ kudoId, reaction })
    setReacting(null)
    if (!result.ok) return setNotice(messageFor(result.error))
    setItems((current) => applyReaction(current, kudoId, reaction, result.data.active))
  }

  const afterGiving = async () => {
    setGiving(false)
    setBurst((n) => n + 1)
    const [page, remaining, ranking] = await Promise.all([listKudos(filter), getRemainingAllowance(), listTopReceivers({ limit: WALL_TOP_RECEIVERS })])
    if (page.ok) {
      setItems(page.data.items)
      setNextCursor(page.data.nextCursor)
    } else {
      setNotice(messageFor(page.error))
    }
    if (remaining.ok) setAllowance(remaining.data)
    if (ranking.ok) setTop(ranking.data)
  }

  const leftPercent = allowance && allowance.monthlyAllowance > 0 ? Math.min(100, (allowance.remaining / allowance.monthlyAllowance) * 100) : 0

  return (
    <div className="flex flex-wrap items-start gap-8">
      <section aria-labelledby="wall-title" className="flex min-w-0 flex-[999_1_640px] flex-col gap-[18px]">
        <div>
          <span className="pixel text-xs text-accent-text">LIVE FEED</span>
          <h1 id="wall-title" className="mt-1 font-display text-[26px]">
            The Wall
          </h1>
        </div>

        {notice && (
          <p role="alert" className="flex items-start justify-between gap-3 rounded-xl bg-danger-soft px-3 py-2 text-sm text-danger">
            <span>
              {notice.text}{' '}
              {notice.signIn && (
                <a href="/login" className="font-medium underline">
                  Sign in again
                </a>
              )}
            </span>
            <button type="button" onClick={() => setNotice(null)} aria-label="Dismiss" className="leading-none">
              ×
            </button>
          </p>
        )}

        <CategoryFilter current={category} />

        {items.length === 0 ? (
          <p className="rounded-[18px] border border-dashed border-line p-8 text-center text-muted">
            {category ? 'No kudos in this category yet.' : 'No kudos yet. Be the first to give one!'}
          </p>
        ) : (
          <ol className="flex flex-col gap-3" aria-label="Kudos">
            {items.map((kudo) => (
              <li key={kudo.id}>
                <KudoCard kudo={kudo} timeZone={timeZone}>
                  <ReactionBar
                    counts={kudo.reactions}
                    mine={kudo.myReactions}
                    pending={reacting === kudo.id}
                    onToggle={(reaction) => react(kudo.id, reaction)}
                  />
                </KudoCard>
              </li>
            ))}
          </ol>
        )}

        {nextCursor && (
          <button
            type="button"
            onClick={loadMore}
            disabled={loadingMore}
            className="self-center rounded-full border border-line px-5 py-2.5 text-sm hover:border-accent-line focus-visible:outline-2 focus-visible:outline-accent disabled:opacity-60"
          >
            {loadingMore ? 'Loading…' : 'Load more'}
          </button>
        )}
      </section>

      <aside aria-label="Your round and leaderboard" className="flex min-w-0 flex-[1_1_320px] flex-col gap-4">
        <div className="glow flex flex-col gap-3.5 rounded-[20px] border border-accent-line bg-surface p-5">
          <span className="pixel text-xs text-accent-text">YOUR ROUND{allowance ? ` · ${monthName(allowance.month).toUpperCase()}` : ''}</span>
          {allowance ? (
            <>
              <p className="flex items-baseline gap-2" data-testid="wall-allowance">
                <span className="pixel text-[34px] leading-none">{allowance.remaining}</span>
                <span className="text-sm text-muted">of {allowance.monthlyAllowance} points left to give</span>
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
              <p className="text-[13px] text-muted">Unused points expire. New round on {formatResetDate(allowance.resetsAt, timeZone)}.</p>
            </>
          ) : (
            <p className="text-sm text-muted" data-testid="wall-allowance">
              Allowance unavailable
            </p>
          )}
          <button
            type="button"
            onClick={() => setGiving(true)}
            className="rounded-full bg-accent p-3 font-semibold text-on-accent hover:bg-accent-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
          >
            Give kudos
          </button>
        </div>

        <div className="flex items-center justify-between gap-3 rounded-[20px] border border-line bg-surface p-5">
          <div>
            <span className="pixel text-xs text-muted">XP TO SPEND</span>
            <p className="pixel text-[26px] leading-tight text-xp" data-testid="wall-xp-to-spend">
              {points ? points.available : '–'}
            </p>
          </div>
          <Link href="/rewards" className="text-sm font-semibold text-accent-text hover:text-accent-hover">
            Visit the shop
          </Link>
        </div>

        <div className="rounded-[20px] border border-line bg-surface p-5">
          <h2 className="pixel text-xs text-muted">MOST THANKED THIS MONTH</h2>
          <TopReceivers ranking={top} />
        </div>
      </aside>

      <GiveKudoDialog
        open={giving}
        onClose={() => setGiving(false)}
        onGiven={afterGiving}
        recipients={recipients}
        allowance={allowance}
        timeZone={timeZone}
      />
      <Confetti burst={burst} />
    </div>
  )
}
