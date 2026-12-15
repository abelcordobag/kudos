'use client'

import { useEffect, useId, useRef, useState } from 'react'
import { giveKudo } from '@/app/actions/kudos'
import type { RemainingAllowanceDto } from '@/app/_server/allowance'
import type { KudoRecipientDto } from '@/app/_server/kudos'
import {
  KUDO_CATEGORIES,
  KUDO_CATEGORY_LABELS,
  KUDO_MESSAGE_MAX_LENGTH,
  KUDO_POINTS_MAX,
  KUDO_POINTS_MIN,
} from '@/lib/core/kudos/domain/kudo'
import { characterCount, checkKudoForm, type KudoFormErrors, type KudoFormValues } from './kudoForm'
import { formatResetDate } from './format'
import { messageFor, type UiMessage } from './messages'

// Quick picks inside the domain range; any whole number in it can be typed.
const PRESETS = [KUDO_POINTS_MIN, 10, 20, KUDO_POINTS_MAX]
const EMPTY: KudoFormValues = { receiverId: '', points: 10, category: '', message: '' }

const field = 'w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-base dark:border-slate-700 dark:bg-slate-950'
const errorText = 'mt-1 text-sm text-red-600 dark:text-red-400'

export function GiveKudoDialog({
  open,
  onClose,
  onGiven,
  recipients,
  allowance,
  timeZone,
}: {
  open: boolean
  onClose: () => void
  onGiven: () => Promise<void>
  recipients: readonly KudoRecipientDto[]
  allowance: RemainingAllowanceDto | null
  timeZone: string
}) {
  const dialog = useRef<HTMLDialogElement>(null)
  const ids = useId()
  const [values, setValues] = useState<KudoFormValues>(EMPTY)
  const [errors, setErrors] = useState<KudoFormErrors>({})
  const [problem, setProblem] = useState<UiMessage | null>(null)
  const [sending, setSending] = useState(false)

  useEffect(() => {
    const element = dialog.current
    if (!element) return
    if (open && !element.open) element.showModal()
    if (!open && element.open) element.close()
  }, [open])

  // Closing keeps the draft (an accidental Escape loses nothing) but drops the
  // messages: an old server answer must not greet the next attempt.
  const close = () => {
    setErrors({})
    setProblem(null)
    onClose()
  }

  const set = <K extends keyof KudoFormValues>(key: K, value: KudoFormValues[K]) => {
    setValues((v) => ({ ...v, [key]: value }))
    setErrors((e) => ({ ...e, [key]: undefined }))
    setProblem(null)
  }

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    const early = checkKudoForm(values)
    setErrors(early)
    if (Object.keys(early).length > 0) return

    setSending(true)
    const result = await giveKudo(values)
    if (result.ok) {
      await onGiven()
      setValues(EMPTY)
      setProblem(null)
      setSending(false)
      return
    }
    const message = messageFor(result.error)
    setSending(false)
    if (message.field && message.field in EMPTY && result.error.tag === 'Validation') {
      setErrors({ [message.field]: message.text })
    } else {
      setProblem(message)
    }
  }

  const count = characterCount(values.message)
  const fieldError = (name: keyof KudoFormValues) =>
    errors[name] ? (
      <p id={`${ids}-${name}-error`} className={errorText}>
        {errors[name]}
      </p>
    ) : null
  const describedBy = (name: keyof KudoFormValues) => (errors[name] ? `${ids}-${name}-error` : undefined)

  return (
    <dialog
      ref={dialog}
      onClose={close}
      aria-labelledby={`${ids}-title`}
      className="m-auto w-[min(32rem,calc(100vw-1.5rem))] rounded-2xl bg-white p-0 text-slate-900 shadow-xl backdrop:bg-slate-950/60 dark:bg-slate-900 dark:text-slate-100"
    >
      <form onSubmit={submit} noValidate className="space-y-4 p-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 id={`${ids}-title`} className="text-xl font-semibold">
              Give kudos
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400" data-testid="dialog-allowance">
              {allowance
                ? `You have ${allowance.remaining} of ${allowance.monthlyAllowance} points left this month (resets ${formatResetDate(allowance.resetsAt, timeZone)}).`
                : 'Your remaining allowance could not be loaded.'}
            </p>
          </div>
          <button type="button" onClick={close} aria-label="Close" className="rounded-full p-1.5 text-xl leading-none hover:bg-slate-100 dark:hover:bg-slate-800">
            <span aria-hidden>×</span>
          </button>
        </div>

        {problem && (
          <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950 dark:text-red-200">
            {problem.text}{' '}
            {problem.signIn && (
              <a href="/login" className="font-medium underline">
                Sign in again
              </a>
            )}
          </p>
        )}

        <div>
          <label htmlFor={`${ids}-receiver`} className="mb-1 block text-sm font-medium">
            To
          </label>
          <select
            id={`${ids}-receiver`}
            value={values.receiverId}
            onChange={(e) => set('receiverId', e.target.value)}
            aria-invalid={Boolean(errors.receiverId)}
            aria-describedby={describedBy('receiverId')}
            className={field}
          >
            <option value="">Choose a teammate…</option>
            {recipients.map((person) => (
              <option key={person.id} value={person.id}>
                {person.name}
              </option>
            ))}
          </select>
          {fieldError('receiverId')}
        </div>

        <fieldset>
          <legend className="mb-1 text-sm font-medium">Points</legend>
          <div className="flex flex-wrap items-center gap-2">
            {PRESETS.map((points) => (
              <button
                key={points}
                type="button"
                aria-pressed={values.points === points}
                onClick={() => set('points', points)}
                className={`min-w-12 rounded-full border px-3 py-1.5 text-sm ${
                  values.points === points
                    ? 'border-indigo-600 bg-indigo-600 text-white'
                    : 'border-slate-300 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800'
                }`}
              >
                {points}
              </button>
            ))}
            <label className="sr-only" htmlFor={`${ids}-points`}>
              Points ({KUDO_POINTS_MIN}–{KUDO_POINTS_MAX})
            </label>
            <input
              id={`${ids}-points`}
              type="number"
              inputMode="numeric"
              min={KUDO_POINTS_MIN}
              max={KUDO_POINTS_MAX}
              value={Number.isNaN(values.points) ? '' : values.points}
              onChange={(e) => set('points', e.target.valueAsNumber)}
              aria-invalid={Boolean(errors.points)}
              aria-describedby={describedBy('points')}
              className={`${field} w-24`}
            />
          </div>
          {fieldError('points')}
        </fieldset>

        <fieldset>
          <legend className="mb-1 text-sm font-medium">Category</legend>
          <div className="flex flex-wrap gap-2">
            {KUDO_CATEGORIES.map((category) => (
              <label
                key={category}
                className={`cursor-pointer rounded-full border px-3 py-1.5 text-sm has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-indigo-500 ${
                  values.category === category
                    ? 'border-indigo-600 bg-indigo-600 text-white'
                    : 'border-slate-300 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800'
                }`}
              >
                <input
                  type="radio"
                  name="category"
                  value={category}
                  checked={values.category === category}
                  onChange={() => set('category', category)}
                  className="sr-only"
                />
                {KUDO_CATEGORY_LABELS[category]}
              </label>
            ))}
          </div>
          {fieldError('category')}
        </fieldset>

        <div>
          <label htmlFor={`${ids}-message`} className="mb-1 block text-sm font-medium">
            Message
          </label>
          <textarea
            id={`${ids}-message`}
            rows={4}
            value={values.message}
            onChange={(e) => set('message', e.target.value)}
            aria-invalid={Boolean(errors.message)}
            aria-describedby={`${ids}-count ${describedBy('message') ?? ''}`.trim()}
            placeholder="What did they do?"
            className={field}
          />
          <p
            id={`${ids}-count`}
            className={`mt-1 text-right text-xs tabular-nums ${count > KUDO_MESSAGE_MAX_LENGTH ? 'text-red-600 dark:text-red-400' : 'text-slate-500'}`}
          >
            {count}/{KUDO_MESSAGE_MAX_LENGTH}
          </p>
          {fieldError('message')}
        </div>

        <div className="flex justify-end gap-2">
          <button type="button" onClick={close} className="rounded-full px-4 py-2 text-sm hover:bg-slate-100 dark:hover:bg-slate-800">
            Cancel
          </button>
          <button
            type="submit"
            disabled={sending}
            className="rounded-full bg-indigo-600 px-5 py-2 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-60"
          >
            {sending ? 'Sending…' : 'Send kudos'}
          </button>
        </div>
      </form>
    </dialog>
  )
}
