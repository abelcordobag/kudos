'use client'

import { useActionState } from 'react'
import { logIn } from '../actions/session'
import { Avatar } from '../_components/Avatar'

type Person = { id: string; name: string; avatarUrl: string | null }

export function LoginForm({ people }: { people: readonly Person[] }) {
  const [state, action, pending] = useActionState(logIn, null)

  return (
    <form action={action} className="space-y-3">
      {state && !state.ok && (
        <p role="alert" className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950 dark:text-red-200">
          {state.error.message}
        </p>
      )}
      <ul className="grid gap-2 sm:grid-cols-2">
        {people.map((person) => (
          <li key={person.id}>
            <button
              type="submit"
              name="userId"
              value={person.id}
              disabled={pending}
              className="flex w-full items-center gap-3 rounded-xl border border-slate-200 bg-white p-3 text-left hover:border-indigo-400 hover:bg-indigo-50 focus-visible:outline-2 focus-visible:outline-indigo-500 disabled:opacity-60 dark:border-slate-800 dark:bg-slate-900 dark:hover:border-indigo-500 dark:hover:bg-slate-800"
            >
              <Avatar name={person.name} url={person.avatarUrl} />
              <span className="font-medium">{person.name}</span>
            </button>
          </li>
        ))}
      </ul>
    </form>
  )
}
