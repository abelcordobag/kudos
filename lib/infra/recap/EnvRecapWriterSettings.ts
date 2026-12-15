/** Default model: small and cheap, enough for a few paragraphs (spend guard for the public demo). */
export const DEFAULT_RECAP_MODEL = 'claude-haiku-5-5'

/**
 * Which recap writer to build, from the environment. The only place that reads
 * LLM_PROVIDER, LLM_API_KEY and LLM_MODEL.
 * - anthropic + a key → the Vercel AI SDK with Anthropic.
 * - fake → a local template writer with no network (verification and demos without a key).
 * - anything else, or no key → no writer.
 */
export type RecapWriterSettings =
  | { readonly kind: 'anthropic'; readonly apiKey: string; readonly model: string }
  | { readonly kind: 'fake' }
  | { readonly kind: 'none'; readonly reason: string | null }

export const readRecapWriterSettings = (env: Readonly<Record<string, string | undefined>> = process.env): RecapWriterSettings => {
  const provider = env.LLM_PROVIDER?.trim().toLowerCase() ?? ''
  const apiKey = env.LLM_API_KEY?.trim() ?? ''
  if (provider === '') return { kind: 'none', reason: null }
  if (provider === 'fake') return { kind: 'fake' }
  if (provider !== 'anthropic') return { kind: 'none', reason: 'LLM_PROVIDER is not supported (use anthropic); the recap summary is disabled' }
  if (apiKey === '') return { kind: 'none', reason: 'LLM_API_KEY is not set; the recap summary is disabled' }
  return { kind: 'anthropic', apiKey, model: env.LLM_MODEL?.trim() || DEFAULT_RECAP_MODEL }
}
