import type { CheckHealth } from '@/lib/core/shared/CheckHealth'

/** 200 only when the database answers; 503 otherwise. The body says nothing more. */
export const handleHealthCheck = async (checkHealth: Pick<CheckHealth, 'execute'>): Promise<Response> => {
  const result = await checkHealth.execute()
  return Response.json({ status: result.ok ? 'ok' : 'unavailable' }, { status: result.ok ? 200 : 503, headers: { 'cache-control': 'no-store' } })
}
