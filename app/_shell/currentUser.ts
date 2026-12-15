import { redirect } from 'next/navigation'
import { cache } from 'react'
import { makeContainer } from '@/lib/infra/composition/container'
import { type ShellState, toShellState } from '../_server/session'

/** "Who am I" once per request, shared by the layout and the page. */
export const currentUser = cache(async (): Promise<ShellState> => toShellState(await makeContainer().getCurrentUser.execute()))

/**
 * Every protected layout and page calls this: no session → the login page.
 * It is a convenience for navigation; the use-cases reject on their own.
 */
export async function requireSignedIn(): Promise<Exclude<ShellState, { kind: 'signedOut' }>> {
  const state = await currentUser()
  if (state.kind === 'signedOut') redirect('/login')
  return state
}
