'use client'

import { useActionState, useState } from 'react'
import type { PlayerDto } from '@/app/_server/welcome'
import { logIn } from '../actions/session'
import { Avatar } from '../_components/Avatar'

const roleLabel = (player: PlayerDto) => (player.canAdminister ? 'HR admin' : 'member')

/**
 * Player select: pick a card, then Start signs in as that person through the
 * logIn action (the demo login: no password). The "HR admin" tag is the
 * UserPolicy's canAdminister flag, never the role itself.
 */
export function PlayerSelect({ players }: { players: readonly PlayerDto[] }) {
  const [state, action, pending] = useActionState(logIn, null)
  const [pickedId, setPickedId] = useState<string | null>(null)
  const picked = players.find((p) => p.id === pickedId) ?? null

  return (
    <form action={action} className="flex flex-col gap-7">
      {state && !state.ok && (
        <p role="alert" className="rounded-xl bg-danger-soft px-3 py-2 text-sm text-danger">
          {state.error.message}
        </p>
      )}
      <ul className="grid grid-cols-[repeat(auto-fill,minmax(min(100%,260px),1fr))] gap-4" aria-label="Players">
        {players.map((player) => {
          const selected = player.id === pickedId
          return (
            <li key={player.id}>
              <button
                type="button"
                aria-pressed={selected}
                onClick={() => setPickedId(player.id)}
                className={`flex w-full cursor-pointer items-center gap-3 rounded-[18px] border-2 bg-surface p-[18px] text-left transition hover:-translate-y-[3px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent ${
                  selected ? 'border-accent' : 'border-line'
                }`}
              >
                <Avatar id={player.id} name={player.name} size={52} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[17px] font-semibold">{player.name}</span>
                  <span className={`pixel block text-[11px] ${player.canAdminister ? 'text-accent-text' : 'text-muted'}`}>{roleLabel(player).toUpperCase()}</span>
                </span>
              </button>
            </li>
          )
        })}
      </ul>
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
        <input type="hidden" name="userId" value={picked?.id ?? ''} />
        <button
          type="submit"
          disabled={!picked || pending}
          className="min-h-12 rounded-full bg-accent px-[22px] py-3 font-semibold text-on-accent hover:bg-accent-hover focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent disabled:cursor-not-allowed disabled:opacity-60"
        >
          {pending ? 'Starting…' : picked ? `Start as ${picked.name.split(/\s+/)[0]}` : 'Start'}
        </button>
      </div>
    </form>
  )
}
