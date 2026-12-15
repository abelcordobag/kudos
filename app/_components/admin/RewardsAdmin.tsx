'use client'

import { useEffect, useId, useRef, useState } from 'react'
import { createReward, deactivateReward, deleteReward, listAllRewards, updateReward } from '@/app/actions/rewards'
import type { ManagedRewardDto } from '@/app/_server/rewards'
import { REWARD_DESCRIPTION_MAX_LENGTH, REWARD_NAME_MAX_LENGTH, REWARD_TYPES, type RewardType } from '@/lib/core/rewards/domain/reward'
import type { UiMessage } from '../wall/messages'
import { adminMessageFor, EMPTY_REWARD_FORM, type RewardForm, rewardFormOf, rewardInputOf, stockLabel, typeLabel, withActive } from './admin'
import { Notice } from './Notice'

const field =
  'w-full rounded-xl border border-line bg-canvas px-3 py-2.5 text-sm text-ink focus-visible:border-accent focus-visible:outline-2 focus-visible:outline-accent aria-[invalid=true]:border-danger'
const labelClass = 'mb-1.5 block text-sm font-semibold'
const chip = (active: boolean) =>
  `inline-block rounded-full border px-2.5 py-[3px] text-[13px] ${active ? 'border-accent-line bg-accent-soft text-accent-text' : 'border-line bg-sunken text-muted'}`
// The table's scroll box is `relative` so the sr-only header text stays inside it; otherwise it widens the page at 375 px.
const linkButton = 'rounded text-sm font-medium text-accent-text hover:text-accent-hover focus-visible:outline-2 focus-visible:outline-accent'

type Editing = { readonly mode: 'create' } | { readonly mode: 'edit'; readonly reward: ManagedRewardDto }

/**
 * The catalog as an admin manages it. Every change is a server action; the
 * table is fetched again after each one. Deleting is a soft delete.
 */
