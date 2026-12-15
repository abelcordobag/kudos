'use client'

import { useActionState, useEffect, useRef, useState } from 'react'
import type { PlayerDto } from '@/app/_server/welcome'
import { logIn } from '../actions/session'
import { Avatar } from '../_components/Avatar'

/** The role as people read it. The "HR admin" tag is the UserPolicy's canAdminister flag, never the role itself. */
export const roleLabel = (player: PlayerDto) => (player.canAdminister ? 'HR admin' : 'Member')

/** What a screen reader announces for a card: "<name>, <role>". */
export const playerAccessibleName = (player: PlayerDto) => `${player.name}, ${roleLabel(player)}`

/**
 * Player select: pick a card, then Start signs in as that person through the
 * logIn action (the demo login: no password). The cards are native radio
 * inputs inside the form, so a pick made before hydration (or with no
 * JavaScript at all) is still sent with Start.
 */
export function PlayerSelect({ players }: { players: readonly PlayerDto[] }) {
  const [state, action, pending] = useActionState(logIn, null)
  const [pickedId, setPickedId] = useState<string | null>(null)
  const form = useRef<HTMLFormElement>(null)
  const picked = players.find((p) => p.id === pickedId) ?? null

  // A card checked before hydration: pick it up so the bar and Start name it.
  useEffect(() => {
    const checked = form.current?.querySelector<HTMLInputElement>('input[name="userId"]:checked')
    if (checked) setPickedId(checked.value)
  }, [])

  return (
    <form ref={form} action={action} className="flex flex-col gap-7">
      {state && !state.ok && (
        <p role="alert" className="rounded-xl bg-danger-soft px-3 py-2 text-sm text-danger">
          {state.error.message}
        </p>
      )}
      <fieldset>
        <legend className="sr-only">Players</legend>
        <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,260px),1fr))] gap-4">
          {players.map((player) => (
            <li key={player.id}>
              <label className="flex w-full cursor-pointer items-center gap-3 rounded-[18px] border-2 border-line bg-surface p-[18px] text-left transition hover:-translate-y-[3px] has-[:checked]:border-accent has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-accent">
                <input
                  type="radio"
                  name="userId"
                  value={player.id}
                  required
                  aria-label={playerAccessibleName(player)}
                  onChange={() => setPickedId(player.id)}
                  className="sr-only"
                />
                <Avatar id={player.id} name={player.name} size={52} />
                <span className="min-w-0 flex-1" aria-hidden>
                  <span className="block truncate text-[17px] font-semibold">{player.name}</span>
                  <span className={`pixel block text-[11px] uppercase ${player.canAdminister ? 'text-accent-text' : 'text-muted'}`}>{roleLabel(player)}</span>
                </span>
              </label>
            </li>
          ))}
        </ul>
      </fieldset>
      <div className="sticky bottom-4 flex flex-wrap items-center justify-between gap-3 rounded-[18px] border border-accent-line bg-raised px-[18px] py-3.5">
        <span className="text-[15px]" aria-live="polite">
          {picked ? (
            <>
              Playing as <b className="text-accent-text">{picked.name}</b> · {roleLabel(picked)}
            </>
          ) : (
            'Pick a player to start.'
          )}
        </span>
        <button
          type="submit"
          disabled={pending}
          className="min-h-12 rounded-full bg-accent px-[22px] py-3 font-semibold text-on-accent hover:bg-accent-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-60"
        >
          {pending ? 'Starting…' : picked ? `Start as ${picked.name.split(/\s+/)[0]}` : 'Start'}
        </button>
      </div>
    </form>
  )
}
