'use client'

import { useState } from 'react'
import { getRemainingAllowance } from '@/app/actions/allowance'
import { listKudos, toggleReaction } from '@/app/actions/kudos'
import type { RemainingAllowanceDto } from '@/app/_server/allowance'
import type { KudoFeedItemDto, KudoPageDto, KudoRecipientDto } from '@/app/_server/kudos'
import type { KudoCategory, Reaction } from '@/lib/core/kudos/domain/kudo'
import { CategoryFilter } from './CategoryFilter'
import { Confetti } from './Confetti'
import { applyReaction, appendPage } from './feed'
import { GiveKudoDialog } from './GiveKudoDialog'
import { KudoCard } from './KudoCard'
import { messageFor, type UiMessage } from './messages'
import { ReactionBar } from './ReactionBar'

/**
 * The Wall's client state. Every change comes from a server action's answer:
 * after a kudo the first page and the allowance are fetched again; a reaction
 * applies the state the server stored. No rule is decided here.
 */
export function Wall({
  initialPage,
  initialAllowance,
  recipients,
  category,
  timeZone,
}: {
  initialPage: KudoPageDto
  initialAllowance: RemainingAllowanceDto | null
  recipients: readonly KudoRecipientDto[]
  category: KudoCategory | undefined
  timeZone: string
}) {
  const [items, setItems] = useState<readonly KudoFeedItemDto[]>(initialPage.items)
  const [nextCursor, setNextCursor] = useState(initialPage.nextCursor)
  const [allowance, setAllowance] = useState(initialAllowance)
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
    const [page, remaining] = await Promise.all([listKudos(filter), getRemainingAllowance()])
    if (page.ok) {
      setItems(page.data.items)
      setNextCursor(page.data.nextCursor)
    } else {
      setNotice(messageFor(page.error))
    }
    if (remaining.ok) setAllowance(remaining.data)
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Wall</h1>
          <p className="text-sm text-slate-600 dark:text-slate-400" data-testid="wall-allowance">
            {allowance ? `${allowance.remaining} of ${allowance.monthlyAllowance} points left to give this month` : 'Allowance unavailable'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setGiving(true)}
          className="rounded-full bg-indigo-600 px-5 py-2.5 font-semibold text-white shadow-sm hover:bg-indigo-700 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-indigo-500"
        >
          Give kudos
        </button>
      </div>

      {notice && (
        <p role="alert" className="flex items-start justify-between gap-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950 dark:text-red-200">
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
        <p className="rounded-2xl border border-dashed border-slate-300 p-8 text-center text-slate-500 dark:border-slate-700">
          {category ? 'No kudos in this category yet.' : 'No kudos yet. Be the first to give one!'}
        </p>
      ) : (
        <ol className="space-y-3" aria-label="Kudos">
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
        <div className="flex justify-center">
          <button
            type="button"
            onClick={loadMore}
            disabled={loadingMore}
            className="rounded-full border border-slate-300 px-4 py-2 text-sm hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:hover:bg-slate-800"
          >
            {loadingMore ? 'Loading…' : 'Load more'}
          </button>
        </div>
      )}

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
