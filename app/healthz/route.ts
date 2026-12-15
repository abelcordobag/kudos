import { makeContainer } from '@/lib/infra/composition/container'
import { handleHealthCheck } from '../_server/health'

// Never prerendered: it answers for the database at request time.
export const dynamic = 'force-dynamic'

export async function GET() {
  return handleHealthCheck(makeContainer().checkHealth)
}
