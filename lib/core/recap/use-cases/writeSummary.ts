import type { Clock } from '../../shared/clock'
import { type ConflictError, InfrastructureError } from '../../shared/errors'
import type { RecapMonth, UserId } from '../../shared/ids'
import { err, type Result } from '../../shared/result'
import { RecapCooldownError } from '../domain/errors'
import { buildRecapPrompt } from '../domain/prompt'
import { RECAP_COOLDOWN_MS, type RecapKudo, type RecapStats, type StoredRecap, chooseQuotes, cleanHighlights, cooldownEndsAt } from '../domain/recap'
import type { RecapRepository } from '../ports/RecapRepository'
import type { RecapWriter } from '../ports/RecapWriter'

export interface SummaryWriting {
  readonly recaps: RecapRepository
  readonly writer: RecapWriter
  readonly clock: Clock
}

/**
 * One writer call for a month, at most once per RECAP_COOLDOWN_MS (the slot is
 * claimed atomically before the call, so a failed call counts too). Keeps the
 * writer's highlights and only quotes that are stored messages word for word.
 */
export const writeSummary = async (
  { recaps, writer, clock }: SummaryWriting,
  month: RecapMonth,
  kudos: readonly RecapKudo[],
  stats: RecapStats,
  actorId: UserId,
): Promise<Result<StoredRecap, RecapCooldownError | ConflictError | InfrastructureError>> => {
  const now = clock.now()
  const slot = await recaps.claimWriterSlot(month, now, new Date(now.getTime() - RECAP_COOLDOWN_MS))
  if (!slot.ok) return slot
  if (!slot.value.granted) return err(new RecapCooldownError(cooldownEndsAt(slot.value.lastAttemptAt)))

  const written = await writer.write(buildRecapPrompt(month, stats, kudos))
  if (!written.ok) return written
  const highlights = cleanHighlights(written.value.highlights)
  if (highlights.length === 0) return err(new InfrastructureError('The writer returned an empty summary'))

  return recaps.save(month, { highlights, quotes: chooseQuotes(written.value.quotes, kudos) }, actorId, clock.now())
}
