import { APICallError, generateText, type LanguageModel, Output } from 'ai'
import { z } from 'zod'
import type { RecapPrompt } from '@/lib/core/recap/domain/prompt'
import { RECAP_HIGHLIGHTS_MAX, RECAP_QUOTES } from '@/lib/core/recap/domain/recap'
import type { RecapWriter, WrittenRecap } from '@/lib/core/recap/ports/RecapWriter'
import { ConflictError, InfrastructureError } from '@/lib/core/shared/errors'
import { err, ok, type Result } from '@/lib/core/shared/result'

/** Output cap: a few short paragraphs and three quotes (spend guard). */
export const RECAP_MAX_OUTPUT_TOKENS = 800
/** One try, no retries, so a page view or a click costs at most one call. */
const TIMEOUT_MS = 30_000

const answer = z.object({
  highlights: z.array(z.string()).min(1).max(RECAP_HIGHLIGHTS_MAX),
  quotes: z.array(z.string()).max(RECAP_QUOTES),
})

/**
 * Writes the recap with the Vercel AI SDK. The model (Anthropic by default,
 * claude-haiku-5-5) is built in makeContainer() from EnvRecapWriterSettings.
 * The instructions go as the system prompt; the month's data, with the kudo
 * messages inside its delimited block, is the only user content.
 */
export class VercelAIRecapWriter implements RecapWriter {
  readonly configured = true

  constructor(private readonly model: LanguageModel) {}

  async write(prompt: RecapPrompt): Promise<Result<WrittenRecap, ConflictError | InfrastructureError>> {
    try {
      const result = await generateText({
        model: this.model,
        system: prompt.instructions,
        prompt: prompt.data,
        output: Output.object({ schema: answer }),
        maxOutputTokens: RECAP_MAX_OUTPUT_TOKENS,
        maxRetries: 0,
        timeout: TIMEOUT_MS,
      })
      return ok({ highlights: result.output.highlights, quotes: result.output.quotes })
    } catch (cause) {
      // A 4xx (bad key, rate limit, bad request) is the provider refusing: Conflict, not Infrastructure.
      if (APICallError.isInstance(cause) && cause.statusCode !== undefined && cause.statusCode >= 400 && cause.statusCode < 500) {
        return err(new ConflictError(`The summary provider refused the request (${cause.statusCode})`))
      }
      return err(new InfrastructureError('The summary provider did not answer', cause))
    }
  }
}