export function RewardsAdmin({ initialRewards }: { initialRewards: readonly ManagedRewardDto[] | null }) {
  const [rewards, setRewards] = useState(initialRewards)
  const [editing, setEditing] = useState<Editing | null>(null)
  const [form, setForm] = useState<RewardForm>(EMPTY_REWARD_FORM)
  const [problem, setProblem] = useState<UiMessage | null>(null)
  const [done, setDone] = useState<string | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [sending, setSending] = useState(false)
  const formTitle = useRef<HTMLHeadingElement>(null)
  const ids = useId()

  useEffect(() => {
    if (editing === null) return
    formTitle.current?.focus()
    formTitle.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  }, [editing])

  const reload = async () => {
    const fresh = await listAllRewards()
    if (fresh.ok) setRewards(fresh.data)
  }

  const open = (next: Editing) => {
    setEditing(next)
    setForm(next.mode === 'edit' ? rewardFormOf(next.reward) : EMPTY_REWARD_FORM)
    setProblem(null)
    setDone(null)
    setConfirmDelete(false)
  }

  const close = () => {
    setEditing(null)
    setProblem(null)
    setConfirmDelete(false)
  }

  /** Runs one action, refreshes the table, then shows the answer. */
  const run = async (action: () => Promise<{ ok: true } | { ok: false; error: { tag: string; message: string; field?: string } }>, success: string) => {
    setSending(true)
    const result = await action()
    await reload()
    if (result.ok) {
      setDone(success)
      setProblem(null)
      setEditing(null)
      setConfirmDelete(false)
    } else {
      setProblem(adminMessageFor(result.error))
      if (result.error.tag !== 'Validation') setEditing(null)
    }
    setSending(false)
  }

  const save = () => {
    if (!editing) return
    const input = rewardInputOf(form)
    return editing.mode === 'create'
      ? run(() => createReward(input), `Added ${form.name.trim()} to the catalog.`)
      : run(() => updateReward({ rewardId: editing.reward.id, ...input }), `Saved ${form.name.trim()}.`)
  }

  const setShown = (reward: ManagedRewardDto, shown: boolean) =>
    shown
      ? run(() => updateReward({ rewardId: reward.id, ...withActive(reward, true) }), `${reward.name} is back in the shop.`)
      : run(() => deactivateReward({ rewardId: reward.id }), `${reward.name} is hidden from the shop.`)

  const remove = (reward: ManagedRewardDto) =>
    run(() => deleteReward({ rewardId: reward.id }), `Deleted ${reward.name}. Past requests for it keep its name.`)

  const fieldError = (name: string) => (problem?.field === name ? problem.text : null)
  const inputProps = (name: string) => ({
    id: `${ids}-${name}`,
    'aria-invalid': problem?.field === name,
    'aria-describedby': problem?.field === name ? `${ids}-${name}-error` : undefined,
  })
  const errorFor = (name: string) => {
    const text = fieldError(name)
    return text ? (
      <p id={`${ids}-${name}-error`} className="mt-1 text-sm text-danger">
        {text}
      </p>
    ) : null
  }
  const set = <K extends keyof RewardForm>(key: K, value: RewardForm[K]) => setForm((current) => ({ ...current, [key]: value }))

  return (
    <section id="catalog" aria-labelledby="catalog-title" className="flex scroll-mt-6 flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="catalog-title" className="font-display text-lg">
          Rewards catalog
        </h2>
        <button
          type="button"
          onClick={() => open({ mode: 'create' })}
          className="rounded-full border border-accent px-4 py-2 text-sm font-semibold text-accent-text hover:bg-accent-soft focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent"
        >
          Add reward
        </button>
      </div>
      <p className="text-[13px] text-muted">New rewards are labelled “Example – values set by the company”. Hidden rewards stay here but leave the shop.</p>
      {done && (
        <p role="status" className="rounded-xl border border-accent-line bg-accent-soft px-3.5 py-2.5 text-sm text-ink">
          {done}
        </p>
      )}
      {problem && !problem.field && <Notice message={problem} onDismiss={() => setProblem(null)} />}

      {editing && (
        <form
          aria-labelledby={`${ids}-form-title`}
          onSubmit={(e) => {
            e.preventDefault()
            void save()
          }}
          className="glow flex flex-col gap-4 rounded-[20px] border border-accent-line bg-surface p-5"
        >
          <h3 id={`${ids}-form-title`} ref={formTitle} tabIndex={-1} className="font-display text-base outline-none">
            {editing.mode === 'create' ? 'New reward' : `Edit ${editing.reward.name}`}
          </h3>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label htmlFor={`${ids}-name`} className={labelClass}>
                Name
              </label>
              <input {...inputProps('name')} value={form.name} maxLength={REWARD_NAME_MAX_LENGTH} onChange={(e) => set('name', e.target.value)} className={field} />
              {errorFor('name')}
            </div>
            <div>
              <label htmlFor={`${ids}-type`} className={labelClass}>
                Type
              </label>
              <select {...inputProps('type')} value={form.type} onChange={(e) => set('type', e.target.value as RewardType)} className={field}>
                {REWARD_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {typeLabel(type)}
                  </option>
                ))}
              </select>
              {errorFor('type')}
            </div>
            <div className="sm:col-span-2">
              <label htmlFor={`${ids}-description`} className={labelClass}>
                Description
              </label>
              <textarea
                {...inputProps('description')}
                rows={2}
                value={form.description}
                maxLength={REWARD_DESCRIPTION_MAX_LENGTH}
                onChange={(e) => set('description', e.target.value)}
                className={`${field} resize-y`}
              />
              {errorFor('description')}
            </div>
            <div>
              <label htmlFor={`${ids}-cost`} className={labelClass}>
                Cost (XP)
              </label>
              <input {...inputProps('cost')} type="number" inputMode="numeric" value={form.cost} onChange={(e) => set('cost', e.target.value)} className={field} />
              {errorFor('cost')}
            </div>
            <div>
              <label htmlFor={`${ids}-stock`} className={labelClass}>
                Stock <span className="font-normal text-muted">(empty for unlimited)</span>
              </label>
              <input {...inputProps('stock')} type="number" inputMode="numeric" value={form.stock} onChange={(e) => set('stock', e.target.value)} className={field} />
              {errorFor('stock')}
            </div>
          </div>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={form.active} onChange={(e) => set('active', e.target.checked)} className="size-4 accent-[var(--k-accent)]" />
            Shown in the shop
          </label>
          {problem?.field && !['name', 'type', 'description', 'cost', 'stock'].includes(problem.field) && (
            <p role="alert" className="text-sm text-danger">
              {problem.text}
            </p>
          )}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex gap-2">
              <button
                type="submit"
                disabled={sending}
                className="min-h-11 rounded-full bg-accent px-5 py-2 text-sm font-semibold text-on-accent hover:bg-accent-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-60"
              >
                {sending ? 'Saving…' : editing.mode === 'create' ? 'Add reward' : 'Save reward'}
              </button>
              <button
                type="button"
                onClick={close}
                disabled={sending}
                className="rounded-full border border-line px-5 py-2 text-sm text-ink-soft hover:border-accent-line focus-visible:outline-2 focus-visible:outline-accent disabled:opacity-60"
              >
                Cancel
              </button>
            </div>
            {editing.mode === 'edit' &&
              (confirmDelete ? (
                <div role="group" aria-label="Confirm delete" className="flex flex-wrap items-center gap-2 text-sm">
                  <span>Delete {editing.reward.name}? Past requests keep its name.</span>
                  <button
                    type="button"
                    onClick={() => remove(editing.reward)}
                    disabled={sending}
                    className="rounded-full bg-mark px-4 py-2 font-semibold text-on-accent focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:opacity-60"
                  >
                    Delete reward
                  </button>
                  <button type="button" onClick={() => setConfirmDelete(false)} className="rounded-full border border-line px-4 py-2 text-ink-soft">
                    Keep it
                  </button>
                </div>
              ) : (
                <button type="button" onClick={() => setConfirmDelete(true)} className="rounded-full border border-xp-line px-4 py-2 text-sm text-danger hover:bg-danger-soft">
                  Delete…
                </button>
              ))}
          </div>
        </form>
      )}

      {rewards === null ? (
        <p className="text-sm text-muted">The catalog could not be loaded. Please reload the page.</p>
      ) : (
        <div className="relative overflow-x-auto rounded-[20px] border border-line bg-surface" tabIndex={0} role="region" aria-label="Rewards catalog table">
          <table className="w-full min-w-[680px] border-collapse text-sm">
            <thead>
              <tr className="text-left text-muted">
                <th scope="col" className="px-[18px] py-3 font-medium">
                  Reward
                </th>
                <th scope="col" className="px-[18px] py-3 font-medium">
                  Type
                </th>
                <th scope="col" className="px-[18px] py-3 text-right font-medium">
                  Cost
                </th>
                <th scope="col" className="px-[18px] py-3 text-right font-medium">
                  Stock
                </th>
                <th scope="col" className="px-[18px] py-3 font-medium">
                  Status
                </th>
                <th scope="col" className="px-[18px] py-3">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {rewards.map((reward) => (
                <tr key={reward.id} className="border-t border-line-soft">
                  <td className="px-[18px] py-[11px]">
                    <span className="block font-semibold">{reward.name}</span>
                    {reward.label !== null && <span className="block text-xs text-muted">{reward.label}</span>}
                  </td>
                  <td className="px-[18px] py-[11px] text-ink-soft">{typeLabel(reward.type)}</td>
                  <td className="pixel px-[18px] py-[11px] text-right text-xp">{reward.cost}</td>
                  <td className="px-[18px] py-[11px] text-right text-ink-soft tabular-nums">{stockLabel(reward.stock)}</td>
                  <td className="px-[18px] py-[11px]">
                    <span className={chip(reward.active)}>{reward.active ? 'Active' : 'Hidden'}</span>
                  </td>
                  <td className="px-[18px] py-[11px] text-right whitespace-nowrap">
                    <span className="inline-flex gap-4">
                      <button type="button" onClick={() => setShown(reward, !reward.active)} disabled={sending} aria-label={`${reward.active ? 'Hide' : 'Show'} ${reward.name}`} className={linkButton}>
                        {reward.active ? 'Hide' : 'Show'}
                      </button>
                      <button type="button" onClick={() => open({ mode: 'edit', reward })} aria-label={`Edit ${reward.name}`} className={linkButton}>
                        Edit
                      </button>
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
