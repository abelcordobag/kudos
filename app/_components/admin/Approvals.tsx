'use client'

import { useEffect, useId, useRef, useState } from 'react'
import { approveRedemption, listPendingRedemptions, rejectRedemption } from '@/app/actions/redemption'
import type { PendingRedemptionDto } from '@/app/_server/redemption'
import { ADMIN_NOTE_MAX_LENGTH } from '@/lib/core/redemption/domain/redemption'
import { Avatar } from '../Avatar'
import { Confetti } from '../wall/Confetti'
import { formatKudoDate } from '../wall/format'
import type { UiMessage } from '../wall/messages'
import { adminMessageFor } from './admin'
import { Notice } from './Notice'

type Decision = 'approve' | 'reject'

const field =
  'rounded-xl border border-line bg-canvas px-3 py-2.5 text-sm text-ink focus-visible:border-accent focus-visible:outline-2 focus-visible:outline-accent aria-[invalid=true]:border-danger'

/**
 * Pending requests and the decision panel. The list only changes from the
 * server: after a decision (accepted or refused) it is fetched again.
 */
export function Approvals({
  initialPending,
  timeZone,
  onCount,
}: {
  initialPending: readonly PendingRedemptionDto[] | null
  timeZone: string
  onCount: (count: number) => void
}) {
  const [pending, setPending] = useState(initialPending)
  const [open, setOpen] = useState<{ id: string; decision: Decision } | null>(null)
  const [note, setNote] = useState('')
  const [problem, setProblem] = useState<UiMessage | null>(null)
  const [done, setDone] = useState<string | null>(null)
  const [sending, setSending] = useState(false)
  const [burst, setBurst] = useState(0)
  const panelTitle = useRef<HTMLHeadingElement>(null)
  const ids = useId()

  const chosen = pending?.find((p) => p.id === open?.id) ?? null

  useEffect(() => {
    if (open === null) return
    panelTitle.current?.focus()
    panelTitle.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }, [open])

  const start = (id: string, decision: Decision) => {
    setOpen({ id, decision })
    setNote('')
    setProblem(null)
    setDone(null)
  }

  const decide = async () => {
    if (!open || !chosen) return
    setSending(true)
    const input = { redemptionId: open.id, note: note.trim() === '' ? null : note }
    const result = await (open.decision === 'approve' ? approveRedemption(input) : rejectRedemption(input))
    const fresh = await listPendingRedemptions()
    if (fresh.ok) {
      setPending(fresh.data)
      onCount(fresh.data.length)
    }
    if (result.ok) {
      setOpen(null)
      setProblem(null)
      if (open.decision === 'approve') {
        setBurst((n) => n + 1)
        setDone(`Approved: ${chosen.reward.name} for ${chosen.requester.name}. ${chosen.points} XP spent.`)
      } else {
        setDone(`Rejected: ${chosen.reward.name} for ${chosen.requester.name}. ${chosen.points} XP went back to their balance.`)
      }
    } else {
      const message = adminMessageFor(result.error)
      setProblem(message)
      // A request decided elsewhere is gone: close its panel, keep the message.
      if (result.error.tag !== 'Validation') setOpen(null)
    }
    setSending(false)
  }

  const first = chosen ? chosen.requester.name.split(/\s+/)[0] : ''

  return (
    <div className="flex flex-wrap items-start gap-6">
      <section id="approvals" aria-labelledby="approvals-title" className="flex min-w-0 flex-[999_1_620px] scroll-mt-6 flex-col gap-3">
        <h2 id="approvals-title" className="font-display text-lg">
          Pending requests
        </h2>
        {done && (
          <p role="status" className="rounded-xl border border-accent-line bg-accent-soft px-3.5 py-2.5 text-sm text-ink">
            {done}
          </p>
        )}
        {problem && !open && <Notice message={problem} onDismiss={() => setProblem(null)} />}
        {pending === null ? (
          <p className="text-sm text-muted">The pending requests could not be loaded. Please reload the page.</p>
        ) : pending.length === 0 ? (
          <p className="rounded-[18px] border border-dashed border-line p-6 text-center text-muted">No pending requests. Nothing to decide right now.</p>
        ) : (
          <ul aria-label="Pending requests" className="flex flex-col gap-3">
            {pending.map((p) => (
              <li key={p.id}>
                <article
                  aria-label={`${p.requester.name} wants ${p.reward.name}`}
                  data-redemption-id={p.id}
                  className={`flex flex-wrap items-center gap-3.5 rounded-[18px] border bg-surface px-[18px] py-4 ${open?.id === p.id ? 'border-accent' : 'border-line'}`}
                >
                  <Avatar id={p.requester.id} name={p.requester.name} size={40} />
                  <div className="min-w-0 flex-[1_1_220px]">
                    <p className="text-[15px]">
                      <b>{p.requester.name}</b> wants <b>{p.reward.name}</b>
                    </p>
                    <p className="text-[13px] text-muted">
                      {formatKudoDate(p.requestedAt, timeZone)} · has {p.requesterAvailable} XP besides this request
                    </p>
                  </div>
                  <span className="pixel text-base text-xp">{p.points} XP</span>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => start(p.id, 'approve')}
                      aria-label={`Approve ${p.reward.name} for ${p.requester.name}`}
                      className="min-h-10 rounded-full bg-accent px-4 py-2 text-sm font-semibold text-on-accent hover:bg-accent-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                    >
                      Approve
                    </button>
                    <button
                      type="button"
                      onClick={() => start(p.id, 'reject')}
                      aria-label={`Reject ${p.reward.name} for ${p.requester.name}`}
                      className="min-h-10 rounded-full border border-xp-line px-4 py-2 text-sm text-danger hover:bg-danger-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
                    >
                      Reject
                    </button>
                  </div>
                </article>
              </li>
            ))}
          </ul>
        )}
      </section>

      {open && chosen && (
        <aside
          aria-labelledby={`${ids}-title`}
          className={`flex min-w-0 flex-[1_1_300px] flex-col gap-3 rounded-[20px] border bg-surface p-5 ${
            open.decision === 'reject' ? 'border-xp-line shadow-[0_0_0_4px_var(--k-xp-soft)]' : 'glow border-accent-line'
          }`}
        >
          <span className={`pixel text-xs ${open.decision === 'reject' ? 'text-danger' : 'text-accent-text'}`}>
            {open.decision === 'reject' ? 'REJECT REQUEST' : 'APPROVE REQUEST'}
          </span>
          <h2 id={`${ids}-title`} ref={panelTitle} tabIndex={-1} className="font-semibold outline-none">
            {chosen.reward.name} for {chosen.requester.name}
          </h2>
          <label htmlFor={`${ids}-note`} className="text-sm font-semibold">
            {open.decision === 'reject' ? `Reason (${first} will see it)` : `Note for ${first} (optional)`}
          </label>
          <textarea
            id={`${ids}-note`}
            rows={3}
            value={note}
            maxLength={ADMIN_NOTE_MAX_LENGTH}
            onChange={(e) => setNote(e.target.value)}
            aria-invalid={problem?.field === 'note'}
            aria-describedby={problem?.field === 'note' ? `${ids}-note-error` : undefined}
            className={`${field} resize-y`}
          />
          {problem && (
            <p id={`${ids}-note-error`} role="alert" className="text-sm text-danger">
              {problem.text}
            </p>
          )}
          <p className="text-[13px] text-muted">
            {open.decision === 'reject'
              ? `Their ${chosen.points} XP go back to their balance.`
              : `Their ${chosen.points} XP on hold are spent. Fulfilling the reward happens outside this app.`}
          </p>
          <div className="flex flex-wrap justify-end gap-2">
            <button
              type="button"
              onClick={() => setOpen(null)}
              disabled={sending}
              className="rounded-full border border-line px-4 py-2 text-sm text-ink-soft hover:border-accent-line focus-visible:outline-2 focus-visible:outline-accent disabled:opacity-60"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={decide}
              disabled={sending}
              className={`rounded-full px-4 py-2 text-sm font-semibold text-on-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-60 ${
                open.decision === 'reject' ? 'bg-mark' : 'bg-accent hover:bg-accent-hover'
              }`}
            >
              {sending ? 'Saving…' : open.decision === 'reject' ? 'Reject request' : 'Approve request'}
            </button>
          </div>
        </aside>
      )}
      <Confetti burst={burst} />
    </div>
  )
}
