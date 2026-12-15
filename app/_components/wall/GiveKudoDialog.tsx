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
import { CloseIcon } from '../icons'
import { characterCount, checkKudoForm, kudoPreview, type KudoFormErrors, type KudoFormValues } from './kudoForm'
import { formatResetDate } from './format'
import { messageFor, type UiMessage } from './messages'

// Quick picks inside the domain range; any whole number in it can be typed.
const PRESETS = [KUDO_POINTS_MIN, 10, 20, KUDO_POINTS_MAX]
const EMPTY: KudoFormValues = { receiverId: '', points: 10, category: '', message: '' }

const field =
  'rounded-xl border border-line bg-canvas px-3 py-2.5 text-base text-ink focus-visible:border-accent focus-visible:outline-2 focus-visible:outline-accent aria-[invalid=true]:border-danger'
const errorText = 'mt-1 text-sm text-danger'
const label = 'mb-1.5 block text-sm font-semibold'
const pill = (active: boolean) =>
  `rounded-full border text-sm ${active ? 'border-accent bg-accent font-semibold text-on-accent' : 'border-line text-ink-soft hover:border-accent-line hover:text-ink'}`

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
  const preview = kudoPreview(values, recipients, allowance ? allowance.remaining : null)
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
      className="glow m-auto w-[min(34rem,calc(100vw-1.5rem))] rounded-[22px] border border-accent-line bg-surface p-0 text-ink backdrop:bg-backdrop"
    >
      <form onSubmit={submit} noValidate className="flex flex-col gap-[18px] p-5 sm:p-6">
        <div className="flex items-start justify-between gap-3">
          <div>
            <span className="pixel text-xs text-accent-text">NEW KUDO</span>
            <h2 id={`${ids}-title`} className="mt-1 font-display text-[22px]">
              Give kudos
            </h2>
            <p className="mt-1.5 text-sm text-muted" data-testid="dialog-allowance">
              {allowance ? (
                <>
                  You have{' '}
                  <b className="text-ink">
                    {allowance.remaining} of {allowance.monthlyAllowance}
                  </b>{' '}
                  points left this month (resets {formatResetDate(allowance.resetsAt, timeZone)}).
                </>
              ) : (
                'Your remaining allowance could not be loaded.'
              )}
            </p>
          </div>
          <button
            type="button"
            onClick={close}
            aria-label="Close"
            className="grid size-9 shrink-0 place-items-center rounded-full border border-line text-ink-soft hover:text-ink focus-visible:outline-2 focus-visible:outline-accent"
          >
            <CloseIcon size={14} />
          </button>
        </div>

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

        <div>
          <label htmlFor={`${ids}-receiver`} className={label}>
            To
          </label>
          <select
            id={`${ids}-receiver`}
            value={values.receiverId}
            onChange={(e) => set('receiverId', e.target.value)}
            aria-invalid={Boolean(errors.receiverId)}
            aria-describedby={describedBy('receiverId')}
            className={`${field} w-full`}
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
          <legend className={label}>Points</legend>
          <div className="flex flex-wrap items-center gap-2">
            {PRESETS.map((points) => (
              <button
                key={points}
                type="button"
                aria-pressed={values.points === points}
                onClick={() => set('points', points)}
                className={`pixel min-h-10 min-w-[52px] px-3 ${pill(values.points === points)} focus-visible:outline-2 focus-visible:outline-accent`}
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
              className={`${field} w-24 py-2`}
            />
          </div>
          {fieldError('points')}
        </fieldset>

        <fieldset>
          <legend className={label}>Category</legend>
          <div className="flex flex-wrap gap-2">
            {KUDO_CATEGORIES.map((category) => (
              <label
                key={category}
                className={`cursor-pointer px-3.5 py-[7px] has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-accent ${pill(values.category === category)}`}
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
          <label htmlFor={`${ids}-message`} className={label}>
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
            className={`${field} w-full`}
          />
          <p
            id={`${ids}-count`}
            className={`mt-1 text-right text-xs tabular-nums ${count > KUDO_MESSAGE_MAX_LENGTH ? 'text-danger' : 'text-muted'}`}
          >
            {count}/{KUDO_MESSAGE_MAX_LENGTH}
          </p>
          {fieldError('message')}
        </div>

        {preview && (
          <p
            className="flex flex-wrap items-center gap-x-3 gap-y-1 rounded-[14px] border border-accent-line bg-accent-soft px-3.5 py-3"
            data-testid="kudo-preview"
            aria-live="polite"
          >
            <span className="pixel text-xl text-xp">+{preview.points} XP</span>
            <span className="text-sm text-ink-soft">
              for {preview.firstName ?? 'your teammate'}
              {preview.keeps !== null &&
                (preview.overAllowance ? (
                  <>
                    {' '}
                    · more than the <b className="text-ink">{allowance?.remaining}</b> points you have left
                  </>
                ) : (
                  <>
                    {' '}
                    · you keep <b className="text-ink">{preview.keeps}</b> points to give
                  </>
                ))}
            </span>
          </p>
        )}

        <div className="flex justify-end gap-2.5">
          <button type="button" onClick={close} className="rounded-full px-[18px] py-3 text-ink-soft hover:text-ink focus-visible:outline-2 focus-visible:outline-accent">
            Cancel
          </button>
          <button
            type="submit"
            disabled={sending}
            className="min-h-[46px] rounded-full bg-accent px-6 py-3 font-semibold text-on-accent hover:bg-accent-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-60"
          >
            {sending ? 'Sending…' : 'Send kudos'}
          </button>
        </div>
      </form>
    </dialog>
  )
}
