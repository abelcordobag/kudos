'use client'

import type { ComponentType } from 'react'
import { type Reaction, REACTIONS } from '@/lib/core/kudos/domain/kudo'
import { ClapIcon, LoveIcon, RocketIcon } from '../icons'

export const REACTION_LABELS: Readonly<Record<Reaction, string>> = { clap: 'Clap', heart: 'Love', rocket: 'Rocket' }
const ICONS: Readonly<Record<Reaction, ComponentType<{ size?: number }>>> = { clap: ClapIcon, heart: LoveIcon, rocket: RocketIcon }

export const reactionPill = (active: boolean) =>
  `inline-flex min-h-[34px] items-center gap-1.5 rounded-full border px-3 text-[13px] ${
    active ? 'border-accent bg-accent-soft text-accent-text' : 'border-line text-ink-soft'
  }`

/** Clap, love and rocket as stroke icons; each button is named "Clap (4)" and pressed when it is yours. */
export function ReactionBar({
  counts,
  mine,
  pending,
  onToggle,
}: {
  counts: Readonly<Record<Reaction, number>>
  mine: readonly Reaction[]
  pending: boolean
  onToggle: (reaction: Reaction) => void
}) {
  return (
    <div className="mt-3 flex flex-wrap gap-2" role="group" aria-label="Reactions">
      {REACTIONS.map((reaction) => {
        const active = mine.includes(reaction)
        const Icon = ICONS[reaction]
        return (
          <button
            key={reaction}
            type="button"
            aria-pressed={active}
            aria-label={`${REACTION_LABELS[reaction]} (${counts[reaction]})`}
            disabled={pending}
            onClick={() => onToggle(reaction)}
            className={`${reactionPill(active)} cursor-pointer transition hover:border-accent-line focus-visible:outline-2 focus-visible:outline-accent disabled:opacity-60`}
          >
            <Icon size={15} />
            <span className="tabular-nums">{counts[reaction]}</span>
          </button>
        )
      })}
    </div>
  )
}
