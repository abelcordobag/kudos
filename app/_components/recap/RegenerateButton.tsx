'use client'

import { useState } from 'react'
import { regenerateRecap } from '@/app/actions/recap'
import { regenerateMessageFor } from './recap'

/** Asks the server for a new summary, then reloads the page so it shows what the server stored. Shown only when the use-case says the caller may. */
export function RegenerateButton({ month }: { month: string }) {
  const [sending, setSending] = useState(false)
  const [problem, setProblem] = useState<string | null>(null)
  const [done, setDone] = useState<string | null>(null)

  const regenerate = async () => {
    setSending(true)
    setProblem(null)
    setDone(null)
    const result = await regenerateRecap({ month })
    setSending(false)
    if (result.ok) {
      setDone('A new summary was written.')
      window.location.reload()
    } else {
      setProblem(regenerateMessageFor(result.error).text)
    }
  }

  return (
    <div className="flex flex-col items-start gap-2">
      <button
        type="button"
        onClick={regenerate}
        disabled={sending}
        className="rounded-full border border-accent-line px-4 py-2 text-sm font-semibold text-accent-text hover:bg-accent-soft focus-visible:outline-2 focus-visible:outline-accent disabled:opacity-60"
      >
        {sending ? 'Writing…' : 'Regenerate'}
      </button>
      <p role="status" className="text-[13px] text-muted">
        {done}
      </p>
      {problem && (
        <p role="alert" className="text-[13px] text-danger">
          {problem}
        </p>
      )}
    </div>
  )
}
