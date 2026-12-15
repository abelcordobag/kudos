// Entry-adapter handlers for the demo session and the app shell: parse, brand
// ids, execute, map _tag. No rules here: the use-cases decide.
import { z } from 'zod'
import type { InfrastructureError, UnauthorizedError } from '@/lib/core/shared/errors'
import { UserId } from '@/lib/core/shared/ids'
import type { Result } from '@/lib/core/shared/result'
import type { CanAccessAdmin } from '@/lib/core/user/use-cases/CanAccessAdmin'
import type { CurrentUser } from '@/lib/core/user/use-cases/GetCurrentUser'
import type { LogIn } from '@/lib/core/user/use-cases/LogIn'
import type { LogOut } from '@/lib/core/user/use-cases/LogOut'
import { type ActionResult, failure, fromZod, invalid, success } from './actionResult'

type Runs<U extends { execute: (...args: never[]) => unknown }> = Pick<U, 'execute'>

const logInInput = z.strictObject({ userId: z.string({ error: 'Choose who you are' }) })

export async function handleLogIn(useCase: Runs<LogIn>, input: unknown): Promise<ActionResult<null>> {
  const parsed = logInInput.safeParse(input)
  if (!parsed.success) return fromZod(parsed.error)
  const userId = UserId(parsed.data.userId)
  if (!userId.ok) return invalid('Choose who you are', 'userId')

  const result = await useCase.execute({ userId: userId.value })
  if (result.ok) return success(null)
  // Same answer for unknown and deleted users: the picker only lists active ones.
  return result.error._tag === 'NotFound' ? invalid('That person cannot sign in', 'userId') : failure(result.error)
}

export async function handleLogOut(useCase: Runs<LogOut>): Promise<ActionResult<null>> {
  const result = await useCase.execute()
  return result.ok ? success(null) : failure(result.error)
}

export type ShellUser = { readonly id: string; readonly name: string; readonly avatarUrl: string | null; readonly canAccessAdmin: boolean }

/** What the shell does with "who am I": render, send to the login, or show a generic failure. */
export type ShellState = { readonly kind: 'signedIn'; readonly user: ShellUser } | { readonly kind: 'signedOut' } | { readonly kind: 'failed' }

export const toShellState = (result: Result<CurrentUser, UnauthorizedError | InfrastructureError>): ShellState => {
  if (result.ok) {
    const { id, name, avatarUrl, canAccessAdmin } = result.value
    return { kind: 'signedIn', user: { id, name, avatarUrl, canAccessAdmin } }
  }
  return result.error._tag === 'Unauthorized' ? { kind: 'signedOut' } : { kind: 'failed' }
}

export type AdminAccess = 'allowed' | 'notAuthorized' | 'failed'

export async function handleAdminAccess(useCase: Runs<CanAccessAdmin>): Promise<AdminAccess> {
  const result = await useCase.execute()
  if (result.ok) return 'allowed'
  return result.error._tag === 'Unauthorized' ? 'notAuthorized' : 'failed'
}

