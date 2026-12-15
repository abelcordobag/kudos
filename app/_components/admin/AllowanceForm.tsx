'use client'

import { useId, useState } from 'react'
import { setMonthlyAllowance } from '@/app/actions/allowance'
import { MONTHLY_ALLOWANCE_MAX, MONTHLY_ALLOWANCE_MIN } from '@/lib/core/allowance/domain/allowance'
import type { UiMessage } from '../wall/messages'
import { adminMessageFor, allowanceDraft } from './admin'
import { Notice } from './Notice'

/** The monthly allowance for everyone. The saved value only changes from the server's answer. */
export function AllowanceForm({ initialAllowance }: { initialAllowance: number | null }) {
  const [saved, setSaved] = useState(initialAllowance)
  const [draft, setDraft] = useState(initialAllowance === null ? '' : String(initialAllowance))
  const [problem, setProblem] = useState<UiMessage | null>(null)
  const [done, setDone] = useState<string | null>(null)
  const [sending, setSending] = useState(false)
  const ids = useId()

  if (saved === null) {
    return (
      <section id="allowance" className="scroll-mt-6 rounded-[20px] border border-line bg-surface p-5">
        <h2 className="font-display text-lg">Monthly allowance</h2>
        <p className="mt-2 text-sm text-muted">The allowance could not be loaded. Please reload the page.</p>
      </section>
    )
  }

  const state = allowanceDraft(saved, draft)
  const pendingChange = state.kind !== 'unchanged'

  const save = async () => {
    if (state.kind !== 'changed') return
    setSending(true)
    const result = await setMonthlyAllowance({ monthlyAllowance: state.to })
    if (result.ok) {
      setSaved(result.data.monthlyAllowance)
      setDraft(String(result.data.monthlyAllowance))
      setProblem(null)
      setDone(`Saved. Everyone can now give ${result.data.monthlyAllowance} points this month.`)
    } else {
      setProblem(adminMessageFor(result.error))
      setDone(null)
    }
    setSending(false)
  }

  const discard = () => {
    setDraft(String(saved))
    setProblem(null)
  }

  return (
    <section
      id="allowance"
      aria-labelledby={`${ids}-title`}
      className="flex max-w-[560px] scroll-mt-6 flex-col gap-3 rounded-[20px] border border-line bg-surface p-5"
    >
      <h2 id={`${ids}-title`} className="font-display text-lg">
        Monthly allowance
      </h2>
      <p className="text-sm text-muted">Points each person can give per month. Points not given expire at month end.</p>
      <form
        onSubmit={(e) => {
          e.preventDefault()
          void save()
        }}
        className="flex flex-col gap-3"
      >
        <label htmlFor={`${ids}-value`} className="text-sm font-semibold">
          Points per person ({MONTHLY_ALLOWANCE_MIN}–{MONTHLY_ALLOWANCE_MAX})
        </label>
        <input
          id={`${ids}-value`}
          type="number"
          inputMode="numeric"
          min={MONTHLY_ALLOWANCE_MIN}
          max={MONTHLY_ALLOWANCE_MAX}
          step={1}
          value={draft}
          onChange={(e) => {
            setDraft(e.target.value)
            setDone(null)
          }}
          aria-invalid={state.kind === 'invalid' || problem?.field === 'monthlyAllowance'}
          className={`w-40 rounded-xl border bg-canvas px-3 py-2.5 text-ink focus-visible:outline-2 focus-visible:outline-accent ${
            pendingChange ? 'border-gold' : 'border-line'
          } aria-[invalid=true]:border-danger`}
        />
        <p role="status" className="min-h-5 text-[13px] text-gold">
          {state.kind === 'changed' ? `Unsaved change: ${state.from} → ${state.to}.` : state.kind === 'invalid' ? state.text : ''}
        </p>
        {done && <p className="text-[13px] text-accent-text">{done}</p>}
        {problem && <Notice message={problem} onDismiss={() => setProblem(null)} />}
        <div className="flex gap-2">
          <button
            type="submit"
            disabled={state.kind !== 'changed' || sending}
            className="min-h-11 rounded-full bg-accent px-5 py-2.5 font-semibold text-on-accent hover:bg-accent-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-60"
          >
            {sending ? 'Saving…' : 'Save allowance'}
          </button>
          <button
            type="button"
            onClick={discard}
            disabled={!pendingChange || sending}
            className="rounded-full border border-line px-5 py-2.5 text-ink-soft hover:border-accent-line focus-visible:outline-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-60"
          >
            Discard
          </button>
        </div>
      </form>
    </section>
  )
}
