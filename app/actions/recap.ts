'use server'

import { makeContainer } from '@/lib/infra/composition/container'
import { handleRegenerateRecap } from '../_server/recap'

export async function regenerateRecap(input: unknown) {
  return handleRegenerateRecap(makeContainer().regenerateRecap, input)
}
