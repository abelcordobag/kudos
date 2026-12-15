'use client'

import { type Reaction, REACTION_EMOJI, REACTIONS } from '@/lib/core/kudos/domain/kudo'

const LABELS: Readonly<Record<Reaction, string>> = { clap: 'Clap', heart: 'Love', rocket: 'Rocket' }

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
        return (
          <button
            key={reaction}
            type="button"
            aria-pressed={active}
            aria-label={`${LABELS[reaction]} (${counts[reaction]})`}
            disabled={pending}
            onClick={() => onToggle(reaction)}
            className={`inline-flex min-h-9 items-center gap-1.5 rounded-full border px-3 text-sm transition disabled:opacity-60 ${
              active
                ? 'border-indigo-400 bg-indigo-50 text-indigo-800 dark:border-indigo-500 dark:bg-indigo-950 dark:text-indigo-200'
                : 'border-slate-200 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800'
            }`}
          >
            <span aria-hidden>{REACTION_EMOJI[reaction]}</span>
            <span className="tabular-nums">{counts[reaction]}</span>
          </button>
        )
      })}
    </div>
  )
}
