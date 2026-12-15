import type { ConflictError, InfrastructureError } from '../../shared/errors'
import type { Result } from '../../shared/result'
import type { RecapPrompt } from '../domain/prompt'

/** What the model wrote. Quotes are checked against stored messages before anything is kept. */
export interface WrittenRecap {
  readonly highlights: readonly string[]
  readonly quotes: readonly string[]
}

/** Writes a month's prose from a prompt (an LLM in production). */
export interface RecapWriter {
  /** False when no provider or key is configured: the use-cases then never call write(). */
  readonly configured: boolean
  /** Conflict when the provider refuses the request (a 4xx: bad key, rate limit); Infrastructure when it fails. */
  write(prompt: RecapPrompt): Promise<Result<WrittenRecap, ConflictError | InfrastructureError>>
}
