import type { RecapWriter, WrittenRecap } from '@/lib/core/recap/ports/RecapWriter'
import { ConflictError } from '@/lib/core/shared/errors'
import { err, type Result } from '@/lib/core/shared/result'

/** No provider or key: the use-cases see `configured: false` and never call write(). */
export class UnconfiguredRecapWriter implements RecapWriter {
  readonly configured = false

  async write(): Promise<Result<WrittenRecap, ConflictError>> {
    return err(new ConflictError('No summary writer is configured'))
  }
}
