'use server'

import { redirect } from 'next/navigation'
import { makeContainer } from '@/lib/infra/composition/container'
import type { ActionResult } from '../_server/actionResult'
import { handleLogIn, handleLogOut } from '../_server/session'

/** Login form action: on success, go to the Wall; otherwise return the error for the form. */
export async function logIn(_previous: ActionResult<null> | null, form: FormData): Promise<ActionResult<null>> {
  const result = await handleLogIn(makeContainer().logIn, { userId: form.get('userId') })
  if (result.ok) redirect('/')
  return result
}

/** POST only (a form action): never a link, so a GET can't sign anyone out. */
export async function logOut(): Promise<void> {
  await handleLogOut(makeContainer().logOut)
  redirect('/login')
}
