import { RECAP_DATA_CLOSE, RECAP_DATA_OPEN, type RecapPrompt } from '@/lib/core/recap/domain/prompt'
import type { RecapWriter, WrittenRecap } from '@/lib/core/recap/ports/RecapWriter'
import { InfrastructureError } from '@/lib/core/shared/errors'
import { err, ok, type Result } from '@/lib/core/shared/result'

interface PromptData {
  readonly month: string
  readonly statistics: {
    readonly kudos: number
    readonly points: number
    readonly peopleRecognized: number
    readonly topCategories: readonly string[]
    readonly helpedTheMostPeople: readonly { name: string; peopleHelped: number }[]
  }
  readonly kudos: readonly { message: string }[]
}

/**
 * Selected with LLM_PROVIDER=fake: writes plain sentences from the prompt's
 * statistics, with no network and no key, so the recap can be exercised end to
 * end locally. Its quotes are the last three messages; the core still checks
 * them against stored kudos. Each summary carries the time it was written.
 */
export class TemplateRecapWriter implements RecapWriter {
  readonly configured = true

  constructor(private readonly now: () => Date) {}

  async write(prompt: RecapPrompt): Promise<Result<WrittenRecap, InfrastructureError>> {
    const body = prompt.data.slice(RECAP_DATA_OPEN.length, prompt.data.length - RECAP_DATA_CLOSE.length)
    let data: PromptData
    try {
      data = JSON.parse(body) as PromptData
    } catch (cause) {
      return err(new InfrastructureError('The prompt data is not readable', cause))
    }
    const { statistics: s } = data
    const helper = s.helpedTheMostPeople[0]
    return ok({
      highlights: [
        `${data.month}: ${s.kudos} kudos shared ${s.points} points among ${s.peopleRecognized} people.`,
        s.topCategories.length > 0 ? `The most recognized category was “${s.topCategories[0]}”.` : 'No category stood out.',
        helper ? `${helper.name} thanked the most different people (${helper.peopleHelped}).` : 'Nobody has given kudos yet.',
        `Template summary written at ${this.now().toISOString()} (no language model was called).`,
      ],
      quotes: data.kudos.slice(-3).map((kudo) => kudo.message),
    })
  }
}
