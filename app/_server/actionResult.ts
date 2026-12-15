import type { z } from 'zod'

/** What a server action returns to the UI: data, or an error tag the UI can switch on. */
export type ActionResult<T> =
  | { readonly ok: true; readonly data: T }
  | { readonly ok: false; readonly error: { readonly tag: string; readonly message: string; readonly field?: string } }

export const success = <T>(data: T): ActionResult<T> => ({ ok: true, data })

export const invalid = (message: string, field?: string): ActionResult<never> => ({
  ok: false,
  error: { tag: 'Validation', message, ...(field !== undefined && { field }) },
})

export const fromZod = (error: z.ZodError): ActionResult<never> => {
  const issue = error.issues[0]
  if (!issue) return invalid('Invalid input')
  // A key the action does not accept (e.g. a senderId) is named as the field.
  const field = issue.code === 'unrecognized_keys' ? issue.keys[0] : issue.path[0]
  return invalid(issue.message, typeof field === 'string' ? field : undefined)
}

const GENERIC_FAILURE = 'Something went wrong. Please try again.'

/**
 * Maps a domain error to the UI by its _tag. Domain messages are written by us
 * and safe to show; an Infrastructure error never shows its message or cause.
 */
export const failure = (error: { readonly _tag: string; readonly message: string; readonly field?: string }): ActionResult<never> => {
  if (error._tag === 'Infrastructure') return { ok: false, error: { tag: 'Infrastructure', message: GENERIC_FAILURE } }
  return {
    ok: false,
    error: { tag: error._tag, message: error.message, ...(error.field !== undefined && { field: error.field }) },
  }
}
